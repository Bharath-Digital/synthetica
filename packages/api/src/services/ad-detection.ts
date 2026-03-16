import { neon, NeonQueryFunction } from '@neondatabase/serverless';

type Sql = NeonQueryFunction<false, false>;

const DEFAULT_TREND_DAYS = 14;
const MAX_TREND_DAYS = 90;
const INSIGHT_LOOKBACK_DAYS = 30;
const ASSUMED_PAID_ENGAGEMENT_RATE = 0.02;
const ASSUMED_CPM_USD = 12;

export const FB_PAGE_AD_STATUS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS fb_page_ad_status (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  is_running_ads BOOLEAN DEFAULT FALSE,
  ad_library_id TEXT,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  first_ad_detected_at TIMESTAMPTZ,
  consecutive_ad_detections INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(page_id)
);
`;

interface AdStatusRow extends Record<string, unknown> {
  id: string;
  org_id: string;
  page_id: string;
  is_running_ads: boolean | string | number | null;
  ad_library_id: string | null;
  last_checked_at: string;
  first_ad_detected_at: string | null;
  consecutive_ad_detections: number | string | null;
  created_at: string;
  updated_at: string;
}

interface CountRow extends Record<string, unknown> {
  count: number | string | null;
}

interface OverviewAdPageRow extends Record<string, unknown> {
  page_id: string;
  page_name: string | null;
  page_url: string | null;
  ad_library_id: string | null;
  first_detected: string | null;
}

interface TrendRow extends Record<string, unknown> {
  date: string;
  pages_with_ads: number | string | null;
  pages_without_ads: number | string | null;
}

interface CompetitorInsightRow extends Record<string, unknown> {
  page_id: string;
  page_name: string | null;
  avg_engagement: number | string | null;
  benchmark_engagement: number | string | null;
}

export interface AdStatus {
  id: string;
  orgId: string;
  pageId: string;
  isRunningAds: boolean;
  adLibraryId: string | null;
  adLibraryUrl: string | null;
  lastCheckedAt: string;
  firstAdDetectedAt: string | null;
  consecutiveAdDetections: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdOverviewPage {
  pageId: string;
  pageName: string;
  adLibraryUrl: string | null;
  firstDetected: string | null;
}

export interface AdOverview {
  totalPages: number;
  runningAds: number;
  organicOnly: number;
  adPages: AdOverviewPage[];
}

export interface AdTrend {
  date: string;
  pagesWithAds: number;
  pagesWithoutAds: number;
}

export interface CompetitorInsight {
  pageId: string;
  pageName: string;
  isRunningAds: boolean;
  engagementLift: number;
  estimatedAdSpend: number;
}

export function createAdDetectionSql(connectionString: string): Sql {
  if (!connectionString.trim()) {
    throw new Error('Neon connection URL is required.');
  }

  return neon(connectionString) as Sql;
}

export async function ensureAdStatusTable(sql: Sql): Promise<void> {
  await sql(FB_PAGE_AD_STATUS_TABLE_SQL);
}

export function buildAdLibraryUrl(adLibraryId: string): string {
  return `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=ALL&view_all_page_id=${encodeURIComponent(adLibraryId)}`;
}

export async function updateAdStatus(
  sql: Sql,
  orgId: string,
  pageId: string,
  isRunningAds: boolean,
  adLibraryId?: string,
): Promise<void> {
  await ensureAdStatusTable(sql);

  await sql(
    `
      INSERT INTO fb_page_ad_status (
        id,
        org_id,
        page_id,
        is_running_ads,
        ad_library_id,
        last_checked_at,
        first_ad_detected_at,
        consecutive_ad_detections,
        created_at,
        updated_at
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        $5,
        NOW(),
        CASE WHEN $4::boolean THEN NOW() ELSE NULL END,
        CASE WHEN $4::boolean THEN 1 ELSE 0 END,
        NOW(),
        NOW()
      )
      ON CONFLICT (page_id) DO UPDATE
      SET
        org_id = EXCLUDED.org_id,
        is_running_ads = EXCLUDED.is_running_ads,
        ad_library_id = COALESCE(EXCLUDED.ad_library_id, fb_page_ad_status.ad_library_id),
        last_checked_at = NOW(),
        first_ad_detected_at = CASE
          WHEN EXCLUDED.is_running_ads AND fb_page_ad_status.first_ad_detected_at IS NULL THEN NOW()
          ELSE fb_page_ad_status.first_ad_detected_at
        END,
        consecutive_ad_detections = CASE
          WHEN EXCLUDED.is_running_ads THEN
            CASE
              WHEN fb_page_ad_status.is_running_ads THEN fb_page_ad_status.consecutive_ad_detections + 1
              ELSE 1
            END
          ELSE 0
        END,
        updated_at = NOW()
    `,
    [pageId, orgId, pageId, isRunningAds, adLibraryId ?? null],
  );
}

export async function getAdStatus(
  sql: Sql,
  pageId: string,
): Promise<AdStatus | null> {
  await ensureAdStatusTable(sql);

  const rows = (await sql(
    `
      SELECT *
      FROM fb_page_ad_status
      WHERE page_id = $1
      LIMIT 1
    `,
    [pageId],
  )) as AdStatusRow[];

  const row = rows[0];
  return row ? mapAdStatus(row) : null;
}

export async function getOrgAdOverview(
  sql: Sql,
  orgId: string,
): Promise<AdOverview> {
  await ensureAdStatusTable(sql);

  const [rawTotalRows, rawRunningRows, rawAdPageRows] = await Promise.all([
    sql(
      `
        SELECT COUNT(*) AS count
        FROM monitored_fb_pages
        WHERE org_id = $1
      `,
      [orgId],
    ),
    sql(
      `
        SELECT COUNT(*) AS count
        FROM monitored_fb_pages m
        LEFT JOIN fb_page_ad_status s
          ON s.page_id = m.id
        WHERE m.org_id = $1
          AND COALESCE(s.is_running_ads, FALSE) = TRUE
      `,
      [orgId],
    ),
    sql(
      `
        SELECT
          m.id AS page_id,
          m.page_name,
          m.page_url,
          s.ad_library_id,
          s.first_ad_detected_at AS first_detected
        FROM monitored_fb_pages m
        INNER JOIN fb_page_ad_status s
          ON s.page_id = m.id
        WHERE m.org_id = $1
          AND s.is_running_ads = TRUE
        ORDER BY s.first_ad_detected_at DESC NULLS LAST, m.created_at ASC
      `,
      [orgId],
    ),
  ]);

  const totalRows = rawTotalRows as CountRow[];
  const runningRows = rawRunningRows as CountRow[];
  const adPageRows = rawAdPageRows as OverviewAdPageRow[];

  const totalPages = toNumber(totalRows[0]?.count);
  const runningAds = toNumber(runningRows[0]?.count);

  return {
    totalPages,
    runningAds,
    organicOnly: Math.max(totalPages - runningAds, 0),
    adPages: adPageRows.map((row) => ({
      pageId: String(row.page_id),
      pageName: fallbackPageName(row.page_name, row.page_url, row.page_id),
      adLibraryUrl: row.ad_library_id ? buildAdLibraryUrl(String(row.ad_library_id)) : null,
      firstDetected: row.first_detected ? String(row.first_detected) : null,
    })),
  };
}

export async function getAdTrends(
  sql: Sql,
  orgId: string,
  days = DEFAULT_TREND_DAYS,
): Promise<AdTrend[]> {
  await ensureAdStatusTable(sql);

  const safeDays = normalizeDays(days);

  // This table stores the latest state plus first detection time, so the trend is
  // an inferred adoption curve rather than a full historical event log.
  const rows = (await sql(
    `
      WITH series AS (
        SELECT generate_series(
          DATE_TRUNC('day', NOW()) - (($1::int - 1) * INTERVAL '1 day'),
          DATE_TRUNC('day', NOW()),
          INTERVAL '1 day'
        ) AS day_start
      ),
      totals AS (
        SELECT COUNT(*)::int AS total_pages
        FROM monitored_fb_pages
        WHERE org_id = $2
      )
      SELECT
        TO_CHAR(series.day_start::date, 'YYYY-MM-DD') AS date,
        COUNT(page.id) FILTER (
          WHERE status.is_running_ads = TRUE
            AND status.first_ad_detected_at IS NOT NULL
            AND status.first_ad_detected_at < series.day_start + INTERVAL '1 day'
        )::int AS pages_with_ads,
        GREATEST(
          COALESCE((SELECT total_pages FROM totals), 0) - COUNT(page.id) FILTER (
            WHERE status.is_running_ads = TRUE
              AND status.first_ad_detected_at IS NOT NULL
              AND status.first_ad_detected_at < series.day_start + INTERVAL '1 day'
          )::int,
          0
        )::int AS pages_without_ads
      FROM series
      LEFT JOIN monitored_fb_pages page
        ON page.org_id = $2
      LEFT JOIN fb_page_ad_status status
        ON status.page_id = page.id
       AND status.org_id = page.org_id
      GROUP BY series.day_start
      ORDER BY series.day_start ASC
    `,
    [safeDays, orgId],
  )) as TrendRow[];

  return rows.map((row) => ({
    date: String(row.date),
    pagesWithAds: toNumber(row.pages_with_ads),
    pagesWithoutAds: toNumber(row.pages_without_ads),
  }));
}

export async function getCompetitorAdInsights(
  sql: Sql,
  orgId: string,
): Promise<CompetitorInsight[]> {
  await ensureAdStatusTable(sql);

  const rows = (await sql(
    `
      WITH page_engagement AS (
        SELECT
          m.id AS page_id,
          m.page_name,
          m.page_url,
          COALESCE(m.follower_count, 0) AS follower_count,
          COALESCE(status.is_running_ads, FALSE) AS is_running_ads,
          COALESCE(
            NULLIF(AVG(NULLIF(p.raw_engagement, 0)), 0),
            AVG(
              COALESCE(p.likes_count, 0)
              + COALESCE(p.comments_count, 0)
              + COALESCE(p.shares_count, 0)
            ),
            0
          ) AS avg_engagement
        FROM monitored_fb_pages m
        LEFT JOIN fb_page_ad_status status
          ON status.page_id = m.id
        LEFT JOIN fb_organic_posts p
          ON p.page_id = m.id
         AND p.org_id = m.org_id
         AND COALESCE(p.posted_at, p.scraped_at, p.created_at) >= NOW() - ($2::int * INTERVAL '1 day')
        WHERE m.org_id = $1
        GROUP BY
          m.id,
          m.page_name,
          m.page_url,
          m.follower_count,
          status.is_running_ads
      )
      SELECT
        ad.page_id,
        COALESCE(NULLIF(TRIM(ad.page_name), ''), ad.page_url, ad.page_id) AS page_name,
        ad.avg_engagement,
        COALESCE(similar.benchmark_engagement, fallback.benchmark_engagement, 0) AS benchmark_engagement
      FROM page_engagement ad
      LEFT JOIN LATERAL (
        SELECT AVG(candidate.avg_engagement) AS benchmark_engagement
        FROM page_engagement candidate
        WHERE candidate.is_running_ads = FALSE
          AND candidate.page_id <> ad.page_id
          AND candidate.avg_engagement > 0
          AND (
            (ad.follower_count > 0 AND candidate.follower_count BETWEEN GREATEST(ad.follower_count / 2, 1) AND GREATEST(ad.follower_count * 2, 100))
            OR (ad.follower_count = 0 AND candidate.follower_count = 0)
          )
      ) AS similar ON TRUE
      LEFT JOIN LATERAL (
        SELECT AVG(candidate.avg_engagement) AS benchmark_engagement
        FROM page_engagement candidate
        WHERE candidate.is_running_ads = FALSE
          AND candidate.page_id <> ad.page_id
          AND candidate.avg_engagement > 0
      ) AS fallback ON TRUE
      WHERE ad.is_running_ads = TRUE
      ORDER BY ad.avg_engagement DESC, ad.page_id ASC
    `,
    [orgId, INSIGHT_LOOKBACK_DAYS],
  )) as CompetitorInsightRow[];

  return rows
    .map((row) => {
      const averageEngagement = toNumber(row.avg_engagement);
      const benchmarkEngagement = toNumber(row.benchmark_engagement);
      const engagementLift = benchmarkEngagement > 0
        ? roundMetric(((averageEngagement - benchmarkEngagement) / benchmarkEngagement) * 100)
        : 0;
      const excessEngagement = Math.max(averageEngagement - benchmarkEngagement, 0);
      const estimatedAdSpend = roundCurrency(
        (excessEngagement / ASSUMED_PAID_ENGAGEMENT_RATE / 1000) * ASSUMED_CPM_USD,
      );

      return {
        pageId: String(row.page_id),
        pageName: row.page_name ? String(row.page_name) : String(row.page_id),
        isRunningAds: true,
        engagementLift,
        estimatedAdSpend,
      };
    })
    .sort((left, right) => {
      if (right.estimatedAdSpend !== left.estimatedAdSpend) {
        return right.estimatedAdSpend - left.estimatedAdSpend;
      }

      if (right.engagementLift !== left.engagementLift) {
        return right.engagementLift - left.engagementLift;
      }

      return left.pageName.localeCompare(right.pageName);
    });
}

function mapAdStatus(row: AdStatusRow): AdStatus {
  const adLibraryId = row.ad_library_id ? String(row.ad_library_id) : null;

  return {
    id: String(row.id),
    orgId: String(row.org_id),
    pageId: String(row.page_id),
    isRunningAds: toBoolean(row.is_running_ads),
    adLibraryId,
    adLibraryUrl: adLibraryId ? buildAdLibraryUrl(adLibraryId) : null,
    lastCheckedAt: String(row.last_checked_at),
    firstAdDetectedAt: row.first_ad_detected_at ? String(row.first_ad_detected_at) : null,
    consecutiveAdDetections: toNumber(row.consecutive_ad_detections),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function normalizeDays(days: number): number {
  const parsed = Math.trunc(days);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return DEFAULT_TREND_DAYS;
  }

  return Math.min(parsed, MAX_TREND_DAYS);
}

function fallbackPageName(
  pageName: string | null | undefined,
  pageUrl: string | null | undefined,
  pageId: string,
): string {
  if (typeof pageName === 'string' && pageName.trim().length > 0) {
    return pageName.trim();
  }

  if (typeof pageUrl === 'string' && pageUrl.trim().length > 0) {
    return pageUrl.trim();
  }

  return pageId;
}

function toNumber(value: string | number | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function toBoolean(value: boolean | string | number | null | undefined): boolean {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value !== 0;
  }

  if (typeof value === 'string') {
    return value === 'true' || value === 't' || value === '1';
  }

  return false;
}

function roundMetric(value: number): number {
  return Number(value.toFixed(2));
}

function roundCurrency(value: number): number {
  return Number(value.toFixed(2));
}
