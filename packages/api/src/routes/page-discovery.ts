import { neon } from '@neondatabase/serverless';
import { generateId } from '@synthetica/shared';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { HonoEnv } from '../types.js';

const app = new Hono<HonoEnv>();

const DISCOVERY_STATUSES = ['suggested', 'approved', 'rejected', 'monitoring'] as const;

type DiscoveryStatus = typeof DISCOVERY_STATUSES[number];

interface CreateDiscoveredPageBody {
  pageUrl: string;
  pageName?: string;
  pageCategory?: string;
  followerCount?: number;
  source: string;
  samplePosts?: unknown[];
}

interface UpdateDiscoveryStatusBody {
  status: Exclude<DiscoveryStatus, 'suggested'>;
  reason?: string;
}

interface DiscoveredPage {
  id: string;
  orgId: string;
  pageUrl: string;
  pageName: string | null;
  pageCategory: string | null;
  followerCount: number | null;
  source: string;
  status: string;
  samplePosts: unknown[];
  relevanceScore: number | null;
  rejectedReason: string | null;
  createdAt: string;
  updatedAt: string;
}

function getNeonUrl(env: HonoEnv['Bindings']): string {
  return env.NEON_DATABASE_URL || env.NEON_URL || '';
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function isDiscoveryStatus(value: unknown): value is DiscoveryStatus {
  return typeof value === 'string' && DISCOVERY_STATUSES.includes(value as DiscoveryStatus);
}

function isUpdatableDiscoveryStatus(value: unknown): value is UpdateDiscoveryStatusBody['status'] {
  return value === 'approved' || value === 'rejected' || value === 'monitoring';
}

function toNullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function toNullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return [];
}

function parseLimit(value: string | undefined, fallback: number, max: number): number | null {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return Math.min(parsed, max);
}

function parseOffset(value: string | undefined, fallback: number): number | null {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return parsed;
}

function normalizePageUrl(pageUrl: string): string {
  const url = new URL(pageUrl.trim());

  if (url.hostname.toLowerCase() === 'm.facebook.com') {
    url.hostname = 'www.facebook.com';
  }

  url.pathname = url.pathname.replace(/\/+$/, '');

  return url.toString();
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  const payloadPart = parts[1];

  if (!payloadPart) {
    return null;
  }

  try {
    const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function getOrgId(c: Context<HonoEnv>): string | null {
  const contextGet = c.get as unknown as (key: string) => unknown;

  const orgIdFromContext = contextGet('orgId');
  if (typeof orgIdFromContext === 'string' && orgIdFromContext.trim().length > 0) {
    return orgIdFromContext.trim();
  }

  const user = contextGet('user') as { orgId?: string } | undefined;
  if (typeof user?.orgId === 'string' && user.orgId.trim().length > 0) {
    return user.orgId.trim();
  }

  const authHeader = c.req.header('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }

  const payload = decodeJwtPayload(authHeader.slice(7));
  const jwtOrgId = payload?.['org_id'];
  if (typeof jwtOrgId === 'string' && jwtOrgId.trim().length > 0) {
    return jwtOrgId.trim();
  }

  const jwtSub = payload?.['sub'];
  return typeof jwtSub === 'string' && jwtSub.trim().length > 0 ? jwtSub.trim() : null;
}

function mapDiscoveredPage(row: Record<string, unknown>): DiscoveredPage {
  return {
    id: String(row['id']),
    orgId: String(row['org_id']),
    pageUrl: String(row['page_url']),
    pageName: toNullableString(row['page_name']),
    pageCategory: toNullableString(row['page_category']),
    followerCount: toNullableNumber(row['follower_count']),
    source: String(row['source']),
    status: String(row['status']),
    samplePosts: parseJsonArray(row['sample_posts']),
    relevanceScore: toNullableNumber(row['relevance_score']),
    rejectedReason: toNullableString(row['rejected_reason']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

app.get('/', async (c) => {
  const orgId = getOrgId(c);
  if (!orgId) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const status = c.req.query('status');
  const limit = parseLimit(c.req.query('limit'), 50, 100);
  const offset = parseOffset(c.req.query('offset'), 0);

  if (limit === null) {
    return c.json({ error: 'limit must be a non-negative integer' }, 400);
  }

  if (offset === null) {
    return c.json({ error: 'offset must be a non-negative integer' }, 400);
  }

  if (status !== undefined && !isDiscoveryStatus(status)) {
    return c.json({ error: 'status must be one of suggested, approved, rejected, monitoring' }, 400);
  }

  try {
    const neonUrl = getNeonUrl(c.env);
    if (!neonUrl) {
      return c.json({ error: 'NEON_DATABASE_URL is not configured' }, 500);
    }

    const sql = neon(neonUrl);

    if (status) {
      const [pageRows, totalRows] = await Promise.all([
        sql`
          SELECT *
          FROM discovered_fb_pages
          WHERE org_id = ${orgId} AND status = ${status}
          ORDER BY created_at DESC
          LIMIT ${limit}
          OFFSET ${offset}
        `,
        sql`
          SELECT COUNT(*)::int AS count
          FROM discovered_fb_pages
          WHERE org_id = ${orgId} AND status = ${status}
        `,
      ]);

      return c.json({
        pages: pageRows.map((row) => mapDiscoveredPage(row as Record<string, unknown>)),
        total: Number(totalRows[0]?.['count'] ?? 0),
      });
    }

    const [pageRows, totalRows] = await Promise.all([
      sql`
        SELECT *
        FROM discovered_fb_pages
        WHERE org_id = ${orgId}
        ORDER BY created_at DESC
        LIMIT ${limit}
        OFFSET ${offset}
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM discovered_fb_pages
        WHERE org_id = ${orgId}
      `,
    ]);

    return c.json({
      pages: pageRows.map((row) => mapDiscoveredPage(row as Record<string, unknown>)),
      total: Number(totalRows[0]?.['count'] ?? 0),
    });
  } catch (error) {
    console.error('Error listing discovered pages:', error);
    return c.json({ error: 'Failed to list discovered pages' }, 500);
  }
});

app.post('/', async (c) => {
  const orgId = getOrgId(c);
  if (!orgId) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  let body: CreateDiscoveredPageBody;
  try {
    body = await c.req.json<CreateDiscoveredPageBody>();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  if (!isNonEmptyString(body.pageUrl)) {
    return c.json({ error: 'pageUrl is required' }, 400);
  }

  if (!isValidUrl(body.pageUrl)) {
    return c.json({ error: 'pageUrl must be a valid URL' }, 400);
  }

  if (!isNonEmptyString(body.source)) {
    return c.json({ error: 'source is required' }, 400);
  }

  if (body.pageName !== undefined && !isNonEmptyString(body.pageName)) {
    return c.json({ error: 'pageName must be a non-empty string' }, 400);
  }

  if (body.pageCategory !== undefined && !isNonEmptyString(body.pageCategory)) {
    return c.json({ error: 'pageCategory must be a non-empty string' }, 400);
  }

  if (
    body.followerCount !== undefined &&
    (!Number.isInteger(body.followerCount) || body.followerCount < 0)
  ) {
    return c.json({ error: 'followerCount must be a non-negative integer' }, 400);
  }

  if (body.samplePosts !== undefined && !Array.isArray(body.samplePosts)) {
    return c.json({ error: 'samplePosts must be an array' }, 400);
  }

  try {
    const neonUrl = getNeonUrl(c.env);
    if (!neonUrl) {
      return c.json({ error: 'NEON_DATABASE_URL is not configured' }, 500);
    }

    const sql = neon(neonUrl);
    const normalizedPageUrl = normalizePageUrl(body.pageUrl);

    const existingRows = await sql`
      SELECT *
      FROM discovered_fb_pages
      WHERE org_id = ${orgId} AND page_url = ${normalizedPageUrl}
      LIMIT 1
    `;

    const existingRow = existingRows[0];
    if (existingRow) {
      return c.json(mapDiscoveredPage(existingRow as Record<string, unknown>));
    }

    const rateLimitRows = await sql`
      SELECT COUNT(*)::int AS count
      FROM discovered_fb_pages
      WHERE org_id = ${orgId}
        AND created_at >= NOW() - INTERVAL '1 hour'
    `;

    if (Number(rateLimitRows[0]?.['count'] ?? 0) >= 50) {
      return c.json({ error: 'Rate limit exceeded for discovered pages' }, 429);
    }

    const insertedRows = await sql`
      INSERT INTO discovered_fb_pages (
        id,
        org_id,
        page_url,
        page_name,
        page_category,
        follower_count,
        source,
        sample_posts
      )
      VALUES (
        ${generateId()},
        ${orgId},
        ${normalizedPageUrl},
        ${body.pageName?.trim() || null},
        ${body.pageCategory?.trim() || null},
        ${body.followerCount ?? null},
        ${body.source.trim()},
        ${JSON.stringify(body.samplePosts ?? [])}::jsonb
      )
      ON CONFLICT (org_id, page_url) DO NOTHING
      RETURNING *
    `;

    if (insertedRows.length > 0) {
      return c.json(mapDiscoveredPage(insertedRows[0] as Record<string, unknown>), 201);
    }

    const conflictingRows = await sql`
      SELECT *
      FROM discovered_fb_pages
      WHERE org_id = ${orgId} AND page_url = ${normalizedPageUrl}
      LIMIT 1
    `;

    const conflictingRow = conflictingRows[0];
    if (!conflictingRow) {
      return c.json({ error: 'Failed to load discovered page' }, 500);
    }

    return c.json(mapDiscoveredPage(conflictingRow as Record<string, unknown>));
  } catch (error) {
    console.error('Error creating discovered page:', error);
    return c.json({ error: 'Failed to create discovered page' }, 500);
  }
});

app.post('/:id/status', async (c) => {
  const orgId = getOrgId(c);
  if (!orgId) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const id = c.req.param('id');
  if (!isNonEmptyString(id)) {
    return c.json({ error: 'id is required' }, 400);
  }

  let body: UpdateDiscoveryStatusBody;
  try {
    body = await c.req.json<UpdateDiscoveryStatusBody>();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  if (!isUpdatableDiscoveryStatus(body.status)) {
    return c.json({ error: 'status must be one of approved, rejected, monitoring' }, 400);
  }

  if (body.reason !== undefined && !isNonEmptyString(body.reason)) {
    return c.json({ error: 'reason must be a non-empty string' }, 400);
  }

  try {
    const neonUrl = getNeonUrl(c.env);
    if (!neonUrl) {
      return c.json({ error: 'NEON_DATABASE_URL is not configured' }, 500);
    }

    const sql = neon(neonUrl);
    const rejectedReason = body.status === 'rejected' ? body.reason?.trim() || null : null;

    const updatedRows = await sql`
      UPDATE discovered_fb_pages
      SET
        status = ${body.status},
        rejected_reason = ${rejectedReason},
        updated_at = NOW()
      WHERE id = ${id} AND org_id = ${orgId}
      RETURNING *
    `;

    const updatedRow = updatedRows[0];
    if (!updatedRow) {
      return c.json({ error: 'Discovered page not found' }, 404);
    }

    const page = mapDiscoveredPage(updatedRow as Record<string, unknown>);

    if (body.status === 'monitoring') {
      await sql`
        INSERT INTO monitored_fb_pages (
          id,
          org_id,
          page_url,
          page_name,
          status
        )
        VALUES (
          ${generateId()},
          ${orgId},
          ${page.pageUrl},
          ${page.pageName},
          ${'active'}
        )
        ON CONFLICT DO NOTHING
      `;
    }

    return c.json(page);
  } catch (error) {
    console.error('Error updating discovered page status:', error);
    return c.json({ error: 'Failed to update discovered page status' }, 500);
  }
});

app.get('/stats', async (c) => {
  const orgId = getOrgId(c);
  if (!orgId) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  try {
    const neonUrl = getNeonUrl(c.env);
    if (!neonUrl) {
      return c.json({ error: 'NEON_DATABASE_URL is not configured' }, 500);
    }

    const sql = neon(neonUrl);
    const rows = await sql`
      SELECT status, COUNT(*)::int AS count
      FROM discovered_fb_pages
      WHERE org_id = ${orgId}
      GROUP BY status
    `;

    const stats = {
      total: 0,
      suggested: 0,
      approved: 0,
      rejected: 0,
      monitoring: 0,
    };

    for (const row of rows) {
      const status = String(row['status'] ?? '');
      const count = Number(row['count'] ?? 0);

      stats.total += count;

      if (status === 'suggested') {
        stats.suggested = count;
      } else if (status === 'approved') {
        stats.approved = count;
      } else if (status === 'rejected') {
        stats.rejected = count;
      } else if (status === 'monitoring') {
        stats.monitoring = count;
      }
    }

    return c.json(stats);
  } catch (error) {
    console.error('Error fetching discovered page stats:', error);
    return c.json({ error: 'Failed to fetch discovered page stats' }, 500);
  }
});

export default app;
