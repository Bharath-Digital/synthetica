import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import {
  getMonitoredPagesByOrg,
  createScan,
  updateScan,
  upsertFBPost,
  updateMonitoredPage,
  type CreateOrganicViralScanInput,
} from '../../db/neon.js';
import { scrapePagePosts, scrapeIndividualPost, normalizeFBUrl, type ScrapedFBPost } from './fb-scraper.js';
import { recordPageFailure, recordPageSuccess } from './page-manager.js';
import { calculateViralScore } from './viral-scorer.js';
import { generateId } from '@synthetica/shared';

const DEFAULT_VIRAL_THRESHOLD = 0.05;
const SCRAPE_TIMEOUT_MS = 60_000;

type StoredFBPost = Awaited<ReturnType<typeof upsertFBPost>>;
type StoredScan = Awaited<ReturnType<typeof createScan>>;
type ScanType = 'weekly' | 'on_demand';
type LooseRecord = Record<string, unknown>;

export interface RunPageScanOptions {
  scannedAt?: string;
  scraperEndpointUrl?: string;
  viralThreshold?: number;
}

export interface PageScanResult {
  newPosts: number;
  viralPosts: number;
  errors: string[];
}

export interface PostIngestionResult {
  ingested: number;
  failed: number;
  posts: StoredFBPost[];
}

interface ViralScoreDetails {
  viralScore: number;
  rawEngagement: number;
  viralThreshold: number;
  isViral: boolean;
}

function formatError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function asRecord(value: unknown): LooseRecord {
  return value !== null && typeof value === 'object' ? (value as LooseRecord) : {};
}

function readString(record: LooseRecord, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }

  return null;
}

function readNumber(record: LooseRecord, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return null;
}

function normalizeTimestamp(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Date(timestamp).toISOString();
}

function getEngagementCounts(post: ScrapedFBPost): {
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
} {
  const record = asRecord(post);

  return {
    likesCount: readNumber(record, ['likesCount', 'likes', 'likeCount', 'reactionsCount']) ?? 0,
    commentsCount: readNumber(record, ['commentsCount', 'comments', 'commentCount']) ?? 0,
    sharesCount: readNumber(record, ['sharesCount', 'shares', 'shareCount']) ?? 0,
  };
}

function buildViralScoreInput(
  post: ScrapedFBPost,
  followers: number | null
): Parameters<typeof calculateViralScore>[0] {
  const counts = getEngagementCounts(post);

  return {
    likes: counts.likesCount,
    shares: counts.sharesCount,
    comments: counts.commentsCount,
    followers,
  };
}

function normalizeViralScoreResult(
  result: unknown,
  post: ScrapedFBPost,
  thresholdOverride?: number
): ViralScoreDetails {
  const record = asRecord(result);
  const counts = getEngagementCounts(post);
  const fallbackRawEngagement = counts.likesCount + counts.commentsCount + counts.sharesCount;
  const viralThreshold =
    thresholdOverride ??
    readNumber(record, ['viralThreshold', 'threshold']) ??
    DEFAULT_VIRAL_THRESHOLD;
  const viralScore =
    typeof result === 'number'
      ? result
      : readNumber(record, ['viralScore', 'score']) ?? 0;
  const rawEngagement =
    readNumber(record, ['rawEngagement', 'engagement']) ?? fallbackRawEngagement;
  const isViralValue = record['isViral'];
  const isViral =
    typeof isViralValue === 'boolean' ? isViralValue : viralScore >= viralThreshold;

  return {
    viralScore,
    rawEngagement,
    viralThreshold,
    isViral,
  };
}

function getRequiredPostUrl(post: ScrapedFBPost): string {
  const postUrl = readString(asRecord(post), ['postUrl', 'url', 'permalink', 'link']);

  if (!postUrl) {
    throw new Error('Scraped post is missing post URL');
  }

  return postUrl;
}

function resolvePageId(fallbackPageId: string | undefined, post: ScrapedFBPost): string | null {
  if (fallbackPageId) {
    return fallbackPageId;
  }

  return readString(asRecord(post), ['pageId', 'monitoredPageId', 'sourcePageId']);
}

function buildPostUpsertInput(
  post: ScrapedFBPost,
  orgId: string,
  pageId: string,
  scanId: string | null,
  scoreDetails: ViralScoreDetails,
  scrapedAt: string
): Parameters<typeof upsertFBPost>[1] {
  const record = asRecord(post);
  const counts = getEngagementCounts(post);

  return {
    orgId,
    pageId,
    fbPostId: readString(record, ['fbPostId', 'postId', 'id']),
    postUrl: getRequiredPostUrl(post),
    postType: readString(record, ['postType', 'type']) ?? 'text',
    caption: readString(record, ['caption', 'text', 'message', 'content']),
    likesCount: counts.likesCount,
    commentsCount: counts.commentsCount,
    sharesCount: counts.sharesCount,
    viralScore: scoreDetails.viralScore,
    rawEngagement: scoreDetails.rawEngagement,
    videoDurationSec: readNumber(record, ['videoDurationSec', 'durationSec', 'videoDuration']),
    thumbnailUrl: readString(record, ['thumbnailUrl', 'thumbnail', 'imageUrl']),
    r2ThumbnailKey: readString(record, ['r2ThumbnailKey']),
    postedAt: normalizeTimestamp(readString(record, ['postedAt', 'publishedAt', 'createdAt'])),
    scrapedAt,
    scanId,
  };
}

async function safeUpdateMonitoredPage(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
  updates: Parameters<typeof updateMonitoredPage>[2],
  errors: string[]
): Promise<void> {
  try {
    await updateMonitoredPage(sql, pageId, updates);
  } catch (error) {
    const message = `Failed to update monitored page ${pageId}: ${formatError(error)}`;
    errors.push(message);
    console.log('[organic-viral] Page update failed', { pageId, error: message });
  }
}

export async function runPageScan(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  pageId: string,
  pageUrl: string,
  scanId: string,
  options: RunPageScanOptions = {}
): Promise<PageScanResult> {
  const scannedAt = options.scannedAt ?? new Date().toISOString();
  const errors: string[] = [];
  let newPosts = 0;
  let viralPosts = 0;

  console.log('[organic-viral] Starting page scan', { orgId, pageId, pageUrl, scanId });

  try {
    const scrapePromise = scrapePagePosts(pageUrl, {
      scraperEndpointUrl: options.scraperEndpointUrl,
    });
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(
          () => reject(new Error('Scrape timed out after 60s')),
          SCRAPE_TIMEOUT_MS
        );
      });

      const scrapeResult = await Promise.race([scrapePromise, timeoutPromise]);
      const posts = scrapeResult.posts;

      if (scrapeResult.error) {
        console.log('[organic-viral] Page scraper returned a note', {
          orgId,
          pageId,
          scanId,
          note: scrapeResult.error,
        });
      }

      console.log('[organic-viral] Page scrape completed', {
        orgId,
        pageId,
        scrapedPosts: posts.length,
        scanId,
      });

      for (const [index, post] of posts.entries()) {
        try {
          const scoreDetails = normalizeViralScoreResult(
            await Promise.resolve(
              calculateViralScore(buildViralScoreInput(post, scrapeResult.followerCount))
            ),
            post,
            options.viralThreshold
          );

          await upsertFBPost(
            sql,
            buildPostUpsertInput(post, orgId, pageId, scanId, scoreDetails, scannedAt)
          );

          newPosts += 1;
          if (scoreDetails.isViral) {
            viralPosts += 1;
          }
        } catch (error) {
          const message = `Failed to process scraped post ${index + 1} for page ${pageId}: ${formatError(error)}`;
          errors.push(message);
          console.log('[organic-viral] Post processing failed', {
            orgId,
            pageId,
            scanId,
            error: message,
          });
        }
      }

      await safeUpdateMonitoredPage(
        sql,
        pageId,
        {
          lastScanAt: scannedAt,
          lastScanPostCount: posts.length,
          pageName: scrapeResult.pageName,
          pageCategory: scrapeResult.pageCategory,
          followerCount: scrapeResult.followerCount,
        },
        errors
      );

      if (posts.length > 0) {
        try {
          await recordPageSuccess(sql, pageId);
        } catch (error) {
          const message = `Failed to record page success for ${pageId}: ${formatError(error)}`;
          errors.push(message);
          console.log('[organic-viral] Page success update failed', {
            orgId,
            pageId,
            scanId,
            error: message,
          });
        }
      }
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  } catch (error) {
    const pageFailureReason =
      error instanceof Error ? error.message || 'Unknown error' : 'Unknown error';
    const message = `Failed to scrape monitored page ${pageId}: ${formatError(error)}`;
    errors.push(message);
    console.log('[organic-viral] Page scrape failed', { orgId, pageId, pageUrl, scanId, error: message });

    try {
      await recordPageFailure(sql, pageId, pageFailureReason);
    } catch (pageManagerError) {
      const pageManagerMessage = `Failed to record page failure for ${pageId}: ${formatError(pageManagerError)}`;
      errors.push(pageManagerMessage);
      console.log('[organic-viral] Page failure update failed', {
        orgId,
        pageId,
        scanId,
        error: pageManagerMessage,
      });
    }

    await safeUpdateMonitoredPage(
      sql,
      pageId,
      {
        lastScanAt: scannedAt,
        lastScanPostCount: 0,
      },
      errors
    );
  }

  console.log('[organic-viral] Finished page scan', {
    orgId,
    pageId,
    scanId,
    newPosts,
    viralPosts,
    errors: errors.length,
  });

  return {
    newPosts,
    viralPosts,
    errors,
  };
}

export async function runFullScan(
  neonUrl: string,
  orgId: string,
  scanType: ScanType,
  options?: { scraperEndpointUrl?: string }
): Promise<StoredScan> {
  const sql = neon(neonUrl) as NeonQueryFunction<false, false>;
  const scanId = generateId();
  const startedAt = new Date().toISOString();
  const scanInput: CreateOrganicViralScanInput = {
    id: scanId,
    orgId,
    scanType,
    status: 'running',
    pagesScanned: 0,
    newPostsFound: 0,
    viralPostsFound: 0,
    viralThreshold: DEFAULT_VIRAL_THRESHOLD,
    startedAt,
    completedAt: null,
    error: null,
  };

  console.log('[organic-viral] Starting full scan', { orgId, scanId, scanType });

  const createdScan = await createScan(sql, scanInput);

  try {
    const pages = (await getMonitoredPagesByOrg(sql, orgId)).filter((page) => page.status === 'active');
    const pageErrors: string[] = [];
    let pagesScanned = 0;
    let newPostsFound = 0;
    let viralPostsFound = 0;

    console.log('[organic-viral] Loaded monitored pages', {
      orgId,
      scanId,
      pageCount: pages.length,
    });

    for (const page of pages) {
      const pageResult = await runPageScan(
        sql,
        orgId,
        page.id,
        page.pageUrl,
        scanId,
        {
          scannedAt: new Date().toISOString(),
          viralThreshold: createdScan.viralThreshold,
          scraperEndpointUrl: options?.scraperEndpointUrl,
        }
      );

      pagesScanned += 1;
      newPostsFound += pageResult.newPosts;
      viralPostsFound += pageResult.viralPosts;
      pageErrors.push(...pageResult.errors);

      try {
        await updateScan(sql, scanId, {
          pagesScanned,
          newPostsFound,
          viralPostsFound,
        });
      } catch (error) {
        console.log('[organic-viral] Intermediate scan update failed', {
          orgId,
          scanId,
          error: formatError(error),
        });
      }
    }

    const completedAt = new Date().toISOString();
    const finalStatus =
      pageErrors.length > 0 && newPostsFound === 0 && viralPostsFound === 0 && pages.length > 0
        ? 'failed'
        : 'completed';
    const errorSummary =
      pageErrors.length > 0 ? `${pageErrors.length} error(s) occurred during scan. See logs for details.` : null;

    const updatedScan = await updateScan(sql, scanId, {
      status: finalStatus,
      pagesScanned,
      newPostsFound,
      viralPostsFound,
      completedAt,
      error: errorSummary,
    });

    if (!updatedScan) {
      throw new Error(`Failed to load finalized scan ${scanId}`);
    }

    console.log('[organic-viral] Finished full scan', {
      orgId,
      scanId,
      scanType,
      status: updatedScan.status,
      pagesScanned,
      newPostsFound,
      viralPostsFound,
      errors: pageErrors.length,
    });

    return updatedScan;
  } catch (error) {
    const message = formatError(error);
    console.log('[organic-viral] Full scan failed', { orgId, scanId, scanType, error: message });

    const failedScan = await updateScan(sql, scanId, {
      status: 'failed',
      completedAt: new Date().toISOString(),
      error: message,
    });

    if (!failedScan) {
      throw error instanceof Error ? error : new Error(message);
    }

    return failedScan;
  }
}

export async function runPostIngestion(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  urls: string[],
  pageId?: string
): Promise<PostIngestionResult> {
  const posts: StoredFBPost[] = [];
  const scrapedAt = new Date().toISOString();
  let ingested = 0;
  let failed = 0;

  console.log('[organic-viral] Starting post ingestion', {
    orgId,
    urls: urls.length,
    pageId: pageId ?? null,
  });

  for (const url of urls) {
    try {
      let scrapedPost: ScrapedFBPost | null = null;
      try {
        scrapedPost = await scrapeIndividualPost(url);
      } catch {
        // Scraping failed (e.g., CF Worker blocked by Facebook) — fall through to stub
      }

      if (scrapedPost) {
        const resolvedPageId = resolvePageId(pageId, scrapedPost);
        if (!resolvedPageId) {
          throw new Error('A monitored page ID is required for post ingestion');
        }

        const scoreDetails = normalizeViralScoreResult(
          await Promise.resolve(calculateViralScore(buildViralScoreInput(scrapedPost, null))),
          scrapedPost
        );

        const storedPost = await upsertFBPost(
          sql,
          buildPostUpsertInput(scrapedPost, orgId, resolvedPageId, null, scoreDetails, scrapedAt)
        );

        posts.push(storedPost);
        ingested += 1;
      } else {
        // Scraping unavailable — store stub post with URL only (to be enriched later by local scraper)
        if (!pageId) {
          failed += 1;
          console.log('[organic-viral] Post ingestion skipped (no scrape data, no pageId)', { orgId, url });
          continue;
        }

        const storedPost = await upsertFBPost(sql, {
          orgId,
          pageId,
          postUrl: normalizeFBUrl(url),
          postType: url.includes('/reel/') ? 'reel' : 'text',
          caption: null,
          likesCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          viralScore: 0,
          rawEngagement: 0,
          postedAt: null,
        });

        posts.push(storedPost);
        ingested += 1;
        console.log('[organic-viral] Stored stub post (awaiting scraper enrichment)', { orgId, url });
      }
    } catch (error) {
      failed += 1;
      console.log('[organic-viral] Post ingestion failed', {
        orgId,
        url,
        error: formatError(error),
      });
    }
  }

  console.log('[organic-viral] Finished post ingestion', {
    orgId,
    ingested,
    failed,
  });

  return {
    ingested,
    failed,
    posts,
  };
}

export async function handleWeeklyScan(
  neonUrl: string,
  orgId: string,
  options?: { scraperEndpointUrl?: string }
): Promise<StoredScan> {
  return runFullScan(neonUrl, orgId, 'weekly', options);
}

export async function handleOnDemandScan(
  neonUrl: string,
  orgId: string,
  options?: { scraperEndpointUrl?: string }
): Promise<StoredScan> {
  return runFullScan(neonUrl, orgId, 'on_demand', options);
}
