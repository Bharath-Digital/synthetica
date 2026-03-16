import {
  ApifyClient,
  type ApifyPageResult,
  type ApifyPostResult,
  type ApifyRunResult as ApifyStartRunResult,
  type ApifyRunStatus as ApifyClientRunStatus,
} from './apify-client.js';
import { sanitizePageData, sanitizePostData } from './sanitizer.js';

const DEFAULT_WAIT_TIMEOUT_MS = 5 * 60 * 1000;
const DEFAULT_POLL_INTERVAL_MS = 2_000;

export interface ScrapeProvider {
  readonly name: string;
  scrapePageMetadata(urls: string[]): Promise<ScrapeRunResult>;
  scrapePagePosts(urls: string[], options?: ScrapePostsOptions): Promise<ScrapeRunResult>;
  getRunStatus(runId: string): Promise<ScrapeRunStatus>;
  getResults<T>(resultId: string): Promise<T[]>;
  waitForCompletion(runId: string, timeoutMs?: number): Promise<ScrapeRunStatus>;
}

export interface ScrapeRunResult {
  runId: string;
  resultId: string;
  estimatedCost: number;
}

export interface ScrapeRunStatus {
  runId: string;
  status: 'running' | 'succeeded' | 'failed' | 'timed-out';
  costUsd: number;
  itemCount: number;
  resultId: string | null;
  isTerminal: boolean;
  statusMessage?: string;
}

export interface ScrapePostsOptions {
  maxPosts?: number;
  dateFrom?: string;
}

export interface ScrapedPageMetadata {
  url: string;
  name: string | null;
  followers: number | null;
  likes: number | null;
  categories: string[];
  email: string | null;
  website: string | null;
  isRunningAds: boolean | null;
  error?: string;
}

export interface ScrapedPost {
  postUrl: string;
  text: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  timestamp: string | null;
  postId: string | null;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  postType: string | null;
}

export class ApifyScrapeProvider implements ScrapeProvider {
  readonly name = 'apify';

  private readonly client: ApifyClient;

  constructor(config: { token: string }) {
    this.client = new ApifyClient({
      token: config.token,
    });
  }

  async scrapePageMetadata(urls: string[]): Promise<ScrapeRunResult> {
    const run = await this.client.scrapePageMetadata(urls);
    return this.mapRunResult(run);
  }

  async scrapePagePosts(
    urls: string[],
    options: ScrapePostsOptions = {},
  ): Promise<ScrapeRunResult> {
    const run = await this.client.scrapePagePosts(urls, options);
    return this.mapRunResult(run);
  }

  async getRunStatus(runId: string): Promise<ScrapeRunStatus> {
    const status = await this.client.getRunStatus(runId);
    return this.mapRunStatus(status);
  }

  async getResults<T>(resultId: string): Promise<T[]> {
    const items = await this.client.getDatasetItems<Record<string, unknown>>(resultId);
    return items.map((item) => this.mapResultItem(item) as T);
  }

  async waitForCompletion(
    runId: string,
    timeoutMs = DEFAULT_WAIT_TIMEOUT_MS,
  ): Promise<ScrapeRunStatus> {
    if (timeoutMs <= 0) {
      throw new Error('timeoutMs must be greater than 0.');
    }

    const deadline = Date.now() + timeoutMs;

    while (true) {
      const status = await this.getRunStatus(runId);
      if (status.isTerminal) {
        return status;
      }

      if (Date.now() >= deadline) {
        return {
          ...status,
          status: 'timed-out',
          isTerminal: true,
          statusMessage: status.statusMessage ?? `Timed out waiting for run ${runId} after ${timeoutMs} ms.`,
        };
      }

      await sleep(Math.min(DEFAULT_POLL_INTERVAL_MS, Math.max(deadline - Date.now(), 0)));
    }
  }

  private mapRunResult(run: ApifyStartRunResult): ScrapeRunResult {
    return {
      runId: run.runId,
      resultId: run.datasetId,
      estimatedCost: 0,
    };
  }

  private mapRunStatus(status: ApifyClientRunStatus): ScrapeRunStatus {
    const mappedStatus = mapApifyStatus(status.status);

    return {
      runId: status.runId,
      status: mappedStatus,
      costUsd: status.costUsd ?? 0,
      itemCount: status.itemCount ?? 0,
      resultId: status.datasetId ?? null,
      isTerminal: mappedStatus !== 'running' || status.isTerminal,
      statusMessage: status.statusMessage ?? undefined,
    };
  }

  private mapResultItem(item: Record<string, unknown>): ScrapedPageMetadata | ScrapedPost {
    if (isApifyPostResult(item)) {
      return mapApifyPostResult(item);
    }

    return mapApifyPageResult(item);
  }
}

export function createScrapeProvider(
  providerName: string,
  config: Record<string, string>,
): ScrapeProvider {
  const normalizedProviderName = providerName.trim().toLowerCase();

  if (normalizedProviderName === 'apify') {
    const token = config.token?.trim();
    if (!token) {
      throw new Error('Apify scrape provider requires config.token.');
    }

    return new ApifyScrapeProvider({ token });
  }

  throw new Error(`Unknown scrape provider: ${providerName}`);
}

export function getProviderName(env: Record<string, unknown>): string {
  const providerName = env['SCRAPE_PROVIDER'];
  return typeof providerName === 'string' && providerName.trim()
    ? providerName.trim().toLowerCase()
    : 'apify';
}

function mapApifyStatus(status: string): ScrapeRunStatus['status'] {
  switch (status.toUpperCase()) {
    case 'SUCCEEDED':
      return 'succeeded';
    case 'FAILED':
    case 'ABORTED':
      return 'failed';
    case 'TIMED-OUT':
    case 'TIMED_OUT':
      return 'timed-out';
    default:
      return 'running';
  }
}

function mapApifyPageResult(item: ApifyPageResult): ScrapedPageMetadata {
  const sanitized = sanitizePageData({
    ...item,
    pageUrl: firstNonEmptyString(item.pageUrl, item.facebookUrl),
    website: firstNonEmptyString(item.website, firstStringFromArray(item.websites)),
  } as Record<string, unknown>);
  const error = firstNonEmptyString(
    readUnknownString(item, 'error'),
    readUnknownString(item, 'errorType'),
    readUnknownString(item, 'statusMessage'),
  );

  return {
    url: sanitized.pageUrl ?? firstNonEmptyString(item.pageUrl, item.facebookUrl) ?? '',
    name: firstNonEmptyString(item.pageName, item.title),
    followers: sanitized.followers,
    likes: sanitized.likes,
    categories: normalizeStringArray(item.categories),
    email: sanitized.email,
    website: sanitized.website,
    isRunningAds: readBooleanFromKeys(item as Record<string, unknown>, [
      'isRunningAds',
      'runningAds',
      'hasActiveAds',
      'isAdvertiser',
    ]),
    error: error ?? undefined,
  };
}

function mapApifyPostResult(item: ApifyPostResult): ScrapedPost {
  const normalizedPostUrl = firstNonEmptyString(item.postUrl, item.url, item.facebookUrl);
  const sanitized = sanitizePostData({
    ...item,
    postUrl: normalizedPostUrl,
    mediaUrls: extractCandidateMediaUrls(item),
    mediaUrl: extractFirstMediaUrl(item),
    thumbnailUrl: extractThumbnailUrl(item),
  } as Record<string, unknown>);
  const mediaUrl = sanitized.mediaUrls[0] ?? null;

  return {
    postUrl: sanitized.postUrl ?? normalizedPostUrl ?? '',
    text: sanitized.text ?? sanitized.caption,
    likesCount: firstNumber(item.likes, item.reactionsCount) ?? 0,
    commentsCount: firstNumber(item.commentsCount) ?? 0,
    sharesCount: firstNumber(item.sharesCount) ?? 0,
    timestamp: parseTimestamp(item),
    postId: normalizeString(item.postId),
    mediaUrl,
    thumbnailUrl: extractThumbnailUrl(item) ?? mediaUrl,
    postType: determinePostType(item, sanitized.postUrl ?? normalizedPostUrl),
  };
}

function isApifyPostResult(item: Record<string, unknown>): item is ApifyPostResult {
  return [
    'postId',
    'postUrl',
    'commentsCount',
    'sharesCount',
    'timestamp',
    'caption',
    'images',
    'reactionsCount',
  ].some((key) => Object.hasOwn(item, key));
}

function determinePostType(
  item: ApifyPostResult,
  postUrl: string | null,
): string | null {
  const explicitType = readUnknownString(item as Record<string, unknown>, 'postType');
  if (explicitType) {
    return explicitType;
  }

  if (postUrl?.includes('/reel/')) {
    return 'reel';
  }

  if (postUrl?.includes('/videos/') || postUrl?.includes('/watch/')) {
    return 'video';
  }

  const mediaUrl = extractFirstMediaUrl(item);
  if (mediaUrl) {
    return 'image';
  }

  if (postUrl) {
    return 'text';
  }

  return null;
}

function parseTimestamp(item: ApifyPostResult): string | null {
  const directTime = normalizeString(item.time);
  if (directTime) {
    const parsedTime = new Date(directTime);
    if (!Number.isNaN(parsedTime.getTime())) {
      return parsedTime.toISOString();
    }
  }

  const numericTimestamp = firstNumber(item.timestamp);
  if (numericTimestamp === null) {
    return null;
  }

  const timestampMs =
    numericTimestamp > 10_000_000_000 ? numericTimestamp : numericTimestamp * 1000;
  const parsedTimestamp = new Date(timestampMs);
  return Number.isNaN(parsedTimestamp.getTime()) ? null : parsedTimestamp.toISOString();
}

function extractCandidateMediaUrls(item: ApifyPostResult): string[] {
  const mediaUrls = item['mediaUrls'];
  if (Array.isArray(mediaUrls)) {
    return mediaUrls
      .map((value) => (typeof value === 'string' ? value.trim() : null))
      .filter((value): value is string => Boolean(value));
  }

  const imageUrls = item.images;
  if (!Array.isArray(imageUrls)) {
    return [];
  }

  const results: string[] = [];

  for (const image of imageUrls) {
    if (typeof image === 'string' && image.trim()) {
      results.push(image.trim());
      continue;
    }

    if (!image || typeof image !== 'object') {
      continue;
    }

    const imageRecord = image as Record<string, unknown>;
    const candidate = firstNonEmptyString(
      readUnknownString(imageRecord, 'url'),
      readUnknownString(imageRecord, 'src'),
      readUnknownString(imageRecord, 'imageUrl'),
      readUnknownString(imageRecord, 'thumbnailUrl'),
    );

    if (candidate) {
      results.push(candidate);
    }
  }

  return results;
}

function extractFirstMediaUrl(item: ApifyPostResult): string | null {
  const candidates = extractCandidateMediaUrls(item);
  if (candidates.length > 0) {
    return candidates[0] ?? null;
  }

  return firstNonEmptyString(
    readUnknownString(item as Record<string, unknown>, 'mediaUrl'),
    readUnknownString(item as Record<string, unknown>, 'imageUrl'),
    readUnknownString(item as Record<string, unknown>, 'thumbnailUrl'),
  );
}

function extractThumbnailUrl(item: ApifyPostResult): string | null {
  return firstNonEmptyString(
    readUnknownString(item as Record<string, unknown>, 'thumbnailUrl'),
    readUnknownString(item as Record<string, unknown>, 'imageUrl'),
    extractFirstMediaUrl(item),
  );
}

function readBooleanFromKeys(
  record: Record<string, unknown>,
  keys: string[],
): boolean | null {
  for (const key of keys) {
    if (!Object.hasOwn(record, key)) {
      continue;
    }

    const value = record[key];
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'number') {
      return value !== 0;
    }

    if (typeof value !== 'string') {
      continue;
    }

    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes'].includes(normalized)) {
      return true;
    }

    if (['false', '0', 'no'].includes(normalized)) {
      return false;
    }
  }

  return null;
}

function normalizeStringArray(values: string[] | undefined): string[] {
  if (!Array.isArray(values)) {
    return [];
  }

  return values
    .map((value) => normalizeString(value))
    .filter((value): value is string => value !== null);
}

function firstStringFromArray(values: string[] | undefined): string | null {
  if (!Array.isArray(values)) {
    return null;
  }

  for (const value of values) {
    const normalized = normalizeString(value);
    if (normalized) {
      return normalized;
    }
  }

  return null;
}

function firstNonEmptyString(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const normalized = normalizeString(value);
    if (normalized) {
      return normalized;
    }
  }

  return null;
}

function normalizeString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function readUnknownString(record: Record<string, unknown>, key: string): string | null {
  return normalizeString(record[key]);
}

function firstNumber(...values: Array<number | null | undefined>): number | null {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }

  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
