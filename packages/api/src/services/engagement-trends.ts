import { neon, NeonQueryFunction } from '@neondatabase/serverless';

export const FB_PAGE_SNAPSHOTS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS fb_page_snapshots (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  follower_count INTEGER,
  likes_count INTEGER,
  page_category TEXT,
  snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(page_id, snapshot_date)
);
`;

export type EngagementTrendsSql = NeonQueryFunction<false, false>;
export type GrowthDirection = 'up' | 'down' | 'flat';

interface SnapshotSeriesRow {
  snapshot_date: string | Date;
  follower_count: number | string | null;
  likes_count: number | string | null;
}

interface LeaderboardRow {
  page_id: string;
  page_name: string | null;
  growth_rate: number | string | null;
  followers_gained: number | string | null;
  current_followers: number | string | null;
}

export interface PageTrendDataPoint {
  date: string;
  followers: number | null;
  likes: number | null;
}

export interface PageTrend {
  pageId: string;
  dataPoints: PageTrendDataPoint[];
  growthRate: number;
  growthDirection: GrowthDirection;
  avgDailyGrowth: number;
}

export interface GrowingPage {
  pageId: string;
  pageName: string;
  growthRate: number;
  followersGained: number;
  currentFollowers: number;
}

export interface DecliningPage {
  pageId: string;
  pageName: string;
  growthRate: number;
  followersGained: number;
  currentFollowers: number;
}

const DEFAULT_TREND_DAYS = 30;
const DEFAULT_LEADERBOARD_LIMIT = 10;
const LEADERBOARD_WINDOW_DAYS = 7;

export function createEngagementTrendsSql(connectionString: string): EngagementTrendsSql {
  if (!connectionString.trim()) {
    throw new Error('Neon connection URL is required.');
  }

  return neon(connectionString) as EngagementTrendsSql;
}

export async function ensurePageSnapshotsTable(sql: EngagementTrendsSql): Promise<void> {
  await sql(FB_PAGE_SNAPSHOTS_TABLE_SQL);
}

export async function recordPageSnapshot(
  sql: EngagementTrendsSql,
  orgId: string,
  pageId: string,
  followerCount: number,
  likesCount?: number,
  category?: string,
): Promise<void> {
  await ensurePageSnapshotsTable(sql);

  await sql`
    INSERT INTO fb_page_snapshots (
      id,
      org_id,
      page_id,
      follower_count,
      likes_count,
      page_category
    )
    VALUES (
      ${crypto.randomUUID()},
      ${orgId},
      ${pageId},
      ${normalizeOptionalInteger(followerCount)},
      ${normalizeOptionalInteger(likesCount)},
      ${normalizeOptionalString(category)}
    )
    ON CONFLICT (page_id, snapshot_date) DO UPDATE
    SET
      org_id = EXCLUDED.org_id,
      follower_count = EXCLUDED.follower_count,
      likes_count = EXCLUDED.likes_count,
      page_category = EXCLUDED.page_category
  `;
}

export async function getPageTrend(
  sql: EngagementTrendsSql,
  pageId: string,
  days = DEFAULT_TREND_DAYS,
): Promise<PageTrend> {
  await ensurePageSnapshotsTable(sql);

  const safeDays = normalizePositiveInteger(days, DEFAULT_TREND_DAYS);
  const rows = (await sql(
    `
      WITH date_series AS (
        SELECT generate_series(
          CURRENT_DATE - (($2::int - 1) * INTERVAL '1 day'),
          CURRENT_DATE,
          INTERVAL '1 day'
        )::date AS snapshot_date
      )
      SELECT
        ds.snapshot_date,
        s.follower_count,
        s.likes_count
      FROM date_series ds
      LEFT JOIN fb_page_snapshots s
        ON s.page_id = $1
       AND s.snapshot_date = ds.snapshot_date
      ORDER BY ds.snapshot_date ASC
    `,
    [pageId, safeDays],
  )) as SnapshotSeriesRow[];

  const dataPoints = rows.map((row) => ({
    date: toDateString(row.snapshot_date),
    followers: toNullableInteger(row.follower_count),
    likes: toNullableInteger(row.likes_count),
  }));

  const nonNullFollowerPoints = dataPoints.filter(
    (point): point is PageTrendDataPoint & { followers: number } => point.followers !== null,
  );

  const firstPoint = nonNullFollowerPoints[0];
  const lastPoint = nonNullFollowerPoints[nonNullFollowerPoints.length - 1];

  const growthRate = firstPoint && lastPoint
    ? roundToTwoDecimals(calculateGrowthRate(firstPoint.followers, lastPoint.followers))
    : 0;
  const growthDirection = firstPoint && lastPoint
    ? getGrowthDirection(lastPoint.followers - firstPoint.followers)
    : 'flat';
  const avgDailyGrowth = firstPoint && lastPoint
    ? roundToTwoDecimals(calculateAverageDailyGrowth(firstPoint, lastPoint))
    : 0;

  return {
    pageId,
    dataPoints,
    growthRate,
    growthDirection,
    avgDailyGrowth,
  };
}

export async function getTopGrowingPages(
  sql: EngagementTrendsSql,
  orgId: string,
  limit = DEFAULT_LEADERBOARD_LIMIT,
): Promise<GrowingPage[]> {
  await ensurePageSnapshotsTable(sql);

  const safeLimit = normalizePositiveInteger(limit, DEFAULT_LEADERBOARD_LIMIT);
  const rows = (await sql(
    buildLeaderboardQuery('up'),
    [orgId, LEADERBOARD_WINDOW_DAYS, safeLimit],
  )) as LeaderboardRow[];

  return rows.map(mapLeaderboardRow);
}

export async function getTopDecliningPages(
  sql: EngagementTrendsSql,
  orgId: string,
  limit = DEFAULT_LEADERBOARD_LIMIT,
): Promise<DecliningPage[]> {
  await ensurePageSnapshotsTable(sql);

  const safeLimit = normalizePositiveInteger(limit, DEFAULT_LEADERBOARD_LIMIT);
  const rows = (await sql(
    buildLeaderboardQuery('down'),
    [orgId, LEADERBOARD_WINDOW_DAYS, safeLimit],
  )) as LeaderboardRow[];

  return rows.map(mapLeaderboardRow);
}

function buildLeaderboardQuery(direction: Exclude<GrowthDirection, 'flat'>): string {
  const comparisonOperator = direction === 'up' ? '>' : '<';
  const sortDirection = direction === 'up' ? 'DESC' : 'ASC';
  const secondarySort = direction === 'up' ? 'DESC' : 'ASC';

  return `
    WITH ranked_snapshots AS (
      SELECT
        s.page_id,
        s.snapshot_date,
        s.follower_count,
        ROW_NUMBER() OVER (
          PARTITION BY s.page_id
          ORDER BY s.snapshot_date ASC, s.created_at ASC, s.id ASC
        ) AS first_rank,
        ROW_NUMBER() OVER (
          PARTITION BY s.page_id
          ORDER BY s.snapshot_date DESC, s.created_at DESC, s.id DESC
        ) AS last_rank
      FROM fb_page_snapshots s
      WHERE s.org_id = $1
        AND s.snapshot_date >= CURRENT_DATE - (($2::int - 1) * INTERVAL '1 day')
        AND s.follower_count IS NOT NULL
    ),
    page_growth AS (
      SELECT
        rs.page_id,
        MAX(CASE WHEN rs.first_rank = 1 THEN rs.follower_count END) AS start_followers,
        MAX(CASE WHEN rs.last_rank = 1 THEN rs.follower_count END) AS current_followers
      FROM ranked_snapshots rs
      GROUP BY rs.page_id
    )
    SELECT
      pg.page_id,
      COALESCE(mp.page_name, mp.page_url, pg.page_id) AS page_name,
      CASE
        WHEN pg.start_followers IS NULL OR pg.current_followers IS NULL THEN 0
        WHEN pg.start_followers = 0 AND pg.current_followers = 0 THEN 0
        WHEN pg.start_followers = 0 THEN 100
        ELSE ((pg.current_followers - pg.start_followers)::double precision / pg.start_followers::double precision) * 100
      END AS growth_rate,
      pg.current_followers - pg.start_followers AS followers_gained,
      pg.current_followers AS current_followers
    FROM page_growth pg
    LEFT JOIN monitored_fb_pages mp
      ON mp.id = pg.page_id
     AND mp.org_id = $1
    WHERE pg.start_followers IS NOT NULL
      AND pg.current_followers IS NOT NULL
      AND pg.current_followers ${comparisonOperator} pg.start_followers
    ORDER BY growth_rate ${sortDirection}, followers_gained ${secondarySort}, pg.page_id ASC
    LIMIT $3
  `;
}

function mapLeaderboardRow(row: LeaderboardRow): GrowingPage {
  return {
    pageId: row.page_id,
    pageName: row.page_name?.trim() || row.page_id,
    growthRate: roundToTwoDecimals(toNumber(row.growth_rate)),
    followersGained: Math.trunc(toNumber(row.followers_gained)),
    currentFollowers: Math.trunc(toNumber(row.current_followers)),
  };
}

function calculateGrowthRate(startFollowers: number, currentFollowers: number): number {
  if (startFollowers === 0) {
    return currentFollowers === 0 ? 0 : 100;
  }

  return ((currentFollowers - startFollowers) / startFollowers) * 100;
}

function calculateAverageDailyGrowth(
  firstPoint: PageTrendDataPoint & { followers: number },
  lastPoint: PageTrendDataPoint & { followers: number },
): number {
  const startDate = new Date(`${firstPoint.date}T00:00:00.000Z`);
  const endDate = new Date(`${lastPoint.date}T00:00:00.000Z`);
  const elapsedDays = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000));

  return (lastPoint.followers - firstPoint.followers) / elapsedDays;
}

function getGrowthDirection(change: number): GrowthDirection {
  if (change > 0) {
    return 'up';
  }

  if (change < 0) {
    return 'down';
  }

  return 'flat';
}

function normalizePositiveInteger(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }

  const normalized = Math.trunc(value);
  return normalized > 0 ? normalized : fallback;
}

function normalizeOptionalInteger(value: number | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  return Math.trunc(value);
}

function normalizeOptionalString(value: string | undefined): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function toDateString(value: string | Date): string {
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }

  return value.toISOString().slice(0, 10);
}

function toNullableInteger(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  const numericValue = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numericValue) ? Math.trunc(numericValue) : null;
}

function toNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}
