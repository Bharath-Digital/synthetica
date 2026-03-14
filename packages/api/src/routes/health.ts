import { Hono } from 'hono';
import type { Env } from '../types.js';

const app = new Hono<{ Bindings: Env }>();

app.get('/', async (c) => {
  const checks: Record<string, 'ok' | 'error'> = {};

  // Check D1
  try {
    await c.env.SYNTHETICA_DB.prepare('SELECT 1').first();
    checks['d1'] = 'ok';
  } catch {
    checks['d1'] = 'error';
  }

  // Check R2 (just verify binding exists)
  checks['r2'] = c.env.SYNTHETICA_ASSETS ? 'ok' : 'error';

  // Check Neon/Postgres connection (via Hyperdrive or direct URL)
  try {
    const hasDb = !!(c.env.HYPERDRIVE?.connectionString || c.env.NEON_DATABASE_URL || c.env.NEON_URL);
    checks['neon'] = hasDb ? 'ok' : 'error';
  } catch {
    checks['neon'] = 'error';
  }

  const allHealthy = Object.values(checks).every(v => v === 'ok');

  return c.json({
    success: true,
    data: {
      status: allHealthy ? 'ok' : 'degraded',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      checks,
    },
  }, allHealthy ? 200 : 503);
});

export default app;
