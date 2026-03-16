import { neon, NeonQueryFunction } from '@neondatabase/serverless';

const ACTIVE_PAGE_STATUS = 'active';
const COST_PER_DUE_PAGE = 0.01;
const MS_PER_DAY = 24 * 60 * 60 * 1_000;

export interface PagePriority {
  tier: 1 | 2 | 3 | 4;
  label: 'critical' | 'high' | 'medium' | 'low';
  scrapeIntervalDays: number;
}

export interface PageForScrape {
  id: string;
  pageUrl: string;
  pageName: string;
  followerCount: number;
  priority: PagePriority;
  lastScanAt: string | null;
}

export interface ScrapeSummary {
  byTier: Record<number, { count: number; nextScrapeIn: string }>;
  totalPages: number;
  dueScrape: number;
  costEstimate: number;
}

interface MonitoredPageRow {
  id: string;
  page_url: string;
  page_name: string | null;
  follower_count: number | null;
  last_scan_at: string | null;
}

type Sql = NeonQueryFunction<false, false>;

export function createPriorityTierSql(connectionString: string): Sql {
  if (!connectionString.trim()) {
    throw new Error('Neon connection URL is required.');
  }

  return neon(connectionString) as Sql;
}

export function getPagePriority(followerCount: number | null): PagePriority {
  const normalizedFollowerCount =
    typeof followerCount === 'number' && Number.isFinite(followerCount)
      ? followerCount
      : 0;

  if (normalizedFollowerCount > 100_000) {
    return { tier: 1, label: 'critical', scrapeIntervalDays: 1 };
  }

  if (normalizedFollowerCount >= 10_000) {
    return { tier: 2, label: 'high', scrapeIntervalDays: 2 };
  }

  if (normalizedFollowerCount >= 1_000) {
    return { tier: 3, label: 'medium', scrapeIntervalDays: 3 };
  }

  return { tier: 4, label: 'low', scrapeIntervalDays: 7 };
}

export async function getPagesForScrape(
  sql: Sql,
  orgId: string,
  scrapeType: 'metadata' | 'posts',
): Promise<PageForScrape[]> {
  const rows = await getActivePageRows(sql, orgId);
  const pages = rows.map(mapPageForScrape);

  if (scrapeType === 'metadata') {
    return sortPagesForScrape(pages);
  }

  return sortPagesForScrape(pages.filter((page) => isPageDueForPosts(page)));
}

export async function getScrapeSummary(
  sql: Sql,
  orgId: string,
): Promise<ScrapeSummary> {
  const rows = await getActivePageRows(sql, orgId);
  const pages = rows.map(mapPageForScrape);
  const byTier: Record<PagePriority['tier'], { count: number; nextScrapeIn: string }> = {
    1: { count: 0, nextScrapeIn: 'n/a' },
    2: { count: 0, nextScrapeIn: 'n/a' },
    3: { count: 0, nextScrapeIn: 'n/a' },
    4: { count: 0, nextScrapeIn: 'n/a' },
  };

  let dueScrape = 0;
  const nextDueByTier: Partial<Record<PagePriority['tier'], number>> = {};

  for (const page of pages) {
    byTier[page.priority.tier].count += 1;

    const msUntilDue = getMsUntilDue(page);
    const currentNextDue = nextDueByTier[page.priority.tier];
    nextDueByTier[page.priority.tier] =
      currentNextDue === undefined ? msUntilDue : Math.min(currentNextDue, msUntilDue);

    if (msUntilDue === 0) {
      dueScrape += 1;
    }
  }

  for (const tier of [1, 2, 3, 4] as const) {
    if (byTier[tier].count === 0) {
      continue;
    }

    byTier[tier].nextScrapeIn = formatNextScrapeIn(nextDueByTier[tier] ?? 0);
  }

  return {
    byTier,
    totalPages: pages.length,
    dueScrape,
    costEstimate: roundCurrency(dueScrape * COST_PER_DUE_PAGE),
  };
}

export async function updatePagePriorities(
  sql: Sql,
  orgId: string,
): Promise<number> {
  await ensureScrapePriorityColumn(sql);

  const rows = await sql`
    UPDATE monitored_fb_pages
    SET
      scrape_priority = CASE
        WHEN COALESCE(follower_count, 0) > 100000 THEN 1
        WHEN COALESCE(follower_count, 0) >= 10000 THEN 2
        WHEN COALESCE(follower_count, 0) >= 1000 THEN 3
        ELSE 4
      END,
      updated_at = NOW()
    WHERE org_id = ${orgId}
      AND COALESCE(scrape_priority, 0) IS DISTINCT FROM CASE
        WHEN COALESCE(follower_count, 0) > 100000 THEN 1
        WHEN COALESCE(follower_count, 0) >= 10000 THEN 2
        WHEN COALESCE(follower_count, 0) >= 1000 THEN 3
        ELSE 4
      END
    RETURNING id
  `;

  return rows.length;
}

async function ensureScrapePriorityColumn(sql: Sql): Promise<void> {
  await sql`
    ALTER TABLE monitored_fb_pages
    ADD COLUMN IF NOT EXISTS scrape_priority SMALLINT
  `;
}

async function getActivePageRows(sql: Sql, orgId: string): Promise<MonitoredPageRow[]> {
  return (await sql`
    SELECT
      id,
      page_url,
      page_name,
      follower_count,
      last_scan_at
    FROM monitored_fb_pages
    WHERE org_id = ${orgId}
      AND status = ${ACTIVE_PAGE_STATUS}
    ORDER BY follower_count DESC NULLS LAST, created_at ASC
  `) as MonitoredPageRow[];
}

function mapPageForScrape(row: MonitoredPageRow): PageForScrape {
  const followerCount = toNumberOrZero(row.follower_count);

  return {
    id: String(row.id),
    pageUrl: String(row.page_url),
    pageName: row.page_name ? String(row.page_name) : String(row.page_url),
    followerCount,
    priority: getPagePriority(followerCount),
    lastScanAt: row.last_scan_at === null || row.last_scan_at === undefined
      ? null
      : String(row.last_scan_at),
  };
}

function isPageDueForPosts(page: PageForScrape): boolean {
  return getMsUntilDue(page) === 0;
}

function getMsUntilDue(page: PageForScrape): number {
  if (!page.lastScanAt) {
    return 0;
  }

  const lastScanMs = Date.parse(page.lastScanAt);
  if (Number.isNaN(lastScanMs)) {
    return 0;
  }

  const nextDueMs = lastScanMs + page.priority.scrapeIntervalDays * MS_PER_DAY;
  return Math.max(0, nextDueMs - Date.now());
}

function sortPagesForScrape(pages: PageForScrape[]): PageForScrape[] {
  return [...pages].sort((left, right) => {
    if (left.priority.tier !== right.priority.tier) {
      return left.priority.tier - right.priority.tier;
    }

    if (left.followerCount !== right.followerCount) {
      return right.followerCount - left.followerCount;
    }

    const leftLastScan = left.lastScanAt ? Date.parse(left.lastScanAt) : 0;
    const rightLastScan = right.lastScanAt ? Date.parse(right.lastScanAt) : 0;
    return leftLastScan - rightLastScan;
  });
}

function toNumberOrZero(value: number | null): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function formatNextScrapeIn(msUntilDue: number): string {
  if (msUntilDue <= 0) {
    return 'due now';
  }

  const totalHours = Math.ceil(msUntilDue / (60 * 60 * 1_000));
  if (totalHours < 24) {
    return `${totalHours}h`;
  }

  const totalDays = Math.ceil(msUntilDue / MS_PER_DAY);
  return `${totalDays}d`;
}

function roundCurrency(value: number): number {
  return Number(value.toFixed(2));
}
