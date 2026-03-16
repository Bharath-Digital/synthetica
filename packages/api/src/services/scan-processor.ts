import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { generateId } from '@synthetica/shared';
import {
  getPendingWebhookStaging,
  markWebhookStagingProcessed,
  updateMonitoredPage,
  upsertFBPost,
} from '../db/neon.js';
import {
  ApifyClient,
  type ApifyPageResult,
  type ApifyPostResult,
} from './apify-client.js';
import { recordRunComplete } from './budget-tracker.js';
import { sanitizePageData, sanitizePostData } from './sanitizer.js';

type Sql = NeonQueryFunction<false, false>;

const DEFAULT_BATCH_SIZE = 10;
const PAGES_ACTOR_HINT = 'facebook-pages';
const POSTS_ACTOR_HINT = 'facebook-posts';

export interface PageMetadataProcessResult {
  updated: number;
  dead: number;
  errors: number;
}

export interface PostResultsProcessResult {
  inserted: number;
  updated: number;
  errors: number;
}

export interface ScanProcessorResult {
  processed: number;
  failed: number;
  skipped: number;
  pageUpdates: number;
  deadPages: number;
  postInserts: number;
  postUpdates: number;
  errors: number;
}

interface MonitoredPageRow {
  id: string;
  pageUrl: string;
  followerCount: number | null;
}

interface RunMetrics {
  costUsd: number;
  itemCount: number;
  status: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readStringFromKeys(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = readString(record[key]);
    if (value) {
      return value;
    }
  }

  return null;
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeFacebookUrl(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase().replace(/^m\./, '').replace(/^www\./, '');

    if (!hostname.includes('facebook.com') && hostname !== 'fb.com' && hostname !== 'fb.watch') {
      return null;
    }

    url.protocol = 'https:';
    url.hostname = hostname === 'fb.com' ? 'facebook.com' : hostname;
    url.hash = '';
    url.search = '';

    const pathname = url.pathname.replace(/\/+$/, '');
    url.pathname = pathname.length > 0 ? pathname : '/';

    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

function extractActorId(payload: Record<string, unknown>, actorId: string | null): string | null {
  if (actorId) {
    return actorId;
  }

  const resource = payload['resource'];
  if (isRecord(resource)) {
    return readString(resource['actId']);
  }

  return null;
}

function getProcessingMode(actorId: string | null): 'pages' | 'posts' {
  const normalized = actorId?.toLowerCase() ?? '';

  if (normalized.includes(PAGES_ACTOR_HINT)) {
    return 'pages';
  }

  if (normalized.includes(POSTS_ACTOR_HINT)) {
    return 'posts';
  }

  throw new Error(`Unsupported Apify actor_id: ${actorId ?? 'unknown'}`);
}

function extractPageCategory(item: Record<string, unknown>): string | null {
  const directCategory = readStringFromKeys(item, ['pageCategory', 'category']);
  if (directCategory) {
    return directCategory;
  }

  const categories = item['categories'];
  if (!Array.isArray(categories)) {
    return null;
  }

  for (const category of categories) {
    const normalized = readString(category);
    if (normalized) {
      return normalized;
    }
  }

  return null;
}

function extractPageName(item: Record<string, unknown>, fallback: string | null): string | null {
  return readStringFromKeys(item, ['pageName', 'name']) ?? fallback;
}

function extractItemError(item: Record<string, unknown>): string | null {
  const directError = readStringFromKeys(item, ['error', 'errorType', 'statusMessage']);
  if (directError) {
    return directError.toLowerCase();
  }

  const status = readString(item['status']);
  return status ? status.toLowerCase() : null;
}

function extractPageUrlFromPageResult(item: ApifyPageResult): string | null {
  const sanitized = sanitizePageData({
    ...item,
    pageUrl: item.pageUrl ?? item.facebookUrl ?? null,
  } as Record<string, unknown>);

  return normalizeFacebookUrl(sanitized.pageUrl ?? item.pageUrl ?? item.facebookUrl ?? null);
}

function isLikelyPostUrl(value: string | null): boolean {
  if (!value) {
    return false;
  }

  return ['/posts/', '/videos/', '/reel/', '/watch/', '/permalink/', '/story.php'].some((segment) =>
    value.includes(segment),
  );
}

function extractPostUrl(item: ApifyPostResult, sanitizedPostUrl: string | null): string | null {
  const candidates = [sanitizedPostUrl, readString(item.postUrl), readString(item.url), readString(item.facebookUrl)];
  for (const candidate of candidates) {
    const normalized = normalizeFacebookUrl(candidate);
    if (normalized && isLikelyPostUrl(normalized)) {
      return normalized;
    }
  }

  return normalizeFacebookUrl(sanitizedPostUrl ?? readString(item.postUrl) ?? readString(item.url) ?? null);
}

function derivePageUrlFromPostUrl(postUrl: string | null): string | null {
  if (!postUrl) {
    return null;
  }

  try {
    const url = new URL(postUrl);
    const storyPageId = url.searchParams.get('id');
    if (storyPageId) {
      return normalizeFacebookUrl(`https://facebook.com/${storyPageId}`);
    }

    const segments = url.pathname.split('/').filter(Boolean);
    const firstSegment = segments[0];
    if (!firstSegment) {
      return null;
    }

    return normalizeFacebookUrl(`https://facebook.com/${firstSegment}`);
  } catch {
    return null;
  }
}

function extractPageUrlFromPostResult(item: ApifyPostResult, pageUrl?: string): string | null {
  const explicitPageUrl = normalizeFacebookUrl(pageUrl ?? null);
  if (explicitPageUrl) {
    return explicitPageUrl;
  }

  const facebookUrl = normalizeFacebookUrl(readString(item.facebookUrl));
  if (facebookUrl && !isLikelyPostUrl(facebookUrl)) {
    return facebookUrl;
  }

  const postUrl = extractPostUrl(item, null);
  return derivePageUrlFromPostUrl(postUrl);
}

function parsePostedAt(item: ApifyPostResult): string | null {
  const directTime = readString(item.time);
  if (directTime) {
    const parsedTime = new Date(directTime);
    if (!Number.isNaN(parsedTime.getTime())) {
      return parsedTime.toISOString();
    }
  }

  const numericTimestamp = readNumber(item.timestamp);
  if (numericTimestamp === null) {
    return null;
  }

  const timestampMs = numericTimestamp > 10_000_000_000 ? numericTimestamp : numericTimestamp * 1000;
  const parsedTimestamp = new Date(timestampMs);
  return Number.isNaN(parsedTimestamp.getTime()) ? null : parsedTimestamp.toISOString();
}

function detectPostType(postUrl: string, item: Record<string, unknown>): string {
  if (postUrl.includes('/reel/')) {
    return 'reel';
  }

  if (postUrl.includes('/videos/') || postUrl.includes('/watch/')) {
    return 'video';
  }

  if (Array.isArray(item['images']) && item['images'].length > 0) {
    return 'image';
  }

  return 'text';
}

function extractThumbnailUrl(item: Record<string, unknown>, sanitizedMediaUrls: string[]): string | null {
  const directThumbnail = normalizeFacebookUrl(readStringFromKeys(item, ['thumbnailUrl', 'imageUrl']));
  if (directThumbnail) {
    return directThumbnail;
  }

  return sanitizedMediaUrls[0] ?? null;
}

async function findMonitoredPageByUrl(
  sql: Sql,
  orgId: string,
  pageUrl: string | null,
): Promise<MonitoredPageRow | null> {
  const normalizedPageUrl = normalizeFacebookUrl(pageUrl);
  if (!normalizedPageUrl) {
    return null;
  }

  const rows = await sql(
    `SELECT id, page_url, follower_count
     FROM monitored_fb_pages
     WHERE org_id = $1
       AND LOWER(TRIM(TRAILING '/' FROM page_url)) = LOWER(TRIM(TRAILING '/' FROM $2))
     LIMIT 1`,
    [orgId, normalizedPageUrl],
  );

  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    id: String(row['id']),
    pageUrl: String(row['page_url']),
    followerCount: typeof row['follower_count'] === 'number'
      ? row['follower_count']
      : row['follower_count'] === null || row['follower_count'] === undefined
        ? null
        : Number(row['follower_count']),
  };
}

async function getRunMetrics(client: ApifyClient, payload: Record<string, unknown>, runId: string): Promise<RunMetrics> {
  try {
    const status = await client.getRunStatus(runId);
    return {
      costUsd: status.costUsd ?? 0,
      itemCount: status.itemCount ?? 0,
      status: status.status,
    };
  } catch {
    const resource = payload['resource'];
    if (!isRecord(resource)) {
      return { costUsd: 0, itemCount: 0, status: 'SUCCEEDED' };
    }

    return {
      costUsd: readNumber(resource['usageTotalUsd']) ?? 0,
      itemCount: readNumber(resource['itemCount']) ?? 0,
      status: readString(resource['status']) ?? 'SUCCEEDED',
    };
  }
}

async function acquireRunLock(sql: Sql, runId: string): Promise<boolean> {
  const rows = await sql`
    SELECT pg_try_advisory_lock(hashtext(${runId})) AS locked
  `;

  const locked = rows[0]?.['locked'];
  return locked === true || locked === 't';
}

async function releaseRunLock(sql: Sql, runId: string): Promise<void> {
  await sql`
    SELECT pg_advisory_unlock(hashtext(${runId}))
  `;
}

async function upsertPostByFbPostId(
  sql: Sql,
  post: {
    orgId: string;
    pageId: string;
    fbPostId: string;
    postUrl: string;
    postType: string;
    caption: string | null;
    likesCount: number;
    viewsCount: number;
    commentsCount: number;
    sharesCount: number;
    viralScore: number;
    rawEngagement: number;
    thumbnailUrl: string | null;
    postedAt: string | null;
    scrapedAt: string;
    scanId: string;
  },
): Promise<'inserted' | 'updated'> {
  const rows = await sql(
    `INSERT INTO fb_organic_posts (
       org_id, page_id, fb_post_id, post_url, post_type, caption,
       likes_count, views_count, comments_count, shares_count, viral_score, raw_engagement,
       thumbnail_url, posted_at, scraped_at, scan_id
     )
     VALUES (
       $1, $2, $3, $4, $5, $6,
       $7, $8, $9, $10, $11, $12,
       $13, $14, $15, $16
     )
     ON CONFLICT (page_id, fb_post_id) WHERE fb_post_id IS NOT NULL DO UPDATE SET
       post_url = EXCLUDED.post_url,
       post_type = EXCLUDED.post_type,
       caption = COALESCE(EXCLUDED.caption, fb_organic_posts.caption),
       likes_count = EXCLUDED.likes_count,
       views_count = EXCLUDED.views_count,
       comments_count = EXCLUDED.comments_count,
       shares_count = EXCLUDED.shares_count,
       viral_score = EXCLUDED.viral_score,
       raw_engagement = EXCLUDED.raw_engagement,
       thumbnail_url = COALESCE(EXCLUDED.thumbnail_url, fb_organic_posts.thumbnail_url),
       posted_at = COALESCE(EXCLUDED.posted_at, fb_organic_posts.posted_at),
       scraped_at = EXCLUDED.scraped_at,
       scan_id = EXCLUDED.scan_id,
       updated_at = NOW()
     RETURNING (xmax = 0) AS inserted`,
    [
      post.orgId,
      post.pageId,
      post.fbPostId,
      post.postUrl,
      post.postType,
      post.caption,
      post.likesCount,
      post.viewsCount,
      post.commentsCount,
      post.sharesCount,
      post.viralScore,
      post.rawEngagement,
      post.thumbnailUrl,
      post.postedAt,
      post.scrapedAt,
      post.scanId,
    ],
  );

  const inserted = rows[0]?.['inserted'];
  return inserted === true || inserted === 't' ? 'inserted' : 'updated';
}

export async function processPageMetadata(
  sql: Sql,
  items: ApifyPageResult[],
  orgId: string,
): Promise<PageMetadataProcessResult> {
  const result: PageMetadataProcessResult = {
    updated: 0,
    dead: 0,
    errors: 0,
  };

  for (const item of items) {
    try {
      const rawItem = item as Record<string, unknown>;
      const pageUrl = extractPageUrlFromPageResult(item);
      const page = await findMonitoredPageByUrl(sql, orgId, pageUrl);

      if (!page) {
        result.errors += 1;
        continue;
      }

      const itemError = extractItemError(rawItem);
      if (itemError === 'not_available') {
        const updatedPage = await updateMonitoredPage(sql, page.id, {
          status: 'dead',
          lastScanAt: new Date().toISOString(),
        });

        if (updatedPage) {
          result.dead += 1;
        } else {
          result.errors += 1;
        }
        continue;
      }

      const sanitized = sanitizePageData({
        ...rawItem,
        pageUrl: item.pageUrl ?? item.facebookUrl ?? null,
      });
      const updatedPage = await updateMonitoredPage(sql, page.id, {
        pageName: extractPageName(rawItem, sanitized.title),
        followerCount: sanitized.followers ?? sanitized.likes,
        pageCategory: extractPageCategory(rawItem),
        lastScanAt: new Date().toISOString(),
      });

      if (updatedPage) {
        result.updated += 1;
      } else {
        result.errors += 1;
      }
    } catch {
      result.errors += 1;
    }
  }

  return result;
}

export async function processPostResults(
  sql: Sql,
  items: ApifyPostResult[],
  orgId: string,
  pageUrl?: string,
): Promise<PostResultsProcessResult> {
  const result: PostResultsProcessResult = {
    inserted: 0,
    updated: 0,
    errors: 0,
  };
  const pageCache = new Map<string, MonitoredPageRow | null>();
  const scanId = generateId();

  for (const item of items) {
    try {
      const rawItem = item as Record<string, unknown>;
      const sanitized = sanitizePostData({
        ...rawItem,
        postUrl: item.postUrl ?? item.url ?? null,
      });
      const resolvedPostUrl = extractPostUrl(item, sanitized.postUrl);

      if (!resolvedPostUrl) {
        result.errors += 1;
        continue;
      }

      const resolvedPageUrl = extractPageUrlFromPostResult(item, pageUrl);
      if (!resolvedPageUrl) {
        result.errors += 1;
        continue;
      }

      let page = pageCache.get(resolvedPageUrl);
      if (page === undefined) {
        page = await findMonitoredPageByUrl(sql, orgId, resolvedPageUrl);
        pageCache.set(resolvedPageUrl, page);
      }

      if (!page) {
        result.errors += 1;
        continue;
      }

      const likesCount = sanitized.likes ?? 0;
      const commentsCount = sanitized.comments ?? 0;
      const sharesCount = sanitized.shares ?? 0;
      const viewsCount = sanitized.views ?? 0;
      const rawEngagement = likesCount + commentsCount + sharesCount;
      const viralScore = (likesCount + sharesCount * 3 + commentsCount * 2) / Math.max(page.followerCount ?? 0, 1);
      const fbPostId = readString(item.postId);
      const scrapedAt = new Date().toISOString();
      const thumbnailUrl = extractThumbnailUrl(rawItem, sanitized.mediaUrls);

      if (fbPostId) {
        const upsertResult = await upsertPostByFbPostId(sql, {
          orgId,
          pageId: page.id,
          fbPostId,
          postUrl: resolvedPostUrl,
          postType: detectPostType(resolvedPostUrl, rawItem),
          caption: sanitized.caption ?? sanitized.text,
          likesCount,
          viewsCount,
          commentsCount,
          sharesCount,
          viralScore,
          rawEngagement,
          thumbnailUrl,
          postedAt: parsePostedAt(item),
          scrapedAt,
          scanId,
        });

        if (upsertResult === 'inserted') {
          result.inserted += 1;
        } else {
          result.updated += 1;
        }

        continue;
      }

      const existingRows = await sql(
        `SELECT 1
         FROM fb_organic_posts
         WHERE org_id = $1
           AND post_url = $2
         LIMIT 1`,
        [orgId, resolvedPostUrl],
      );

      await upsertFBPost(sql, {
        orgId,
        pageId: page.id,
        fbPostId: null,
        postUrl: resolvedPostUrl,
        postType: detectPostType(resolvedPostUrl, rawItem),
        caption: sanitized.caption ?? sanitized.text,
        likesCount,
        viewsCount,
        commentsCount,
        sharesCount,
        viralScore,
        rawEngagement,
        thumbnailUrl,
        postedAt: parsePostedAt(item),
        scrapedAt,
        scanId,
      });

      if (existingRows.length > 0) {
        result.updated += 1;
      } else {
        result.inserted += 1;
      }
    } catch {
      result.errors += 1;
    }
  }

  return result;
}

export async function processStaginQueue(
  neonUrl: string,
  apifyToken: string,
  batchSize: number = DEFAULT_BATCH_SIZE,
): Promise<ScanProcessorResult> {
  const sql = neon(neonUrl) as Sql;
  const stagingRecords = await getPendingWebhookStaging(sql, batchSize);
  const result: ScanProcessorResult = {
    processed: 0,
    failed: 0,
    skipped: 0,
    pageUpdates: 0,
    deadPages: 0,
    postInserts: 0,
    postUpdates: 0,
    errors: 0,
  };

  for (const record of stagingRecords) {
    const lockAcquired = await acquireRunLock(sql, record.runId);
    if (!lockAcquired) {
      result.skipped += 1;
      continue;
    }

    try {
      const client = new ApifyClient({ token: apifyToken });
      const actorId = extractActorId(record.payload, record.actorId);
      const mode = getProcessingMode(actorId);
      const runMetrics = await getRunMetrics(client, record.payload, record.runId);

      if (mode === 'pages') {
        const items = await client.getDatasetItems<ApifyPageResult>(record.datasetId);
        const pageResult = await processPageMetadata(sql, items, record.orgId);
        await recordRunComplete(sql, record.runId, runMetrics.costUsd, items.length, runMetrics.status);
        await markWebhookStagingProcessed(sql, record.id);

        result.processed += 1;
        result.pageUpdates += pageResult.updated;
        result.deadPages += pageResult.dead;
        result.errors += pageResult.errors;
        continue;
      }

      const items = await client.getDatasetItems<ApifyPostResult>(record.datasetId);
      const postResult = await processPostResults(sql, items, record.orgId);
      await recordRunComplete(sql, record.runId, runMetrics.costUsd, items.length, runMetrics.status);
      await markWebhookStagingProcessed(sql, record.id);

      result.processed += 1;
      result.postInserts += postResult.inserted;
      result.postUpdates += postResult.updated;
      result.errors += postResult.errors;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const client = new ApifyClient({ token: apifyToken });

      try {
        const runMetrics = await getRunMetrics(client, record.payload, record.runId);
        await recordRunComplete(sql, record.runId, runMetrics.costUsd, runMetrics.itemCount, 'failed');
      } catch {
        console.error('[scan-processor] Failed to record final run metrics', {
          runId: record.runId,
        });
      }

      await markWebhookStagingProcessed(sql, record.id, errorMessage);
      result.failed += 1;
      result.errors += 1;
    } finally {
      await releaseRunLock(sql, record.runId);
    }
  }

  return result;
}

export const processStagingQueue = processStaginQueue;
