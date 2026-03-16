import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';
import { timing } from 'hono/timing';
import type { NeonQueryFunction } from '@neondatabase/serverless';
import type { ExecutionContext, ScheduledEvent } from '@cloudflare/workers-types';

import type { Env } from './types.js';
import { authMiddleware } from './middleware/auth.js';
import { rateLimitMiddleware } from './middleware/rateLimit.js';
import { sentryMiddleware } from './middleware/sentry.js';
import { performanceMiddleware } from './middleware/performance.js';

import healthRoutes from './routes/health.js';
import brandsRoutes from './routes/brands.js';
import ciseRoutes from './routes/cise.js';
import strategyRoutes from './routes/strategy.js';
import shadowRoutes from './routes/shadow.js';
import assetsRoutes from './routes/assets.js';
import demographicsRoutes from './routes/demographics.js';
import personasRoutes from './routes/personas.js';
import predictionsRoutes from './routes/predictions.js';
import adReceptionRoutes from './routes/ad-reception.js';
import pageDiscoveryRouter from './routes/page-discovery.js';
import organicViralRoutes from './routes/organic-viral.js';
import scanQueueRoutes from './routes/scan-queue.js';
import mediaRoutes from './routes/media.js';
import batchScanRoutes from './routes/batch-scan.js';
import mediaUploadRoutes from './routes/media-upload.js';
import crawlStatusRoutes from './routes/crawl-status.js';
import webhookRoutes from './routes/webhooks.js';
import apifyStatsRoutes from './routes/apify-stats.js';

const app = new Hono<{ Bindings: Env }>();

// Global middleware
app.use('*', sentryMiddleware);
app.use('*', performanceMiddleware);
app.use('*', logger());
app.use('*', timing());
app.use('*', secureHeaders({
  crossOriginResourcePolicy: 'cross-origin',
}));

// CORS configuration
app.use('*', cors({
  origin: [
    'http://localhost:3000',
    'https://synthetica.bharath-digital.com',
    'https://synthetica.bharathdigital.com',
    'https://synthetica.pages.dev',
    'https://synthetica-dashboard.pages.dev',
  ],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'apikey'],
  exposeHeaders: ['X-Request-Id', 'X-RateLimit-Remaining'],
  maxAge: 86400,
  credentials: true,
}));

// Health check (no auth required)
app.route('/api/v1/health', healthRoutes);

// Apify webhooks (authenticated via secret path param, not JWT)
app.route('/api/v1/webhooks', webhookRoutes);

// Public media route (no auth — videos load via <video src="..."> in dashboard)
app.route('/api/v1/organic-viral', mediaRoutes);

// Rate limiting for all API routes
app.use('/api/v1/*', rateLimitMiddleware);

// Auth middleware for protected routes
app.use('/api/v1/brands/*', authMiddleware);
app.use('/api/v1/cise/*', authMiddleware);
app.use('/api/v1/strategy/*', authMiddleware);
app.use('/api/v1/shadow/*', authMiddleware);
app.use('/api/v1/assets/*', authMiddleware);
app.use('/api/v1/demographics/*', authMiddleware);
app.use('/api/v1/personas/*', authMiddleware);
app.use('/api/v1/predictions/*', authMiddleware);
app.use('/api/v1/ad-reception/*', authMiddleware);
// Auth for organic-viral — skip media routes (public, videos load via <video src>)
app.use('/api/v1/organic-viral/*', async (c, next) => {
  if (c.req.path.includes('/media/')) {
    return next();
  }
  return (authMiddleware as any)(c, next);
});
app.use('/api/v1/batch/*', authMiddleware);
app.use('/api/v1/media-upload/*', authMiddleware);
app.use('/api/v1/crawl/*', authMiddleware);
app.use('/api/v1/apify-stats/*', authMiddleware);

// Mount routes
app.route('/api/v1/brands', brandsRoutes);
app.route('/api/v1/cise', ciseRoutes);
app.route('/api/v1/strategy', strategyRoutes);
app.route('/api/v1/shadow', shadowRoutes);
app.route('/api/v1/assets', assetsRoutes);
app.route('/api/v1/demographics', demographicsRoutes);
app.route('/api/v1/personas', personasRoutes);
app.route('/api/v1/predictions', predictionsRoutes);
app.route('/api/v1/ad-reception', adReceptionRoutes);
app.route('/api/organic-viral/discovery', pageDiscoveryRouter);
app.route('/api/v1/organic-viral', organicViralRoutes);
app.route('/api/v1/organic-viral', scanQueueRoutes);
app.route('/api/v1/organic-viral', mediaRoutes);
app.route('/api/v1/batch', batchScanRoutes);
app.route('/api/v1/media-upload', mediaUploadRoutes);
app.route('/api/v1/crawl', crawlStatusRoutes);
app.route('/api/v1/apify-stats', apifyStatsRoutes);

// 404 handler
app.notFound((c) => {
  return c.json({
    success: false,
    error: 'Not found',
  }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json({
    success: false,
    error: err.message || 'Internal server error',
  }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledEvent, env: Record<string, string>, ctx: ExecutionContext): Promise<void> {
    void ctx;
    await handleScheduledScan(event, env);
  },
};

async function handleScheduledScan(event: ScheduledEvent, env: Record<string, string>): Promise<void> {
  const neonUrl = env.NEON_DATABASE_URL || env.NEON_URL || '';
  if (!neonUrl) {
    console.error('[scheduled] Missing Neon connection URL');
    return;
  }

  const apifyToken = env.APIFY_TOKEN || '';
  const cron = event.cron;

  console.log('[scheduled] Cron triggered', { cron, scheduledTime: event.scheduledTime });

  try {
    if (cron === '*/5 * * * *') {
      const { processStaginQueue } = await import('./services/scan-processor.js');
      if (apifyToken) {
        const result = await processStaginQueue(neonUrl, apifyToken, 10);
        console.log('[scheduled] Staging queue processed', result);
      }
    } else if (cron === '0 6 * * *') {
      const { handleScheduledApifyScan } = await import('./services/apify-cron.js');
      await handleScheduledApifyScan(neonUrl, { ...env, SCAN_TYPE: 'metadata' });
    } else if (cron === '0 8 */3 * *') {
      const { handleScheduledApifyScan } = await import('./services/apify-cron.js');
      await handleScheduledApifyScan(neonUrl, { ...env, SCAN_TYPE: 'posts' });
    } else if (cron === '0 3 * * 0') {
      const dataRetentionModulePath = './services/data-retention.js' as string;
      const { runDataRetention } = await import(dataRetentionModulePath);
      await runDataRetention(neonUrl, env);
    } else if (cron === '0 4 * * *') {
      const { autoReactivatePausedPages } = await import('./services/circuit-breaker.js');
      const { neon: neonFn } = await import('@neondatabase/serverless');
      const sql = neonFn(neonUrl) as NeonQueryFunction<false, false>;
      const orgs = await sql`
        SELECT DISTINCT org_id FROM monitored_fb_pages WHERE status = 'paused'
      ` as Array<{ org_id: string }>;
      for (const org of orgs) {
        const count = await autoReactivatePausedPages(sql as any, org.org_id);
        if (count > 0) {
          console.log('[scheduled] Reactivated', count, 'pages for org', org.org_id);
        }
      }
    } else {
      console.log('[scheduled] Unknown cron pattern, running legacy scan:', cron);
      await handleLegacyScan(event, env);
    }
  } catch (error) {
    console.error('[scheduled] Cron handler failed', { cron, error });
  }
}

async function handleLegacyScan(event: ScheduledEvent, env: Record<string, string>): Promise<void> {
  console.log('[organic-viral] Scheduled scan triggered', {
    cron: event.cron,
    scheduledTime: event.scheduledTime,
  });

  const neonUrl = env.NEON_DATABASE_URL || env.NEON_URL || '';
  if (!neonUrl) {
    console.error('[organic-viral] Scheduled scan skipped: missing Neon connection URL');
    return;
  }

  try {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(neonUrl) as NeonQueryFunction<false, false>;

    const orgs = await sql`
      SELECT DISTINCT org_id FROM monitored_fb_pages WHERE status = ${'active'}
    ` as Array<{ org_id: string }>;

    console.log('[organic-viral] Found orgs with monitored pages:', orgs.length);

    const { handleWeeklyScan } = await import('./services/organic-viral/scan-job.js');
    let successCount = 0;
    let failCount = 0;
    const errors: string[] = [];

    for (const org of orgs) {
      try {
        console.log('[organic-viral] Starting weekly scan for org:', org.org_id);
        await handleWeeklyScan(neonUrl, org.org_id, {
          scraperEndpointUrl: env.SCRAPER_ENDPOINT_URL,
        });
        successCount += 1;
        console.log('[organic-viral] Completed weekly scan for org:', org.org_id);
      } catch (error) {
        failCount += 1;
        const msg = error instanceof Error ? error.message : String(error);
        errors.push(`org ${org.org_id}: ${msg}`);
        console.error('[organic-viral] Weekly scan failed for org:', org.org_id, error);
      }
    }

    try {
      const { runFullCleanup } = await import('./services/organic-viral/cleanup.js');
      await runFullCleanup(neonUrl);
      console.log('[organic-viral] Post-scan cleanup complete');
    } catch (cleanupError) {
      console.error('[organic-viral] Post-scan cleanup failed:', cleanupError);
    }

    try {
      console.log('[organic-viral] Skipping D1 rate limit cleanup in cron (needs D1 binding)');
    } catch (e) {
      console.error('[organic-viral] Rate limit cleanup failed:', e);
    }

    if (successCount === 0 && failCount > 0) {
      throw new Error(`All ${failCount} org scans failed: ${errors.slice(0, 3).join('; ')}`);
    }

    console.log('[organic-viral] All scheduled scans completed', {
      orgs: orgs.length,
      successCount,
      failCount,
    });
  } catch (error) {
    console.error('[organic-viral] Scheduled scan handler failed:', error);
    throw error;
  }
}
