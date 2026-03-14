#!/usr/bin/env tsx

import pg from 'pg';

import { normalizeFBUrl, sleep } from './utils.js';

const DEFAULT_LIMIT = 20;
const POST_DELAY_MS = 2_000;
const DEFAULT_API_BASE_URL = 'https://synthetica-api.ashwinsokke.workers.dev';
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
const HTML_ACCEPT_HEADER =
  'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8';
const VIDEO_ACCEPT_HEADER = 'video/*,*/*;q=0.8';

type UploadRouteStyle = 'page-and-post' | 'post-only';

interface CliOptions {
  limit: number;
  orgId: string;
  dryRun: boolean;
  retryFailed: boolean;
}

interface PendingPost {
  id: string;
  org_id: string;
  page_id: string;
  post_url: string;
  post_type: 'reel' | 'video';
  enrichment_status: string | null;
  created_at: string;
}

interface DownloadedVideo {
  buffer: Buffer;
  contentType: string;
  filename: string;
  sourceUrl: string;
}

interface UploadResult {
  endpoint: string;
  r2VideoKey: string;
}

interface UploadPayload {
  success?: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

class UnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnavailableError';
  }
}

class RetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RetryableError';
  }
}

function printUsage(): void {
  console.log(
    'Usage: pnpm --filter @synthetica/scraper enrich -- --org-id <id> [--limit N] [--dry-run] [--retry-failed]'
  );
}

function parseArgs(argv: string[]): CliOptions {
  let limit = DEFAULT_LIMIT;
  let orgId: string | null = null;
  let dryRun = false;
  let retryFailed = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--limit') {
      const next = argv[index + 1];
      if (!next) {
        throw new Error('--limit requires a value');
      }

      const parsedLimit = Number.parseInt(next, 10);
      if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
        throw new Error('--limit must be a positive integer');
      }

      limit = parsedLimit;
      index += 1;
      continue;
    }

    if (arg === '--org-id') {
      const next = argv[index + 1];
      if (!next) {
        throw new Error('--org-id requires a value');
      }

      orgId = next;
      index += 1;
      continue;
    }

    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }

    if (arg === '--retry-failed') {
      retryFailed = true;
      continue;
    }

    if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!orgId) {
    throw new Error('--org-id is required');
  }

  return {
    limit,
    orgId,
    dryRun,
    retryFailed,
  };
}

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} env var is required`);
  }

  return value;
}

function getApiAuthToken(dryRun: boolean): string {
  const token =
    process.env.API_TOKEN?.trim() ||
    process.env.SUPABASE_JWT?.trim() ||
    process.env.SUPABASE_ACCESS_TOKEN?.trim();

  if (token) {
    return token;
  }

  if (dryRun) {
    return '';
  }

  throw new Error('API_TOKEN, SUPABASE_JWT, or SUPABASE_ACCESS_TOKEN env var is required');
}

function buildQueryStatuses(retryFailed: boolean): string[] {
  return retryFailed ? ['pending', 'stub', 'failed'] : ['pending', 'stub'];
}

async function getPostsToEnrich(
  pool: pg.Pool,
  orgId: string,
  limit: number,
  retryFailed: boolean
): Promise<PendingPost[]> {
  const result = await pool.query<PendingPost>(
    `SELECT id::text, org_id, page_id, post_url, post_type, enrichment_status, created_at::text
     FROM fb_organic_posts
     WHERE COALESCE(enrichment_status, 'pending') = ANY($2::text[])
       AND (post_type = 'reel' OR post_type = 'video')
       AND org_id = $1
     ORDER BY created_at ASC
     LIMIT $3`,
    [orgId, buildQueryStatuses(retryFailed), limit]
  );

  return result.rows;
}

function buildFacebookPageCandidates(postUrl: string): string[] {
  const normalizedUrl = normalizeFBUrl(postUrl);
  const candidates = new Set<string>();

  try {
    const parsedUrl = new URL(normalizedUrl);

    if (parsedUrl.hostname === 'fb.watch') {
      const watchId = parsedUrl.pathname.split('/').filter(Boolean)[0];
      if (watchId) {
        for (const host of ['m.facebook.com', 'mbasic.facebook.com', 'www.facebook.com']) {
          const variant = new URL(`https://${host}/watch/`);
          variant.searchParams.set('v', watchId);
          candidates.add(variant.toString());
        }
      }
    }

    if (parsedUrl.hostname.endsWith('facebook.com')) {
      for (const host of ['m.facebook.com', 'mbasic.facebook.com', 'www.facebook.com']) {
        const variant = new URL(parsedUrl.toString());
        variant.hostname = host;
        candidates.add(variant.toString());
      }
    }
  } catch {
    candidates.add(normalizedUrl);
    return [...candidates];
  }

  candidates.add(normalizedUrl);
  return [...candidates];
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function decodeEscapedUrl(value: string): string {
  return decodeHtmlEntities(value)
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

function sanitizeVideoUrl(candidate: string): string | null {
  const decoded = decodeEscapedUrl(candidate.trim());

  try {
    const parsed = new URL(decoded);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

function extractVideoUrlCandidates(html: string): string[] {
  const patterns = [
    /"playable_url_quality_hd":"([^"]+)"/g,
    /"browser_native_hd_url":"([^"]+)"/g,
    /"playable_url":"([^"]+)"/g,
    /"browser_native_sd_url":"([^"]+)"/g,
    /"video_url":"([^"]+)"/g,
    /<meta[^>]+property=["']og:video(?::url)?["'][^>]+content=["']([^"']+)["']/gi,
    /<meta[^>]+name=["']twitter:player:stream["'][^>]+content=["']([^"']+)["']/gi,
    new RegExp(String.raw`https?:\\/\\/[A-Za-z0-9./_%?=&-]+\.mp4[^"'\\s<]*`, 'g'),
  ];

  const urls = new Set<string>();

  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) {
      const rawValue = match[1] ?? match[0];
      if (!rawValue) {
        continue;
      }

      const sanitized = sanitizeVideoUrl(rawValue);
      if (sanitized) {
        urls.add(sanitized);
      }
    }
  }

  return [...urls];
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        accept: HTML_ACCEPT_HEADER,
        'accept-language': 'en-US,en;q=0.9',
        'user-agent': DEFAULT_USER_AGENT,
      },
      redirect: 'follow',
    });

    if (!response.ok) {
      return null;
    }

    return await response.text();
  } catch {
    return null;
  }
}

function inferVideoFilename(postId: string, videoUrl: string, contentType: string): string {
  try {
    const parsedUrl = new URL(videoUrl);
    const pathSegment = parsedUrl.pathname.split('/').filter(Boolean).pop();
    if (pathSegment && pathSegment.includes('.')) {
      return pathSegment;
    }
  } catch {
    // Fall through to extension inference.
  }

  const extension = contentType.includes('webm')
    ? 'webm'
    : contentType.includes('quicktime')
      ? 'mov'
      : 'mp4';

  return `${postId}.${extension}`;
}

async function downloadVideoFile(postId: string, videoUrls: string[]): Promise<DownloadedVideo | null> {
  for (const videoUrl of videoUrls) {
    try {
      const response = await fetch(videoUrl, {
        headers: {
          accept: VIDEO_ACCEPT_HEADER,
          referer: 'https://www.facebook.com/',
          'user-agent': DEFAULT_USER_AGENT,
        },
        redirect: 'follow',
      });

      if (!response.ok) {
        continue;
      }

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength === 0) {
        continue;
      }

      const contentTypeHeader = response.headers.get('content-type') ?? 'video/mp4';
      const contentType = contentTypeHeader.split(';')[0]?.trim() || 'video/mp4';
      const filename = inferVideoFilename(postId, videoUrl, contentType);

      return {
        buffer: Buffer.from(arrayBuffer),
        contentType,
        filename,
        sourceUrl: videoUrl,
      };
    } catch {
      continue;
    }
  }

  return null;
}

async function downloadFacebookVideo(post: PendingPost): Promise<DownloadedVideo> {
  const candidatePages = buildFacebookPageCandidates(post.post_url);

  for (const pageUrl of candidatePages) {
    const html = await fetchHtml(pageUrl);
    if (!html) {
      continue;
    }

    const candidateVideoUrls = extractVideoUrlCandidates(html);
    if (!candidateVideoUrls.length) {
      continue;
    }

    const video = await downloadVideoFile(post.id, candidateVideoUrls);
    if (video) {
      return video;
    }
  }

  throw new UnavailableError('No downloadable Facebook video URL found');
}

function extractUploadKey(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const data = (payload as UploadPayload).data;
  if (!data || typeof data !== 'object') {
    return null;
  }

  const directKey = data.r2VideoKey;
  if (typeof directKey === 'string' && directKey.length > 0) {
    return directKey;
  }

  const fallbackKey = data.key;
  if (typeof fallbackKey === 'string' && fallbackKey.length > 0) {
    return fallbackKey;
  }

  return null;
}

function inferUploadKey(post: PendingPost, routeStyle: UploadRouteStyle): string {
  if (routeStyle === 'page-and-post') {
    return `organic-viral/${post.org_id}/${post.id}/video.mp4`;
  }

  return `organic-viral/${post.org_id}/${post.id}/video.mp4`;
}

async function uploadVideoToApi(
  post: PendingPost,
  video: DownloadedVideo,
  apiBaseUrl: string,
  apiToken: string
): Promise<UploadResult> {
  const targets: Array<{ style: UploadRouteStyle; url: string }> = [
    {
      style: 'page-and-post',
      url: `${apiBaseUrl}/api/v1/media-upload/${encodeURIComponent(post.page_id)}/${encodeURIComponent(post.id)}`,
    },
    {
      style: 'post-only',
      url: `${apiBaseUrl}/api/v1/media-upload/${encodeURIComponent(post.id)}`,
    },
  ];

  for (const target of targets) {
    const formData = new FormData();
    formData.append('video', new Blob([video.buffer], { type: video.contentType }), video.filename);

    const response = await fetch(target.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
      },
      body: formData,
    });

    if (response.status === 404) {
      continue;
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new RetryableError(
        `Upload failed (${response.status})${errorText ? `: ${errorText.slice(0, 200)}` : ''}`
      );
    }

    const payload = await response.json().catch(() => null);
    const r2VideoKey = extractUploadKey(payload) ?? inferUploadKey(post, target.style);

    return {
      endpoint: target.url,
      r2VideoKey,
    };
  }

  throw new RetryableError('No media-upload endpoint accepted the request');
}

async function updatePostAsEnriched(
  pool: pg.Pool,
  post: PendingPost,
  mediaUrl: string,
  r2VideoKey: string
): Promise<void> {
  await pool.query(
    `UPDATE fb_organic_posts
     SET enrichment_status = 'enriched',
         enriched_at = NOW(),
         media_type = 'video',
         r2_video_key = $2,
         media_url = $3,
         updated_at = NOW()
     WHERE id = $1`,
    [post.id, r2VideoKey, mediaUrl]
  );
}

async function updatePostStatus(
  pool: pg.Pool,
  postId: string,
  status: 'failed' | 'unavailable'
): Promise<void> {
  await pool.query(
    `UPDATE fb_organic_posts
     SET enrichment_status = $2,
         updated_at = NOW()
     WHERE id = $1`,
    [postId, status]
  );
}

async function updatePostStatusSafely(
  pool: pg.Pool,
  postId: string,
  status: 'failed' | 'unavailable',
  progressLabel: string
): Promise<void> {
  try {
    await updatePostStatus(pool, postId, status);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${progressLabel} could not persist ${status} status: ${message}`);
  }
}

async function enrichPost(
  pool: pg.Pool,
  post: PendingPost,
  apiBaseUrl: string,
  apiToken: string,
  progressLabel: string,
  dryRun: boolean
): Promise<'enriched' | 'failed' | 'unavailable'> {
  console.log(`${progressLabel} Enriching post ${post.id} (${post.post_type}) from ${post.post_url}`);

  if (dryRun) {
    console.log(`${progressLabel} dry-run: would download and upload this post`);
    return 'enriched';
  }

  try {
    console.log(`${progressLabel} downloading...`);
    const video = await downloadFacebookVideo(post);
    console.log(`${progressLabel} downloaded ${video.buffer.byteLength} bytes from ${video.sourceUrl}`);

    console.log(`${progressLabel} uploading...`);
    const upload = await uploadVideoToApi(post, video, apiBaseUrl, apiToken);

    await updatePostAsEnriched(pool, post, video.sourceUrl, upload.r2VideoKey);
    console.log(`${progressLabel} uploaded via ${upload.endpoint}`);
    console.log(`${progressLabel} done`);
    return 'enriched';
  } catch (error) {
    if (error instanceof UnavailableError) {
      await updatePostStatusSafely(pool, post.id, 'unavailable', progressLabel);
      console.log(`${progressLabel} unavailable: ${error.message}`);
      return 'unavailable';
    }

    const message = error instanceof Error ? error.message : String(error);
    await updatePostStatusSafely(pool, post.id, 'failed', progressLabel);
    console.error(`${progressLabel} failed: ${message}`);
    return 'failed';
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const neonDatabaseUrl = getRequiredEnv('NEON_DATABASE_URL');
  const apiBaseUrl = process.env.SYNTHETICA_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL;
  const apiToken = getApiAuthToken(options.dryRun);

  const pool = new pg.Pool({
    connectionString: neonDatabaseUrl,
    max: 4,
  });

  try {
    const posts = await getPostsToEnrich(pool, options.orgId, options.limit, options.retryFailed);
    if (!posts.length) {
      console.log('No matching Facebook video/reel posts need enrichment.');
      return;
    }

    console.log(
      `Found ${posts.length} post(s) for org ${options.orgId} ${options.dryRun ? '(dry-run)' : ''}`.trim()
    );

    let enrichedCount = 0;
    let unavailableCount = 0;
    let failedCount = 0;

    for (const [index, post] of posts.entries()) {
      const progressLabel = `[${index + 1}/${posts.length}]`;
      const result = await enrichPost(pool, post, apiBaseUrl, apiToken, progressLabel, options.dryRun);

      if (result === 'enriched') {
        enrichedCount += 1;
      } else if (result === 'unavailable') {
        unavailableCount += 1;
      } else {
        failedCount += 1;
      }

      const isLastPost = index === posts.length - 1;
      if (!isLastPost) {
        console.log(`${progressLabel} waiting ${POST_DELAY_MS / 1_000}s before next post...`);
        await sleep(POST_DELAY_MS);
      }
    }

    console.log(
      `Finished batch. enriched=${enrichedCount} unavailable=${unavailableCount} failed=${failedCount}`
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Fatal error: ${message}`);
  printUsage();
  process.exitCode = 1;
});
