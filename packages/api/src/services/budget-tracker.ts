import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { generateId } from '@synthetica/shared';

export const DEFAULT_DAILY_LIMIT_USD = 50;
export const DEFAULT_MONTHLY_LIMIT_USD = 500;

export const APIFY_COST_TRACKER_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS apify_cost_tracker (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  cost_usd NUMERIC(10,4) NOT NULL DEFAULT 0,
  items_scraped INTEGER NOT NULL DEFAULT 0,
  pages_in_run INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'running',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

type Sql = NeonQueryFunction<false, false>;

interface SpendRow {
  total_spend: string | number | null;
}

interface RunHistoryRow {
  id: string;
  org_id: string;
  run_id: string;
  actor_id: string;
  cost_usd: string | number;
  items_scraped: number | string;
  pages_in_run: number | string;
  status: string;
  started_at: string;
  completed_at: string | null;
  created_at: string;
}

export interface BudgetCheckResult {
  allowed: boolean;
  dailySpend: number;
  monthlySpend: number;
  dailyLimit: number;
  monthlyLimit: number;
}

export interface BudgetTrackerRun {
  id: string;
  orgId: string;
  runId: string;
  actorId: string;
  costUsd: number;
  itemsScraped: number;
  pagesInRun: number;
  status: string;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
}

export function createBudgetTrackerSql(connectionString: string): Sql {
  return neon(connectionString) as Sql;
}

export async function ensureBudgetTrackerTable(sql: Sql): Promise<void> {
  await sql(APIFY_COST_TRACKER_TABLE_SQL);
}

export async function recordRunStart(
  sql: Sql,
  orgId: string,
  runId: string,
  actorId: string,
  pageCount: number
): Promise<string> {
  const id = generateId();

  await sql`
    INSERT INTO apify_cost_tracker (id, org_id, run_id, actor_id, pages_in_run)
    VALUES (${id}, ${orgId}, ${runId}, ${actorId}, ${pageCount})
  `;

  return id;
}

export async function recordRunComplete(
  sql: Sql,
  runId: string,
  costUsd: number,
  itemsScraped: number,
  status: string
): Promise<void> {
  await sql`
    UPDATE apify_cost_tracker
    SET
      cost_usd = ${costUsd},
      items_scraped = ${itemsScraped},
      status = ${status},
      completed_at = NOW()
    WHERE run_id = ${runId}
  `;
}

export async function getDailySpend(sql: Sql, orgId: string): Promise<number> {
  const rows = await sql`
    SELECT COALESCE(SUM(cost_usd), 0) AS total_spend
    FROM apify_cost_tracker
    WHERE org_id = ${orgId}
      AND completed_at IS NOT NULL
      AND completed_at >= DATE_TRUNC('day', NOW())
      AND completed_at < DATE_TRUNC('day', NOW()) + INTERVAL '1 day'
  ` as SpendRow[];

  return toNumber(rows[0]?.total_spend);
}

export async function getMonthlySpend(sql: Sql, orgId: string): Promise<number> {
  const rows = await sql`
    SELECT COALESCE(SUM(cost_usd), 0) AS total_spend
    FROM apify_cost_tracker
    WHERE org_id = ${orgId}
      AND completed_at IS NOT NULL
      AND completed_at >= DATE_TRUNC('month', NOW())
      AND completed_at < DATE_TRUNC('month', NOW()) + INTERVAL '1 month'
  ` as SpendRow[];

  return toNumber(rows[0]?.total_spend);
}

export async function checkBudget(
  sql: Sql,
  orgId: string,
  dailyLimitUsd = DEFAULT_DAILY_LIMIT_USD,
  monthlyLimitUsd = DEFAULT_MONTHLY_LIMIT_USD
): Promise<BudgetCheckResult> {
  const [dailySpend, monthlySpend] = await Promise.all([
    getDailySpend(sql, orgId),
    getMonthlySpend(sql, orgId),
  ]);

  return {
    allowed: dailySpend <= dailyLimitUsd && monthlySpend <= monthlyLimitUsd,
    dailySpend,
    monthlySpend,
    dailyLimit: dailyLimitUsd,
    monthlyLimit: monthlyLimitUsd,
  };
}

export async function getRunHistory(
  sql: Sql,
  orgId: string,
  limit = 20
): Promise<BudgetTrackerRun[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  const rows = await sql`
    SELECT
      id,
      org_id,
      run_id,
      actor_id,
      cost_usd,
      items_scraped,
      pages_in_run,
      status,
      started_at,
      completed_at,
      created_at
    FROM apify_cost_tracker
    WHERE org_id = ${orgId}
    ORDER BY started_at DESC, created_at DESC
    LIMIT ${safeLimit}
  ` as RunHistoryRow[];

  return rows.map(mapRunHistoryRow);
}

function mapRunHistoryRow(row: RunHistoryRow): BudgetTrackerRun {
  return {
    id: row.id,
    orgId: row.org_id,
    runId: row.run_id,
    actorId: row.actor_id,
    costUsd: toNumber(row.cost_usd),
    itemsScraped: Number(row.items_scraped),
    pagesInRun: Number(row.pages_in_run),
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

function toNumber(value: string | number | null | undefined): number {
  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}
