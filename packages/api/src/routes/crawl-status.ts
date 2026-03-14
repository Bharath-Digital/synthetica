/**
 * Crawl Status Routes — monitor and control reel chain crawl jobs
 */
import { Hono } from 'hono';
import { generateId } from '@synthetica/shared';
// @ts-ignore
import pg from 'pg';
import type { HonoEnv } from '../types';
import { crawlManager } from '../services/organic-viral/crawl-manager';

const app = new Hono<HonoEnv>();

// Reuse pool per connection string to avoid creating pool per-request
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

// GET /crawl/jobs — list crawl jobs
app.get('/jobs', async (c) => {
  const user = c.get('user');
  const d1 = c.env.SYNTHETICA_DB;
  const activeOnly = c.req.query('active') === 'true';

  try {
    const jobs = activeOnly
      ? await crawlManager.getActiveJobs(d1, user.orgId)
      : await crawlManager.getAllJobs(d1, user.orgId);

    return c.json({ success: true, data: { jobs, count: jobs.length } });
  } catch (error) {
    console.error('Error fetching crawl jobs:', error);
    return c.json({ success: false, error: 'Failed to fetch crawl jobs' }, 500);
  }
});

// GET /crawl/jobs/:id — get single job with progress
app.get('/jobs/:id', async (c) => {
  const user = c.get('user');
  const d1 = c.env.SYNTHETICA_DB;
  const jobId = c.req.param('id');

  try {
    const job = await crawlManager.getJob(d1, jobId);
    if (!job || job.orgId !== user.orgId) {
      return c.json({ success: false, error: 'Job not found' }, 404);
    }

    const progress = await crawlManager.getProgress(d1, jobId);
    return c.json({ success: true, data: { job, progress } });
  } catch (error) {
    console.error('Error fetching crawl job:', error);
    return c.json({ success: false, error: 'Failed to fetch job' }, 500);
  }
});

// POST /crawl/jobs — create a new crawl job for a page
app.post('/jobs', async (c) => {
  const user = c.get('user');
  const d1 = c.env.SYNTHETICA_DB;
  const pool = getPool(c.env);

  try {
    const body = await c.req.json<{
      pageId: string;
      reelsTarget?: number;
      proxyEndpoint?: string;
    }>();

    if (!body.pageId) {
      return c.json({ success: false, error: 'pageId required' }, 400);
    }

    // Verify page exists
    const pageResult = await pool.query(
      'SELECT id, page_url, page_name FROM monitored_fb_pages WHERE id = $1 AND org_id = $2',
      [body.pageId, user.orgId]
    );

    if (!pageResult.rows.length) {
      return c.json({ success: false, error: 'Page not found' }, 404);
    }

    const page = pageResult.rows[0];

    // Check for existing active job
    const activeJobs = await crawlManager.getActiveJobs(d1, user.orgId);
    const existingJob = activeJobs.find(j => j.pageId === body.pageId);
    if (existingJob) {
      return c.json({
        success: false,
        error: `Active crawl job already exists for this page (${existingJob.id})`,
      }, 409);
    }

    const jobId = await crawlManager.createJob(d1, {
      orgId: user.orgId,
      pageId: body.pageId,
      pageName: page.page_name,
      pageUrl: page.page_url,
      reelsTarget: body.reelsTarget || 200,
      proxyEndpoint: body.proxyEndpoint,
    });

    return c.json({ success: true, data: { jobId } }, 201);
  } catch (error) {
    console.error('Error creating crawl job:', error);
    return c.json({ success: false, error: 'Failed to create crawl job' }, 500);
  }
});

// POST /crawl/jobs/batch — create crawl jobs for ALL active pages
app.post('/jobs/batch', async (c) => {
  const user = c.get('user');
  const d1 = c.env.SYNTHETICA_DB;
  const pool = getPool(c.env);

  try {
    const body = await c.req.json<{
      reelsTarget?: number;
      proxyEndpoint?: string;
    }>().catch(() => ({}));

    const pages = await pool.query(
      'SELECT id, page_url, page_name FROM monitored_fb_pages WHERE org_id = $1 AND status = $2',
      [user.orgId, 'active']
    );

    const activeJobs = await crawlManager.getActiveJobs(d1, user.orgId);
    const activePageIds = new Set(activeJobs.map(j => j.pageId));

    const jobIds: string[] = [];
    const skipped: string[] = [];

    for (const page of pages.rows) {
      if (activePageIds.has(page.id)) {
        skipped.push(page.page_name);
        continue;
      }

      const jobId = await crawlManager.createJob(d1, {
        orgId: user.orgId,
        pageId: page.id,
        pageName: page.page_name,
        pageUrl: page.page_url,
        reelsTarget: (body as Record<string, unknown>).reelsTarget as number || 200,
        proxyEndpoint: (body as Record<string, unknown>).proxyEndpoint as string,
      });
      jobIds.push(jobId);
    }

    return c.json({
      success: true,
      data: { created: jobIds.length, jobIds, skipped, skippedCount: skipped.length },
    });
  } catch (error) {
    console.error('Error creating batch crawl jobs:', error);
    return c.json({ success: false, error: 'Failed to create batch jobs' }, 500);
  }
});

// PATCH /crawl/jobs/:id — update crawl progress (called by crawler agent)
app.patch('/jobs/:id', async (c) => {
  const user = c.get('user');
  const d1 = c.env.SYNTHETICA_DB;
  const jobId = c.req.param('id');

  try {
    const job = await crawlManager.getJob(d1, jobId);
    if (!job || job.orgId !== user.orgId) {
      return c.json({ success: false, error: 'Job not found' }, 404);
    }

    const body = await c.req.json<{
      reelsFound?: number;
      instancesUsed?: number;
      phase?: string;
      lastReelUrl?: string;
      consecutiveEmpty?: number;
      status?: 'completed' | 'failed';
      error?: string;
    }>();

    if (body.status === 'completed') {
      await crawlManager.completeJob(d1, jobId, body.reelsFound || job.reelsFound);
    } else if (body.status === 'failed') {
      await crawlManager.failJob(d1, jobId, body.error || 'Unknown error');
    } else {
      await crawlManager.updateProgress(d1, jobId, {
        reelsFound: body.reelsFound,
        instancesUsed: body.instancesUsed,
        phase: body.phase,
        lastReelUrl: body.lastReelUrl,
        consecutiveEmpty: body.consecutiveEmpty,
      });
    }

    return c.json({ success: true });
  } catch (error) {
    console.error('Error updating crawl job:', error);
    return c.json({ success: false, error: 'Failed to update job' }, 500);
  }
});

// DELETE /crawl/jobs/:id — cancel a crawl job
app.delete('/jobs/:id', async (c) => {
  const user = c.get('user');
  const d1 = c.env.SYNTHETICA_DB;
  const jobId = c.req.param('id');

  try {
    const job = await crawlManager.getJob(d1, jobId);
    if (!job || job.orgId !== user.orgId) {
      return c.json({ success: false, error: 'Job not found' }, 404);
    }

    await crawlManager.cancelJob(d1, jobId);
    return c.json({ success: true });
  } catch (error) {
    console.error('Error cancelling crawl job:', error);
    return c.json({ success: false, error: 'Failed to cancel job' }, 500);
  }
});

// GET /crawl/summary — overall crawl stats
app.get('/summary', async (c) => {
  const user = c.get('user');
  const d1 = c.env.SYNTHETICA_DB;
  const pool = getPool(c.env);

  try {
    const [allJobs, postCount] = await Promise.all([
      crawlManager.getAllJobs(d1, user.orgId, 100),
      pool.query('SELECT COUNT(*)::int as count FROM fb_organic_posts WHERE org_id = $1', [user.orgId]),
    ]);

    const running = allJobs.filter((j: { status: string }) => j.status === 'running').length;
    const queued = allJobs.filter((j: { status: string }) => j.status === 'queued').length;
    const completed = allJobs.filter((j: { status: string }) => j.status === 'completed').length;
    const totalReels = allJobs.reduce((sum: number, j: { reelsFound: number }) => sum + j.reelsFound, 0);

    return c.json({
      success: true,
      data: {
        running, queued, completed,
        totalCrawlJobs: allJobs.length,
        totalReelsFromCrawls: totalReels,
        totalPostsInDb: postCount.rows[0]?.count || 0,
      },
    });
  } catch (error) {
    console.error('Error getting crawl summary:', error);
    return c.json({ success: false, error: 'Failed to get summary' }, 500);
  }
});

export default app;
