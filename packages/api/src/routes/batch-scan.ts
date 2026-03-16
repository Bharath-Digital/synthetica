/**
 * Batch Scan Routes — bulk operations for scanning and enrichment
 */
import { Hono } from 'hono';
import { generateId } from '@synthetica/shared';
// @ts-ignore
import pg from 'pg';
import type { HonoEnv } from '../types';

const app = new Hono<HonoEnv>();

const CREATE_ORGANIC_VIRAL_SCAN_QUEUE_TABLE = `
  CREATE TABLE IF NOT EXISTS organic_viral_scan_queue (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    page_id TEXT NOT NULL,
    scan_type TEXT DEFAULT 'full',
    priority INTEGER DEFAULT 5,
    status TEXT DEFAULT 'pending',
    posts_found INTEGER DEFAULT 0,
    media_downloaded INTEGER DEFAULT 0,
    error TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  );
`;

const poolCache = new Map<string, InstanceType<typeof pg.Pool>>();
function getPool(env: HonoEnv['Bindings']) {
  const connStr = (env.HYPERDRIVE?.connectionString || env.NEON_DATABASE_URL) as string;
  let pool = poolCache.get(connStr);
  if (!pool) {
    pool = new pg.Pool({ connectionString: connStr, max: 3 });
    poolCache.set(connStr, pool);
  }
  return pool;
}

// POST /batch/scan-all — trigger scan for ALL monitored pages
app.post('/scan-all', async (c) => {
  const user = c.get('user');
  const orgId = user.orgId;
  const pool = getPool(c.env);

  try {
    await pool.query(CREATE_ORGANIC_VIRAL_SCAN_QUEUE_TABLE);

    const pages = await pool.query(
      'SELECT id, page_name FROM monitored_fb_pages WHERE org_id = $1 AND status = $2',
      [orgId, 'active']
    );

    if (!pages.rows.length) {
      return c.json({ success: true, data: { jobIds: [] as string[], message: 'No active pages' } });
    }

    const jobIds: string[] = [];
    for (const page of pages.rows) {
      const jobId = generateId();
      await pool.query(
        `INSERT INTO organic_viral_scan_queue (id, org_id, page_id, scan_type, status, priority)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [jobId, orgId, page.id, 'full', 'pending', 5]
      );
      jobIds.push(jobId);
    }

    return c.json({ success: true, data: { jobIds, pagesQueued: jobIds.length } });
  } catch (error) {
    console.error('Batch scan-all error:', error);
    return c.json({ success: false, error: 'Failed to queue batch scan' }, 500);
  }
});

// POST /batch/enrich — queue all pending posts for enrichment
app.post('/enrich', async (c) => {
  const user = c.get('user');
  const orgId = user.orgId;
  const pool = getPool(c.env);

  try {
    const enrichedResult = await pool.query(
      `UPDATE fb_organic_posts
       SET enrichment_status = 'enriched', enriched_at = NOW(), updated_at = NOW()
       WHERE org_id = $1
         AND enrichment_status = 'pending'
         AND media_url IS NOT NULL
         AND BTRIM(media_url) <> ''
       RETURNING id`,
      [orgId]
    );
    const queuedResult = await pool.query(
      `UPDATE fb_organic_posts
       SET enrichment_status = 'pending', updated_at = NOW()
       WHERE org_id = $1
         AND post_type IN ('video', 'reel')
         AND (enrichment_status = 'stub' OR enrichment_status IS NULL)
       RETURNING id`,
      [orgId]
    );

    const postsEnriched = enrichedResult.rowCount || 0;
    const postsQueued = queuedResult.rowCount || 0;

    return c.json({
      success: true,
      data: {
        postsEnriched,
        postsQueued,
        postsUpdated: postsEnriched + postsQueued,
      },
    });
  } catch (error) {
    console.error('Batch enrich error:', error);
    return c.json({ success: false, error: 'Failed to queue enrichment' }, 500);
  }
});

// GET /batch/status — overall enrichment stats
app.get('/status', async (c) => {
  const user = c.get('user');
  const orgId = user.orgId;
  const pool = getPool(c.env);

  try {
    const [pageResult, postResult, lastScan] = await Promise.all([
      pool.query('SELECT COUNT(*)::int as count FROM monitored_fb_pages WHERE org_id = $1', [orgId]),
      pool.query(`
        SELECT
          COUNT(*)::int as total,
          COUNT(*) FILTER (WHERE enrichment_status = 'enriched')::int as enriched,
          COUNT(*) FILTER (WHERE enrichment_status = 'pending' OR enrichment_status IS NULL)::int as pending,
          COUNT(*) FILTER (WHERE enrichment_status = 'failed')::int as failed
        FROM fb_organic_posts WHERE org_id = $1
      `, [orgId]),
      pool.query('SELECT MAX(last_scan_at) as last_scan FROM monitored_fb_pages WHERE org_id = $1', [orgId]),
    ]);

    return c.json({
      success: true,
      data: {
        totalPages: pageResult.rows[0]?.count || 0,
        totalPosts: postResult.rows[0]?.total || 0,
        enrichedPosts: postResult.rows[0]?.enriched || 0,
        pendingPosts: postResult.rows[0]?.pending || 0,
        failedPosts: postResult.rows[0]?.failed || 0,
        lastScanAt: lastScan.rows[0]?.last_scan || null,
      },
    });
  } catch (error) {
    console.error('Batch status error:', error);
    return c.json({ success: false, error: 'Failed to get stats' }, 500);
  }
});

// DELETE /batch/failed — retry all failed enrichments
app.delete('/failed', async (c) => {
  const user = c.get('user');
  const orgId = user.orgId;
  const pool = getPool(c.env);

  try {
    const result = await pool.query(
      `UPDATE fb_organic_posts SET enrichment_status = 'pending', updated_at = NOW()
       WHERE org_id = $1 AND enrichment_status = 'failed'`,
      [orgId]
    );
    return c.json({ success: true, data: { postsReset: result.rowCount || 0 } });
  } catch (error) {
    console.error('Batch retry error:', error);
    return c.json({ success: false, error: 'Failed to retry' }, 500);
  }
});

export default app;
