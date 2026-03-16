import { neon } from '@neondatabase/serverless';
import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import {
  checkBudget,
  ensureBudgetTrackerTable,
  getRunHistory,
} from '../services/budget-tracker.js';
import { getCircuitBreakerStats } from '../services/circuit-breaker.js';
import { getScrapeSummary } from '../services/priority-tiers.js';
import { getRetentionStats } from '../services/data-retention.js';
import {
  getDeadLetterEntry,
  getDeadLetterStats,
  retryDeadLetterEntry,
} from '../services/dead-letter-queue.js';

const app = new Hono<HonoEnv>();

app.get('/cost/summary', async (c) => {
  const orgId = c.get('user').orgId;

  try {
    const sql = neon(c.env.NEON_URL);
    await ensureBudgetTrackerTable(sql);

    const [budget, recentRuns] = await Promise.all([
      checkBudget(sql, orgId),
      getRunHistory(sql, orgId, 10),
    ]);

    return c.json({
      success: true,
      data: {
        dailySpend: budget.dailySpend,
        monthlySpend: budget.monthlySpend,
        dailyLimit: budget.dailyLimit,
        monthlyLimit: budget.monthlyLimit,
        recentRuns,
      },
    });
  } catch (error) {
    console.error('Error fetching Apify cost summary:', error);
    return c.json({ success: false, error: 'Failed to fetch cost summary' }, 500);
  }
});

app.get('/health', async (c) => {
  const orgId = c.get('user').orgId;

  try {
    const sql = neon(c.env.NEON_URL);
    const stats = await getCircuitBreakerStats(sql, orgId);

    return c.json({
      success: true,
      data: {
        active: stats.active,
        paused: stats.paused,
        dead: stats.dead,
        totalErrors: stats.totalErrors,
      },
    });
  } catch (error) {
    console.error('Error fetching Apify health summary:', error);
    return c.json({ success: false, error: 'Failed to fetch health summary' }, 500);
  }
});

app.get('/scrape-summary', async (c) => {
  const orgId = c.get('user').orgId;

  try {
    const sql = neon(c.env.NEON_URL);
    const summary = await getScrapeSummary(sql, orgId);

    return c.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    console.error('Error fetching Apify scrape summary:', error);
    return c.json({ success: false, error: 'Failed to fetch scrape summary' }, 500);
  }
});

app.get('/retention', async (c) => {
  try {
    const sql = neon(c.env.NEON_URL);
    const stats = await getRetentionStats(sql);

    return c.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Error fetching Apify retention stats:', error);
    return c.json({ success: false, error: 'Failed to fetch retention stats' }, 500);
  }
});

app.get('/dlq', async (c) => {
  const orgId = c.get('user').orgId;

  try {
    neon(c.env.NEON_URL);
    const stats = await getDeadLetterStats(c.env.SYNTHETICA_ASSETS, orgId);

    return c.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Error fetching Apify DLQ stats:', error);
    return c.json({ success: false, error: 'Failed to fetch dead letter queue summary' }, 500);
  }
});

app.post('/dlq/:key/retry', async (c) => {
  const orgId = c.get('user').orgId;
  const key = decodeURIComponent(c.req.param('key'));

  try {
    neon(c.env.NEON_URL);

    const entry = await getDeadLetterEntry(c.env.SYNTHETICA_ASSETS, key);
    if (!entry || entry.orgId !== orgId) {
      return c.json({ success: false, error: 'DLQ entry not found' }, 404);
    }

    const retriedEntry = await retryDeadLetterEntry(c.env.SYNTHETICA_ASSETS, key);
    if (!retriedEntry) {
      return c.json({ success: false, error: 'DLQ entry cannot be retried' }, 400);
    }

    return c.json({
      success: true,
      data: retriedEntry,
    });
  } catch (error) {
    console.error('Error retrying Apify DLQ entry:', error);
    return c.json({ success: false, error: 'Failed to retry dead letter queue entry' }, 500);
  }
});

export default app;
