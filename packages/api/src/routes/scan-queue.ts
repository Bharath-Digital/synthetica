import { Hono } from 'hono';
import type { ApiResponse } from '@synthetica/shared';
import { generateId } from '@synthetica/shared';
import type { HonoEnv } from '../types.js';

const app = new Hono<HonoEnv>();

type ScanQueueStatus = 'pending' | 'running' | 'completed' | 'failed';
const SCAN_QUEUE_STATUSES: ScanQueueStatus[] = ['pending', 'running', 'completed', 'failed'];

interface ScanQueueJobRow {
  id: string;
  org_id: string;
  page_id: string;
  scan_type: string | null;
  priority: number | null;
  status: string;
  posts_found: number | null;
  media_downloaded: number | null;
  error: string | null;
  created_at: string;
  updated_at?: string | null;
}

interface ScanQueueJob {
  id: string;
  orgId: string;
  pageId: string;
  scanType: string | null;
  priority: number | null;
  status: string;
  postsFound: number | null;
  mediaDownloaded: number | null;
  error: string | null;
  createdAt: string;
  updatedAt: string | null;
}

interface CreateScanQueueBody {
  pageId?: unknown;
  scanType?: unknown;
  priority?: unknown;
}

interface UpdateScanQueueBody {
  status?: unknown;
  postsFound?: unknown;
  mediaDownloaded?: unknown;
  error?: unknown;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parsePositiveInteger(value: string | undefined, fallback: number): number | null {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function normalizeMediaDownloaded(value: unknown): number | null {
  if (value === undefined) {
    return null;
  }

  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }

  if (isNonNegativeInteger(value)) {
    return value;
  }

  return null;
}

function mapScanQueueJob(row: ScanQueueJobRow): ScanQueueJob {
  return {
    id: row.id,
    orgId: row.org_id,
    pageId: row.page_id,
    scanType: row.scan_type,
    priority: row.priority,
    status: row.status,
    postsFound: row.posts_found,
    mediaDownloaded: row.media_downloaded,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
  };
}

// GET /api/v1/organic-viral/scan-queue/pending - List pending queue jobs
app.get('/scan-queue/pending', async (c) => {
  const user = c.get('user');
  const limit = parsePositiveInteger(c.req.query('limit'), 10);

  if (limit === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'limit must be a positive integer',
    }, 400);
  }

  try {
    const results = await c.env.SYNTHETICA_DB
      .prepare(`
        SELECT *
        FROM organic_viral_scan_queue
        WHERE org_id = ? AND status = ?
        ORDER BY priority ASC, created_at ASC
        LIMIT ?
      `)
      .bind(user.orgId, 'pending', limit)
      .all<ScanQueueJobRow>();

    return c.json<ApiResponse<ScanQueueJob[]>>({
      success: true,
      data: results.results.map(mapScanQueueJob),
    });
  } catch (error) {
    console.error('Error fetching pending scan queue jobs:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch pending scan jobs',
    }, 500);
  }
});

// PATCH /api/v1/organic-viral/scan-queue/:id - Update a queue job
app.patch('/scan-queue/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');

  let body: UpdateScanQueueBody;
  try {
    body = await c.req.json<UpdateScanQueueBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!isNonEmptyString(body.status)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'status is required',
    }, 400);
  }

  const status = body.status.trim();

  if (!SCAN_QUEUE_STATUSES.includes(status as ScanQueueStatus)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'status must be one of pending, running, completed, failed',
    }, 400);
  }

  if (body.postsFound !== undefined && !isNonNegativeInteger(body.postsFound)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'postsFound must be a non-negative integer',
    }, 400);
  }

  const mediaDownloaded = normalizeMediaDownloaded(body.mediaDownloaded);
  if (body.mediaDownloaded !== undefined && mediaDownloaded === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'mediaDownloaded must be a non-negative integer or boolean',
    }, 400);
  }

  if (body.error !== undefined && body.error !== null && !isNonEmptyString(body.error)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'error must be a non-empty string or null',
    }, 400);
  }

  const postsFound = body.postsFound as number | undefined;
  const normalizedError =
    body.error === undefined ? undefined : body.error === null ? null : (body.error as string).trim();

  try {
    const setClauses = ['status = ?'];
    const values: Array<string | number | null> = [status];

    if (postsFound !== undefined) {
      setClauses.push('posts_found = ?');
      values.push(postsFound);
    }

    if (body.mediaDownloaded !== undefined) {
      setClauses.push('media_downloaded = ?');
      values.push(mediaDownloaded);
    }

    if (normalizedError !== undefined) {
      setClauses.push('error = ?');
      values.push(normalizedError);
    }

    values.push(id, user.orgId);

    const result = await c.env.SYNTHETICA_DB
      .prepare(`
        UPDATE organic_viral_scan_queue
        SET ${setClauses.join(', ')}
        WHERE id = ? AND org_id = ?
      `)
      .bind(...values)
      .run();

    if ((result.meta.changes ?? 0) === 0) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Scan job not found',
      }, 404);
    }

    const job = await c.env.SYNTHETICA_DB
      .prepare(`
        SELECT *
        FROM organic_viral_scan_queue
        WHERE id = ? AND org_id = ?
        LIMIT 1
      `)
      .bind(id, user.orgId)
      .first<ScanQueueJobRow>();

    if (!job) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Scan job not found',
      }, 404);
    }

    return c.json<ApiResponse<ScanQueueJob>>({
      success: true,
      data: mapScanQueueJob(job),
    });
  } catch (error) {
    console.error('Error updating scan queue job:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to update scan job',
    }, 500);
  }
});

// POST /api/v1/organic-viral/scan-queue - Create a queue job
app.post('/scan-queue', async (c) => {
  const user = c.get('user');

  let body: CreateScanQueueBody;
  try {
    body = await c.req.json<CreateScanQueueBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!isNonEmptyString(body.pageId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageId is required',
    }, 400);
  }

  if (body.scanType !== undefined && !isNonEmptyString(body.scanType)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'scanType must be a non-empty string',
    }, 400);
  }

  if (body.priority !== undefined && !isNonNegativeInteger(body.priority)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'priority must be a non-negative integer',
    }, 400);
  }

  const id = generateId();
  const pageId = body.pageId.trim();
  const scanType = body.scanType === undefined ? undefined : (body.scanType as string).trim();
  const priority = body.priority as number | undefined;

  try {
    const columns = ['id', 'org_id', 'page_id', 'status'];
    const placeholders = ['?', '?', '?', '?'];
    const values: Array<string | number> = [id, user.orgId, pageId, 'pending'];

    if (scanType !== undefined) {
      columns.push('scan_type');
      placeholders.push('?');
      values.push(scanType);
    }

    if (priority !== undefined) {
      columns.push('priority');
      placeholders.push('?');
      values.push(priority);
    }

    await c.env.SYNTHETICA_DB
      .prepare(`
        INSERT INTO organic_viral_scan_queue (${columns.join(', ')})
        VALUES (${placeholders.join(', ')})
      `)
      .bind(...values)
      .run();

    const job = await c.env.SYNTHETICA_DB
      .prepare(`
        SELECT *
        FROM organic_viral_scan_queue
        WHERE id = ? AND org_id = ?
        LIMIT 1
      `)
      .bind(id, user.orgId)
      .first<ScanQueueJobRow>();

    if (!job) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Failed to load created scan job',
      }, 500);
    }

    return c.json<ApiResponse<ScanQueueJob>>({
      success: true,
      data: mapScanQueueJob(job),
    }, 201);
  } catch (error) {
    console.error('Error creating scan queue job:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to create scan job',
    }, 500);
  }
});

export default app;
