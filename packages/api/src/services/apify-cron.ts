import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { generateId } from '@synthetica/shared';

import { ApifyClient } from './apify-client.js';
import { checkBudget, recordRunStart } from './budget-tracker.js';

const ACTIVE_PAGE_STATUS = 'active';
const PAGE_BATCH_SIZE = 25;
const MAX_BATCH_JITTER_MS = 30_000;
const METADATA_REFRESH_HOUR_UTC = 6;
const POSTS_REFRESH_INTERVAL_DAYS = 3;
const DEFAULT_MAX_POSTS_PER_PAGE = 50;
const APIFY_PAGES_ACTOR_ID = 'apify~facebook-pages-scraper';
const APIFY_POSTS_ACTOR_ID = 'apify~facebook-posts-scraper';
const PRIORITY_FOLLOWER_THRESHOLD = 10_000;
const MS_PER_DAY = 24 * 60 * 60 * 1_000;

type Sql = NeonQueryFunction<false, false>;

interface MonitoredPageRow {
  id: string;
  page_url: string;
  follower_count: number | null;
}

interface OrgRow {
  org_id: string;
}

type GetScrapablePagesFn = (
  pages: MonitoredPageRow[],
) => Promise<MonitoredPageRow[]> | MonitoredPageRow[];

export interface CronResult {
  success: boolean;
  reason?: string;
  batches?: number;
  totalPages?: number;
  runIds?: string[];
}

export interface PostsScrapeOptions {
  maxPostsPerPage?: number;
  dateFrom?: string;
  priorityOnly?: boolean;
}

let getScrapablePagesPromise: Promise<GetScrapablePagesFn> | null = null;

export function batchArray<T>(arr: T[], size: number): T[][] {
  if (!Number.isInteger(size) || size <= 0) {
    throw new Error('batchArray size must be a positive integer.');
  }

  const batches: T[][] = [];

  for (let index = 0; index < arr.length; index += size) {
    batches.push(arr.slice(index, index + size));
  }

  return batches;
}

export async function randomJitter(maxMs: number): Promise<void> {
  const cappedMaxMs = Math.max(0, Math.floor(maxMs));
  const delayMs =
    cappedMaxMs === 0 ? 0 : Math.floor(Math.random() * (cappedMaxMs + 1));

  await new Promise<void>((resolve) => {
    setTimeout(resolve, delayMs);
  });
}

export async function triggerMetadataRefresh(
  neonUrl: string,
  apifyToken: string,
  orgId: string,
  webhookUrl?: string,
): Promise<CronResult> {
  const sql = createSql(neonUrl);
  const pages = await getActivePages(sql, orgId);
  const scrapablePages = await getFilteredScrapablePages(pages);

  if (scrapablePages.length === 0) {
    return {
      success: true,
      batches: 0,
      totalPages: 0,
      runIds: [],
    };
  }

  const budget = await checkBudget(sql, orgId);
  if (!budget.allowed) {
    return {
      success: false,
      reason: 'budget_exceeded',
    };
  }

  const apifyClient = new ApifyClient({
    token: apifyToken,
    webhookUrl,
  });

  const runIds = await startBatchedRuns({
    batches: batchArray(scrapablePages, PAGE_BATCH_SIZE),
    actorId: APIFY_PAGES_ACTOR_ID,
    orgId,
    sql,
    startRun: (urls) => apifyClient.scrapePageMetadata(urls),
  });

  return {
    success: true,
    batches: Math.ceil(scrapablePages.length / PAGE_BATCH_SIZE),
    totalPages: scrapablePages.length,
    runIds,
  };
}

export async function triggerPostsScrape(
  neonUrl: string,
  apifyToken: string,
  orgId: string,
  options: PostsScrapeOptions = {},
): Promise<CronResult> {
  const sql = createSql(neonUrl);
  const pages = await getActivePages(sql, orgId, options.priorityOnly ?? false);
  const scrapablePages = await getFilteredScrapablePages(pages);

  if (scrapablePages.length === 0) {
    return {
      success: true,
      batches: 0,
      totalPages: 0,
      runIds: [],
    };
  }

  const budget = await checkBudget(sql, orgId);
  if (!budget.allowed) {
    return {
      success: false,
      reason: 'budget_exceeded',
    };
  }

  const apifyClient = new ApifyClient({
    token: apifyToken,
  });

  const maxPosts = options.maxPostsPerPage ?? DEFAULT_MAX_POSTS_PER_PAGE;
  const runIds = await startBatchedRuns({
    batches: batchArray(scrapablePages, PAGE_BATCH_SIZE),
    actorId: APIFY_POSTS_ACTOR_ID,
    orgId,
    sql,
    startRun: (urls) =>
      apifyClient.scrapePagePosts(urls, {
        maxPosts,
        dateFrom: options.dateFrom,
      }),
  });

  return {
    success: true,
    batches: Math.ceil(scrapablePages.length / PAGE_BATCH_SIZE),
    totalPages: scrapablePages.length,
    runIds,
  };
}

export async function handleScheduledApifyScan(
  neonUrl: string,
  env: Record<string, unknown>,
): Promise<void> {
  const now = resolveScheduledTime(env);
  const shouldRunMetadata =
    now.getUTCHours() === METADATA_REFRESH_HOUR_UTC && now.getUTCMinutes() === 0;
  const shouldRunPosts =
    shouldRunMetadata && isEveryNthUtcDay(now, POSTS_REFRESH_INTERVAL_DAYS);

  if (!shouldRunMetadata && !shouldRunPosts) {
    console.log('[apify-cron] No scheduled Apify work for this run.', {
      timestamp: now.toISOString(),
    });
    return;
  }

  const apifyToken = getEnvString(env, 'APIFY_TOKEN');
  if (!apifyToken) {
    throw new Error('Missing APIFY_TOKEN for scheduled Apify scan.');
  }

  const webhookUrl = getEnvString(env, 'APIFY_WEBHOOK_URL');
  const executionId = generateId();
  const sql = createSql(neonUrl);
  const orgs = (await sql`
    SELECT DISTINCT org_id
    FROM monitored_fb_pages
    WHERE status = ${ACTIVE_PAGE_STATUS}
    ORDER BY org_id
  `) as OrgRow[];

  console.log('[apify-cron] Scheduled Apify run starting.', {
    executionId,
    timestamp: now.toISOString(),
    orgCount: orgs.length,
    shouldRunMetadata,
    shouldRunPosts,
  });

  for (const org of orgs) {
    if (shouldRunMetadata) {
      await runOrgCronTask({
        executionId,
        task: 'metadata_refresh',
        orgId: org.org_id,
        run: () =>
          triggerMetadataRefresh(neonUrl, apifyToken, org.org_id, webhookUrl),
      });
    }

    if (shouldRunPosts) {
      await runOrgCronTask({
        executionId,
        task: 'posts_scrape',
        orgId: org.org_id,
        run: () => triggerPostsScrape(neonUrl, apifyToken, org.org_id),
      });
    }
  }
}

async function startBatchedRuns(params: {
  batches: MonitoredPageRow[][];
  actorId: string;
  orgId: string;
  sql: Sql;
  startRun: (urls: string[]) => Promise<{ runId: string }>;
}): Promise<string[]> {
  const runIds: string[] = [];

  for (const [index, batch] of params.batches.entries()) {
    const batchId = generateId();
    const urls = batch.map((page) => page.page_url);
    const run = await params.startRun(urls);

    await recordRunStart(
      params.sql,
      params.orgId,
      run.runId,
      params.actorId,
      batch.length,
    );

    runIds.push(run.runId);

    console.log('[apify-cron] Started Apify batch.', {
      batchId,
      actorId: params.actorId,
      orgId: params.orgId,
      batchNumber: index + 1,
      batchSize: batch.length,
      runId: run.runId,
    });

    if (index < params.batches.length - 1) {
      await randomJitter(MAX_BATCH_JITTER_MS);
    }
  }

  return runIds;
}

async function getActivePages(
  sql: Sql,
  orgId: string,
  priorityOnly = false,
): Promise<MonitoredPageRow[]> {
  if (priorityOnly) {
    return (await sql`
      SELECT id, page_url, follower_count
      FROM monitored_fb_pages
      WHERE org_id = ${orgId}
        AND status = ${ACTIVE_PAGE_STATUS}
        AND COALESCE(follower_count, 0) > ${PRIORITY_FOLLOWER_THRESHOLD}
      ORDER BY follower_count DESC NULLS LAST, created_at ASC
    `) as MonitoredPageRow[];
  }

  return (await sql`
    SELECT id, page_url, follower_count
    FROM monitored_fb_pages
    WHERE org_id = ${orgId}
      AND status = ${ACTIVE_PAGE_STATUS}
    ORDER BY follower_count DESC NULLS LAST, created_at ASC
  `) as MonitoredPageRow[];
}

async function getFilteredScrapablePages(
  pages: MonitoredPageRow[],
): Promise<MonitoredPageRow[]> {
  const getScrapablePages = await loadGetScrapablePages();
  const filteredPages = await getScrapablePages(pages);

  return Array.isArray(filteredPages) ? filteredPages : pages;
}

async function loadGetScrapablePages(): Promise<GetScrapablePagesFn> {
  if (!getScrapablePagesPromise) {
    getScrapablePagesPromise = (async () => {
      try {
        const modulePath = './circuit-breaker.js';
        const importer = new Function(
          'path',
          'return import(path);',
        ) as (path: string) => Promise<{ getScrapablePages?: unknown }>;
        const circuitBreakerModule = await importer(modulePath);

        if (typeof circuitBreakerModule.getScrapablePages === 'function') {
          return circuitBreakerModule.getScrapablePages as GetScrapablePagesFn;
        }
      } catch (error) {
        console.warn(
          '[apify-cron] circuit-breaker service unavailable, using fallback.',
          error,
        );
      }

      return fallbackGetScrapablePages;
    })();
  }

  return getScrapablePagesPromise;
}

function fallbackGetScrapablePages(
  pages: MonitoredPageRow[],
): MonitoredPageRow[] {
  return pages;
}

function createSql(neonUrl: string): Sql {
  if (!neonUrl.trim()) {
    throw new Error('Neon connection URL is required.');
  }

  return neon(neonUrl) as Sql;
}

function getEnvString(
  env: Record<string, unknown>,
  key: string,
): string | undefined {
  const rawValue = env[key];

  if (typeof rawValue !== 'string') {
    return undefined;
  }

  const trimmedValue = rawValue.trim();
  return trimmedValue.length > 0 ? trimmedValue : undefined;
}

function resolveScheduledTime(env: Record<string, unknown>): Date {
  const rawValue =
    getEnvString(env, 'CRON_SCHEDULED_AT') ??
    getEnvString(env, 'SCHEDULED_AT') ??
    getEnvString(env, 'SCHEDULED_TIME');

  if (!rawValue) {
    return new Date();
  }

  const timestamp = Number(rawValue);
  const resolvedDate = Number.isFinite(timestamp)
    ? new Date(timestamp)
    : new Date(rawValue);

  return Number.isNaN(resolvedDate.getTime()) ? new Date() : resolvedDate;
}

function isEveryNthUtcDay(date: Date, intervalDays: number): boolean {
  const utcDayNumber = Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
      MS_PER_DAY,
  );

  return utcDayNumber % intervalDays === 0;
}

async function runOrgCronTask(params: {
  executionId: string;
  task: 'metadata_refresh' | 'posts_scrape';
  orgId: string;
  run: () => Promise<CronResult>;
}): Promise<void> {
  try {
    const result = await params.run();
    console.log('[apify-cron] Org task finished.', {
      executionId: params.executionId,
      orgId: params.orgId,
      task: params.task,
      result,
    });
  } catch (error) {
    console.error('[apify-cron] Org task failed.', {
      executionId: params.executionId,
      orgId: params.orgId,
      task: params.task,
      error,
    });
  }
}
