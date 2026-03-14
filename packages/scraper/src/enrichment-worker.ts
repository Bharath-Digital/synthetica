#!/usr/bin/env tsx

import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { execFile } from 'child_process';
import { access, open, readFile, stat, unlink } from 'fs/promises';
import os from 'os';
import { join } from 'path';
import pg from 'pg';

import { normalizeFBUrl, sleep } from './utils.js';

const DEFAULT_LIMIT = 20;
const DEFAULT_MIN_LIKES = 200;
const POST_DELAY_MS = 2_000;
const DEFAULT_API_BASE_URL = 'https://synthetica-api.ashwinsokke.workers.dev';
const MB = 1024 * 1024;
const API_UPLOAD_THRESHOLD_BYTES = 100 * MB;
const MULTIPART_PART_SIZE_BYTES = 50 * MB;

type UploadRouteStyle = 'page-and-post' | 'post-only';

interface CliOptions {
  limit: number;
  orgId: string;
  dryRun: boolean;
  retryFailed: boolean;
  minLikes: number;
}

interface PendingPost {
  id: string;
  org_id: string;
  page_id: string;
  post_url: string;
  post_type: 'reel' | 'video';
  likes_count: number;
  enrichment_status: string | null;
  created_at: string;
}

interface DownloadedVideo {
  filePath: string;
  sizeBytes: number;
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
    'Usage: pnpm --filter @synthetica/scraper enrich -- --org-id <id> [--limit N] [--min-likes N] [--dry-run] [--retry-failed]'
  );
  console.log('  --min-likes N  Only enrich posts with >= N likes (default: 200, use 0 to disable)');
}

function parseArgs(argv: string[]): CliOptions {
  let limit = DEFAULT_LIMIT;
  let orgId: string | null = null;
  let dryRun = false;
  let retryFailed = false;
  let minLikes = DEFAULT_MIN_LIKES;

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

    if (arg === '--min-likes') {
      const next = argv[index + 1];
      if (!next) {
        throw new Error('--min-likes requires a value');
      }

      const parsed = Number.parseInt(next, 10);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new Error('--min-likes must be a non-negative integer');
      }

      minLikes = parsed;
      index += 1;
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
    minLikes,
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
  retryFailed: boolean,
  minLikes: number
): Promise<PendingPost[]> {
  const result = await pool.query<PendingPost>(
    `SELECT id::text, org_id, page_id, post_url, post_type, COALESCE(likes_count, 0) as likes_count, enrichment_status, created_at::text
     FROM fb_organic_posts
     WHERE COALESCE(enrichment_status, 'pending') = ANY($2::text[])
       AND (post_type = 'reel' OR post_type = 'video')
       AND org_id = $1
       AND COALESCE(likes_count, 0) >= $4
     ORDER BY likes_count DESC, created_at ASC
     LIMIT $3`,
    [orgId, buildQueryStatuses(retryFailed), limit, minLikes]
  );

  return result.rows;
}

async function markBelowThresholdSkipped(
  pool: pg.Pool,
  orgId: string,
  minLikes: number
): Promise<number> {
  const result = await pool.query(
    `UPDATE fb_organic_posts
     SET enrichment_status = 'skipped_low_engagement', updated_at = NOW()
     WHERE org_id = $1
       AND (post_type = 'reel' OR post_type = 'video')
       AND COALESCE(enrichment_status, 'pending') IN ('pending', 'stub')
       AND COALESCE(likes_count, 0) < $2`,
    [orgId, minLikes]
  );

  return result.rowCount ?? 0;
}

function getYtDlpFormat(post: PendingPost): string {
  if (post.post_type === 'reel') {
    return 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best';
  }

  return 'bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[ext=mp4]/best';
}

async function downloadWithQualityCap(post: PendingPost): Promise<DownloadedVideo> {
  const sourceUrl = normalizeFBUrl(post.post_url);
  const tempFileName = `synthetica-${post.id.replace(/[^a-zA-Z0-9_-]/g, '_')}-${Date.now()}.mp4`;
  const outputPath = join(os.tmpdir(), tempFileName);

  try {
    await new Promise<void>((resolve, reject) => {
      execFile(
        'yt-dlp',
        [
          '-f',
          getYtDlpFormat(post),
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
    const fileStats = await stat(outputPath);

    return {
      filePath: outputPath,
      sizeBytes: fileStats.size,
      contentType: 'video/mp4',
      filename: 'video.mp4',
      sourceUrl,
    };
  } catch (error) {
    await unlink(outputPath).catch(() => undefined);

    if (error instanceof UnavailableError) {
      throw error;
    }

    throw new UnavailableError(`No downloadable Facebook video found for ${sourceUrl}`);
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
    return buildR2VideoKey(post);
  }

  return buildR2VideoKey(post);
}

function buildR2VideoKey(post: PendingPost): string {
  return `organic-viral/${post.org_id}/${post.id}/video.mp4`;
}

async function uploadVideoToApi(
  post: PendingPost,
  video: DownloadedVideo,
  apiBaseUrl: string,
  apiToken: string
): Promise<UploadResult> {
  const fileBuffer = await readFile(video.filePath);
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
    formData.append('video', new Blob([fileBuffer], { type: video.contentType }), video.filename);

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

async function uploadToR2Direct(filePath: string, r2Key: string, contentType: string): Promise<string> {
  const accountId = getRequiredEnv('R2_ACCOUNT_ID');
  const accessKeyId = getRequiredEnv('R2_ACCESS_KEY_ID');
  const secretAccessKey = getRequiredEnv('R2_SECRET_ACCESS_KEY');
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || 'synthetica-assets';
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
  const client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
  const fileStats = await stat(filePath);
  const totalParts = Math.ceil(fileStats.size / MULTIPART_PART_SIZE_BYTES);
  let uploadId: string | undefined;

  const fileHandle = await open(filePath, 'r');

  try {
    const createResponse = await client.send(
      new CreateMultipartUploadCommand({
        Bucket: bucketName,
        Key: r2Key,
        ContentType: contentType,
      })
    );
    uploadId = createResponse.UploadId;

    if (!uploadId) {
      throw new RetryableError(`R2 multipart upload did not return an upload ID for ${r2Key}`);
    }

    const completedParts: Array<{ ETag: string; PartNumber: number }> = [];

    for (let partIndex = 0; partIndex < totalParts; partIndex += 1) {
      const partNumber = partIndex + 1;
      const partOffset = partIndex * MULTIPART_PART_SIZE_BYTES;
      const bytesToRead = Math.min(MULTIPART_PART_SIZE_BYTES, fileStats.size - partOffset);
      const chunk = Buffer.allocUnsafe(bytesToRead);
      const { bytesRead } = await fileHandle.read(chunk, 0, bytesToRead, partOffset);

      if (bytesRead <= 0) {
        throw new RetryableError(`Unable to read multipart chunk ${partNumber} for ${r2Key}`);
      }

      const body = bytesRead === chunk.byteLength ? chunk : chunk.subarray(0, bytesRead);
      console.log(`[multipart] uploading part ${partNumber}/${totalParts} (${body.byteLength} bytes) to ${r2Key}`);

      const uploadPartResponse = await client.send(
        new UploadPartCommand({
          Bucket: bucketName,
          Key: r2Key,
          UploadId: uploadId,
          PartNumber: partNumber,
          Body: body,
          ContentLength: body.byteLength,
        })
      );

      if (!uploadPartResponse.ETag) {
        throw new RetryableError(`R2 multipart upload did not return an ETag for part ${partNumber}`);
      }

      completedParts.push({
        ETag: uploadPartResponse.ETag,
        PartNumber: partNumber,
      });
      console.log(`[multipart] completed part ${partNumber}/${totalParts} for ${r2Key}`);
    }

    await client.send(
      new CompleteMultipartUploadCommand({
        Bucket: bucketName,
        Key: r2Key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: completedParts,
        },
      })
    );

    return r2Key;
  } catch (error) {
    if (uploadId) {
      await client
        .send(
          new AbortMultipartUploadCommand({
            Bucket: bucketName,
            Key: r2Key,
            UploadId: uploadId,
          })
        )
        .catch((abortError) => {
          const message = abortError instanceof Error ? abortError.message : String(abortError);
          console.error(`[multipart] failed to abort ${r2Key}: ${message}`);
        });
    }

    if (error instanceof RetryableError) {
      throw error;
    }

    const message = error instanceof Error ? error.message : String(error);
    throw new RetryableError(`Direct R2 upload failed for ${r2Key}: ${message}`);
  } finally {
    await fileHandle.close();
  }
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

  let tempFilePath: string | null = null;

  try {
    console.log(`${progressLabel} downloading...`);
    const video = await downloadWithQualityCap(post);
    tempFilePath = video.filePath;
    console.log(`${progressLabel} downloaded ${video.sizeBytes} bytes from ${video.sourceUrl}`);

    if (video.sizeBytes < API_UPLOAD_THRESHOLD_BYTES) {
      console.log(`${progressLabel} uploading via API...`);
      const upload = await uploadVideoToApi(post, video, apiBaseUrl, apiToken);

      await updatePostAsEnriched(pool, post, video.sourceUrl, upload.r2VideoKey);
      console.log(`${progressLabel} uploaded via ${upload.endpoint}`);
    } else {
      const r2VideoKey = buildR2VideoKey(post);
      console.log(`${progressLabel} uploading directly to R2 (${video.sizeBytes} bytes)...`);
      const uploadedKey = await uploadToR2Direct(video.filePath, r2VideoKey, video.contentType);

      await updatePostAsEnriched(pool, post, video.sourceUrl, uploadedKey);
      console.log(`${progressLabel} uploaded directly to R2 as ${uploadedKey}`);
    }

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
  } finally {
    if (tempFilePath) {
      await unlink(tempFilePath).catch(() => undefined);
    }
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
    // Mark low-engagement posts as skipped so they don't clutter future runs
    if (options.minLikes > 0) {
      const skippedCount = await markBelowThresholdSkipped(pool, options.orgId, options.minLikes);
      if (skippedCount > 0) {
        console.log(`Skipped ${skippedCount} post(s) below ${options.minLikes} likes threshold`);
      }
    }

    const posts = await getPostsToEnrich(pool, options.orgId, options.limit, options.retryFailed, options.minLikes);
    if (!posts.length) {
      console.log(`No matching Facebook video/reel posts need enrichment (min likes: ${options.minLikes}).`);
      return;
    }

    console.log(
      `Found ${posts.length} post(s) for org ${options.orgId} (min ${options.minLikes} likes) ${options.dryRun ? '(dry-run)' : ''}`.trim()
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
