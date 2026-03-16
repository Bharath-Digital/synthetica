import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

import { type ApifyPostResult, ApifyClient } from './apify-client.js';
import {
  checkBudget,
  recordRunComplete,
  recordRunStart,
} from './budget-tracker.js';
import { processPostResults } from './scan-processor.js';
import { sanitizePostData } from './sanitizer.js';

type Sql = NeonQueryFunction<false, false>;

const DEFAULT_DATE_FROM_DAYS = 30;
const DEFAULT_MAX_POSTS = 100;
const DEFAULT_WAIT_TIMEOUT_MS = 5 * 60 * 1000;
const PAGE_BACKFILL_DELAY_MS = 5_000;
const POSTS_ACTOR_ID = 'apify~facebook-posts-scraper';

interface MonitoredPageRow {
  id: string;
  page_url: string;
  page_name: string | null;
  status: string;
  last_scan_at: string | null;
  created_at: string;
}

interface UnbackfilledPageRow {
  id: string;
  page_url: string;
  page_name: string | null;
  follower_count: number | string | null;
  created_at: string;
}

export interface BackfillOptions {
  dateFromDays?: number;
  maxPosts?: number;
  dryRun?: boolean;
}

export interface BackfillResult {
  pageId: string;
  pageName: string;
  success: boolean;
  postsFound: number;
  postsInserted: number;
  cost: number;
  error?: string;
}

export interface UnbackfilledPage {
  id: string;
  pageUrl: string;
  pageName: string;
  followerCount: number | null;
  addedAt: string;
}

interface NormalizedBackfillOptions {
  dateFromDays: number;
  maxPosts: number;
  dryRun: boolean;
}

export async function backfillNewPage(
  neonUrl: string,
  apifyToken: string,
  pageId: string,
  orgId: string,
  options?: BackfillOptions,
): Promise<BackfillResult> {
  const sql = createSql(neonUrl);
  const resolvedOptions = normalizeOptions(options);
  const page = await getMonitoredPage(sql, pageId, orgId);

  if (!page) {
    return createFailureResult(pageId, pageId, 'Monitored page not found.');
  }

  const pageName = page.page_name ?? page.page_url;

  if (page.status !== 'active') {
    return createFailureResult(page.id, pageName, `Page is not active (status: ${page.status}).`);
  }

  const budget = await checkBudget(sql, orgId);
  if (!budget.allowed) {
    return createFailureResult(
      page.id,
      pageName,
      `Budget exceeded (${budget.dailySpend.toFixed(2)}/${budget.dailyLimit.toFixed(2)} daily, ${budget.monthlySpend.toFixed(2)}/${budget.monthlyLimit.toFixed(2)} monthly).`,
    );
  }

  if (resolvedOptions.dryRun) {
    return {
      pageId: page.id,
      pageName,
      success: true,
      postsFound: 0,
      postsInserted: 0,
      cost: 0,
    };
  }

  const client = new ApifyClient({ token: apifyToken });
  const dateFrom = getDateFromIso(resolvedOptions.dateFromDays);
  let runId: string | null = null;
  let runRecorded = false;

  try {
    const run = await client.scrapePagePosts([page.page_url], {
      maxPosts: resolvedOptions.maxPosts,
      dateFrom,
    });

    runId = run.runId;
    await recordRunStart(sql, orgId, run.runId, POSTS_ACTOR_ID, 1);

    const finalStatus = await client.waitForRun(run.runId, DEFAULT_WAIT_TIMEOUT_MS);
    const runCost = finalStatus.costUsd ?? 0;
    const datasetId = finalStatus.datasetId;

    if (finalStatus.status !== 'SUCCEEDED') {
      await recordRunComplete(
        sql,
        run.runId,
        runCost,
        finalStatus.itemCount ?? 0,
        finalStatus.status,
      );
      runRecorded = true;

      return createFailureResult(
        page.id,
        pageName,
        finalStatus.statusMessage ?? `Apify run ended with status ${finalStatus.status}.`,
        runCost,
      );
    }

    if (!datasetId) {
      await recordRunComplete(sql, run.runId, runCost, finalStatus.itemCount ?? 0, finalStatus.status);
      runRecorded = true;

      return createFailureResult(page.id, pageName, 'Apify run completed without a dataset.', runCost);
    }

    const items = await client.getDatasetItems<ApifyPostResult>(datasetId);
    const processResult = await processPostResults(sql, items, orgId, page.page_url);
    const postsFound = countProcessablePosts(items);

    await markPageBackfilled(sql, page.id, postsFound);
    await recordRunComplete(sql, run.runId, runCost, items.length, finalStatus.status);
    runRecorded = true;

    if (processResult.errors > 0) {
      return {
        pageId: page.id,
        pageName,
        success: false,
        postsFound,
        postsInserted: processResult.inserted,
        cost: runCost,
        error: `Backfill completed with ${processResult.errors} processing error(s).`,
      };
    }

    return {
      pageId: page.id,
      pageName,
      success: true,
      postsFound,
      postsInserted: processResult.inserted,
      cost: runCost,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    let cost = 0;

    if (runId && !runRecorded) {
      try {
        const status = await client.getRunStatus(runId);
        cost = status.costUsd ?? 0;
        await recordRunComplete(
          sql,
          runId,
          cost,
          status.itemCount ?? 0,
          status.isTerminal ? status.status : 'TIMED-OUT',
        );
        runRecorded = true;
      } catch {
        // Ignore secondary run-metrics failures and return the primary error.
      }
    }

    return createFailureResult(page.id, pageName, errorMessage, cost);
  }
}

export async function backfillMultiplePages(
  neonUrl: string,
  apifyToken: string,
  pageIds: string[],
  orgId: string,
  options?: BackfillOptions,
): Promise<BackfillResult[]> {
  const results: BackfillResult[] = [];

  for (const [index, pageId] of pageIds.entries()) {
    const result = await backfillNewPage(neonUrl, apifyToken, pageId, orgId, options);
    results.push(result);

    if (!result.success && result.error?.startsWith('Budget exceeded')) {
      break;
    }

    if (index < pageIds.length - 1) {
      await delay(PAGE_BACKFILL_DELAY_MS);
    }
  }

  return results;
}

export async function getUnbackfilledPages(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
): Promise<UnbackfilledPage[]> {
  const rows = await sql`
    SELECT id, page_url, page_name, follower_count, created_at
    FROM monitored_fb_pages
    WHERE org_id = ${orgId}
      AND status = 'active'
      AND last_scan_at IS NULL
    ORDER BY created_at ASC, id ASC
  ` as UnbackfilledPageRow[];

  return rows.map((row) => ({
    id: row.id,
    pageUrl: row.page_url,
    pageName: row.page_name ?? row.page_url,
    followerCount: toNullableNumber(row.follower_count),
    addedAt: row.created_at,
  }));
}

function createSql(connectionString: string): Sql {
  return neon(connectionString) as Sql;
}

function normalizeOptions(options?: BackfillOptions): NormalizedBackfillOptions {
  return {
    dateFromDays: normalizePositiveInteger(options?.dateFromDays, DEFAULT_DATE_FROM_DAYS),
    maxPosts: normalizePositiveInteger(options?.maxPosts, DEFAULT_MAX_POSTS),
    dryRun: options?.dryRun === true,
  };
}

function normalizePositiveInteger(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }

  const normalized = Math.trunc(value);
  return normalized > 0 ? normalized : fallback;
}

function getDateFromIso(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString();
}

async function getMonitoredPage(
  sql: Sql,
  pageId: string,
  orgId: string,
): Promise<MonitoredPageRow | null> {
  const rows = await sql`
    SELECT id, page_url, page_name, status, last_scan_at, created_at
    FROM monitored_fb_pages
    WHERE id = ${pageId}
      AND org_id = ${orgId}
    LIMIT 1
  ` as MonitoredPageRow[];

  return rows[0] ?? null;
}

async function markPageBackfilled(sql: Sql, pageId: string, postCount: number): Promise<void> {
  await sql`
    UPDATE monitored_fb_pages
    SET
      last_scan_at = NOW(),
      last_scan_post_count = ${postCount},
      updated_at = NOW()
    WHERE id = ${pageId}
  `;
}

function countProcessablePosts(items: ApifyPostResult[]): number {
  let count = 0;

  for (const item of items) {
    const sanitized = sanitizePostData({
      ...(item as Record<string, unknown>),
      postUrl: item.postUrl ?? item.url ?? null,
    });

    if (sanitized.postUrl) {
      count += 1;
    }
  }

  return count;
}

function createFailureResult(
  pageId: string,
  pageName: string,
  error: string,
  cost = 0,
): BackfillResult {
  return {
    pageId,
    pageName,
    success: false,
    postsFound: 0,
    postsInserted: 0,
    cost,
    error,
  };
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null) {
    return null;
  }

  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
