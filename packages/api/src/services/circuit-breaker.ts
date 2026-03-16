import { neon, NeonQueryFunction } from '@neondatabase/serverless';

export const FAILURE_THRESHOLD = 3;
export const REACTIVATION_DAYS = 7;

type CircuitBreakerSql = NeonQueryFunction<false, false>;
type CircuitBreakerStatus = 'active' | 'paused' | 'dead' | string;

export interface PageHealth {
  pageId: string;
  status: CircuitBreakerStatus;
  errorCount: number;
  lastScanAt: string | null;
  consecutiveFailures: number;
  shouldScrape: boolean;
}

export interface CircuitBreakerStats {
  active: number;
  paused: number;
  dead: number;
  totalErrors: number;
}

let metadataColumnReady: Promise<void> | null = null;

function toStringOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function toNumber(value: unknown): number {
  return Number(value ?? 0);
}

async function ensureCircuitBreakerMetadataColumn(sql: CircuitBreakerSql): Promise<void> {
  if (!metadataColumnReady) {
    metadataColumnReady = (async () => {
      await sql`
        ALTER TABLE monitored_fb_pages
        ADD COLUMN IF NOT EXISTS circuit_breaker_metadata JSONB NOT NULL DEFAULT '{}'::jsonb
      `;
    })().catch((error) => {
      metadataColumnReady = null;
      throw error;
    });
  }

  await metadataColumnReady;
}

function assertPageRow(
  row: Record<string, unknown> | undefined,
  pageId: string
): Record<string, unknown> {
  if (!row) {
    throw new Error(`Page ${pageId} not found`);
  }

  return row;
}

export function createCircuitBreakerSql(connectionString: string): CircuitBreakerSql {
  return neon(connectionString) as CircuitBreakerSql;
}

export async function recordPageScrapeResult(
  sql: CircuitBreakerSql,
  pageId: string,
  success: boolean,
  errorMessage?: string
): Promise<void> {
  await ensureCircuitBreakerMetadataColumn(sql);

  if (success) {
    const rows = await sql`
      UPDATE monitored_fb_pages
      SET error_count = 0,
          last_scan_at = NOW(),
          updated_at = NOW(),
          circuit_breaker_metadata = COALESCE(circuit_breaker_metadata, '{}'::jsonb)
            - 'pausedAt'
            - 'reactivateAt'
            - 'lastErrorMessage'
      WHERE id = ${pageId}
      RETURNING id
    `;

    assertPageRow(rows[0] as Record<string, unknown> | undefined, pageId);
    return;
  }

  const rows = await sql`
    UPDATE monitored_fb_pages
    SET error_count = error_count + 1,
        status = CASE
          WHEN status = 'dead' THEN status
          WHEN error_count + 1 >= ${FAILURE_THRESHOLD} THEN 'paused'
          ELSE status
        END,
        updated_at = NOW(),
        circuit_breaker_metadata = CASE
          WHEN status = 'dead' THEN COALESCE(circuit_breaker_metadata, '{}'::jsonb)
          WHEN error_count + 1 >= ${FAILURE_THRESHOLD} THEN
            COALESCE(circuit_breaker_metadata, '{}'::jsonb) || jsonb_strip_nulls(
              jsonb_build_object(
                'pausedAt', NOW(),
                'reactivateAt', NOW() + (${REACTIVATION_DAYS} * INTERVAL '1 day'),
                'lastErrorMessage', ${errorMessage ?? null}
              )
            )
          ELSE
            COALESCE(circuit_breaker_metadata, '{}'::jsonb) || jsonb_strip_nulls(
              jsonb_build_object('lastErrorMessage', ${errorMessage ?? null})
            )
        END
    WHERE id = ${pageId}
    RETURNING id
  `;

  assertPageRow(rows[0] as Record<string, unknown> | undefined, pageId);
}

export async function getPageHealth(
  sql: CircuitBreakerSql,
  pageId: string
): Promise<PageHealth> {
  await ensureCircuitBreakerMetadataColumn(sql);

  const rows = await sql`
    SELECT id, status, error_count, last_scan_at
    FROM monitored_fb_pages
    WHERE id = ${pageId}
    LIMIT 1
  `;

  const row = assertPageRow(rows[0] as Record<string, unknown> | undefined, pageId);
  const status = String(row['status'] ?? 'active');
  const errorCount = toNumber(row['error_count']);

  return {
    pageId: String(row['id']),
    status,
    errorCount,
    lastScanAt: toStringOrNull(row['last_scan_at']),
    consecutiveFailures: errorCount,
    shouldScrape: status !== 'paused' && status !== 'dead',
  };
}

export async function getScrapablePages(
  sql: CircuitBreakerSql,
  orgId: string
): Promise<string[]> {
  await ensureCircuitBreakerMetadataColumn(sql);

  const rows = await sql`
    SELECT id
    FROM monitored_fb_pages
    WHERE org_id = ${orgId}
      AND status = 'active'
    ORDER BY created_at DESC
  `;

  return rows.map((row) => String((row as Record<string, unknown>)['id']));
}

export async function autoReactivatePausedPages(
  sql: CircuitBreakerSql,
  orgId: string
): Promise<number> {
  await ensureCircuitBreakerMetadataColumn(sql);

  const rows = await sql`
    UPDATE monitored_fb_pages
    SET status = 'active',
        error_count = 0,
        updated_at = NOW(),
        circuit_breaker_metadata = COALESCE(circuit_breaker_metadata, '{}'::jsonb)
          - 'pausedAt'
          - 'reactivateAt'
          - 'lastErrorMessage'
    WHERE org_id = ${orgId}
      AND status = 'paused'
      AND error_count >= ${FAILURE_THRESHOLD}
      AND COALESCE(
        NULLIF(circuit_breaker_metadata->>'reactivateAt', '')::timestamptz,
        updated_at + (${REACTIVATION_DAYS} * INTERVAL '1 day')
      ) <= NOW()
    RETURNING id
  `;

  return rows.length;
}

export async function getCircuitBreakerStats(
  sql: CircuitBreakerSql,
  orgId: string
): Promise<CircuitBreakerStats> {
  await ensureCircuitBreakerMetadataColumn(sql);

  const rows = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE status = 'paused')::int AS paused,
      COUNT(*) FILTER (WHERE status = 'dead')::int AS dead,
      COALESCE(SUM(error_count), 0)::int AS total_errors
    FROM monitored_fb_pages
    WHERE org_id = ${orgId}
  `;

  const row = (rows[0] as Record<string, unknown> | undefined) ?? {};

  return {
    active: toNumber(row['active']),
    paused: toNumber(row['paused']),
    dead: toNumber(row['dead']),
    totalErrors: toNumber(row['total_errors']),
  };
}
