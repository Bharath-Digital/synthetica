#!/usr/bin/env tsx

import { execFile } from 'child_process';
import { access, readFile, unlink } from 'fs/promises';
import os from 'os';
import { join } from 'path';
import pg from 'pg';

import { normalizeFBUrl, sleep } from './utils.js';

const DEFAULT_LIMIT = 20;
const POST_DELAY_MS = 2_000;
const DEFAULT_API_BASE_URL = 'https://synthetica-api.ashwinsokke.workers.dev';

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

async function downloadFacebookVideo(post: PendingPost): Promise<DownloadedVideo> {
  const sourceUrl = normalizeFBUrl(post.post_url);
  const tempFileName = `synthetica-${post.id.replace(/[^a-zA-Z0-9_-]/g, '_')}-${Date.now()}.mp4`;
  const outputPath = join(os.tmpdir(), tempFileName);

  try {
    await new Promise<void>((resolve, reject) => {
      execFile(
        'yt-dlp',
        [
          '-f',
          'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
          '--merge-output-format',
          'mp4',
          '-o',
          outputPath,
          sourceUrl,
        ],
        { maxBuffer: 10 * 1024 * 1024 },
        (error) => {
          if (error) {
            reject(new UnavailableError(`yt-dlp failed for ${sourceUrl}`));
            return;
          }

          resolve();
        }
      );
    });

    await access(outputPath);
    const buffer = await readFile(outputPath);

    return {
      buffer,
      contentType: 'video/mp4',
      filename: 'video.mp4',
      sourceUrl,
    };
  } catch (error) {
    if (error instanceof UnavailableError) {
      throw error;
    }

    throw new UnavailableError(`No downloadable Facebook video found for ${sourceUrl}`);
  } finally {
    await unlink(outputPath).catch(() => undefined);
  }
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
