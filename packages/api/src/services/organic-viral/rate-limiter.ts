import type { D1Database } from '@cloudflare/workers-types';

const MAX_ON_DEMAND_SCANS_PER_DAY = 5;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: string;
}

function getTodayUtcDateKey(): string {
  return new Date().toISOString().split('T')[0] ?? '';
}

function getNextMidnightUtcIso(): string {
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  tomorrow.setUTCHours(0, 0, 0, 0);
  return tomorrow.toISOString();
}

/**
 * Check if an org can trigger an on-demand scan.
 * Uses D1 to track scan counts per org per day.
 */
export async function checkScanRateLimit(
  db: D1Database,
  orgId: string
): Promise<RateLimitResult> {
  const today = getTodayUtcDateKey();

  const row = await db
    .prepare(
      'SELECT scan_count FROM organic_viral_rate_limits WHERE org_id = ? AND date_key = ?'
    )
    .bind(orgId, today)
    .first<{ scan_count: number }>();

  const currentCount = row?.scan_count ?? 0;
  const remaining = Math.max(0, MAX_ON_DEMAND_SCANS_PER_DAY - currentCount);

  return {
    allowed: currentCount < MAX_ON_DEMAND_SCANS_PER_DAY,
    remaining,
    limit: MAX_ON_DEMAND_SCANS_PER_DAY,
    resetAt: getNextMidnightUtcIso(),
  };
}

/**
 * Increment the scan count for an org.
 * Call this AFTER successfully queuing a scan.
 */
export async function incrementScanCount(
  db: D1Database,
  orgId: string
): Promise<void> {
  const today = getTodayUtcDateKey();

  await db
    .prepare(`
      INSERT INTO organic_viral_rate_limits (org_id, date_key, scan_count, updated_at)
      VALUES (?, ?, 1, CURRENT_TIMESTAMP)
      ON CONFLICT (org_id, date_key)
      DO UPDATE SET scan_count = scan_count + 1, updated_at = CURRENT_TIMESTAMP
    `)
    .bind(orgId, today)
    .run();
}

/**
 * Clean up old rate limit records (keep last 7 days).
 */
export async function cleanupRateLimits(db: D1Database): Promise<void> {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 7);
  const cutoffDate = cutoff.toISOString().split('T')[0] ?? '';

  await db
    .prepare('DELETE FROM organic_viral_rate_limits WHERE date_key < ?')
    .bind(cutoffDate)
    .run();
}
