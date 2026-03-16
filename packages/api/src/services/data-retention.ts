import { neon, NeonQueryFunction } from '@neondatabase/serverless';
import type { R2Bucket } from '@cloudflare/workers-types';

const DEFAULT_POST_RETENTION_DAYS = 180;
const DEFAULT_STAGING_RETENTION_DAYS = 30;
const DEFAULT_COST_TRACKER_RETENTION_DAYS = 90;
const FINISHED_STAGING_STATUSES = ['processed', 'failed'] as const;

type Sql = NeonQueryFunction<false, false>;

interface ArchiveCandidateRow extends Record<string, unknown> {
  id: number | string;
  org_id: string;
  posted_at: string | null;
  scraped_at: string | null;
  created_at: string | null;
}

interface CountRow extends Record<string, unknown> {
  count: number | string | null;
}

export interface DataRetentionResult {
  archivedPosts: number;
  deletedPosts: number;
  cleanedStaging: number;
  cleanedCostTracker: number;
  duration: number;
}

export interface RetentionStats {
  totalPosts: number;
  postsOlderThan180d: number;
  stagingPending: number;
  stagingProcessed: number;
  costTrackerRecords: number;
}

export async function runDataRetention(
  neonUrl: string,
  env: Record<string, unknown>,
): Promise<DataRetentionResult> {
  const startedAt = Date.now();
  const sql = neon(neonUrl) as Sql;
  const r2 = resolveArchiveBucket(env);

  let archivedPosts = 0;
  let deletedPosts = 0;
  let cleanedStaging = 0;
  let cleanedCostTracker = 0;

  try {
    const postsResult = await archiveOldPosts(sql, r2);
    archivedPosts = postsResult.archived;
    deletedPosts = postsResult.deleted;
  } catch (error) {
    console.error('[data-retention] Failed to archive old posts.', error);
  }

  try {
    cleanedStaging = await cleanStagingTable(sql);
  } catch (error) {
    console.error('[data-retention] Failed to clean webhook staging.', error);
  }

  try {
    cleanedCostTracker = await cleanCostTracker(sql);
  } catch (error) {
    console.error('[data-retention] Failed to clean cost tracker.', error);
  }

  return {
    archivedPosts,
    deletedPosts,
    cleanedStaging,
    cleanedCostTracker,
    duration: Date.now() - startedAt,
  };
}

export async function archiveOldPosts(
  sql: Sql,
  r2: R2Bucket | undefined,
  retentionDays = DEFAULT_POST_RETENTION_DAYS,
): Promise<{ archived: number; deleted: number }> {
  try {
    const safeRetentionDays = normalizeRetentionDays(
      retentionDays,
      DEFAULT_POST_RETENTION_DAYS,
    );

    const rows = (await sql(
      `
        SELECT *
        FROM fb_organic_posts
        WHERE COALESCE(posted_at, scraped_at, created_at) < NOW() - ($1::int * INTERVAL '1 day')
        ORDER BY org_id ASC, COALESCE(posted_at, scraped_at, created_at) ASC, id ASC
      `,
      [safeRetentionDays],
    )) as ArchiveCandidateRow[];

    if (rows.length === 0) {
      return { archived: 0, deleted: 0 };
    }

    let archivedIds: number[] = [];

    if (r2) {
      const groupedRows = groupArchiveRows(rows);

      for (const [key, group] of groupedRows.entries()) {
        try {
          await r2.put(
            key,
            JSON.stringify({
              archivedAt: new Date().toISOString(),
              retentionDays: safeRetentionDays,
              postCount: group.length,
              posts: group,
            }),
            {
              httpMetadata: {
                contentType: 'application/json',
              },
            },
          );

          archivedIds.push(...group.map((row) => toIdNumber(row.id)));
        } catch (error) {
          console.error(`[data-retention] Failed to archive posts to R2 for key ${key}.`, error);
        }
      }
    } else {
      archivedIds = rows.map((row) => toIdNumber(row.id));
    }

    if (archivedIds.length === 0) {
      return { archived: 0, deleted: 0 };
    }

    const deletedRows = await sql(
      `
        DELETE FROM fb_organic_posts
        WHERE id = ANY($1::bigint[])
        RETURNING id
      `,
      [archivedIds],
    );

    return {
      archived: r2 ? archivedIds.length : 0,
      deleted: deletedRows.length,
    };
  } catch (error) {
    console.error('[data-retention] archiveOldPosts failed.', error);
    return { archived: 0, deleted: 0 };
  }
}

export async function cleanStagingTable(
  sql: Sql,
  retentionDays = DEFAULT_STAGING_RETENTION_DAYS,
): Promise<number> {
  try {
    const safeRetentionDays = normalizeRetentionDays(
      retentionDays,
      DEFAULT_STAGING_RETENTION_DAYS,
    );

    const rows = await sql(
      `
        DELETE FROM apify_webhook_staging
        WHERE status = ANY($1::text[])
          AND created_at < NOW() - ($2::int * INTERVAL '1 day')
        RETURNING id
      `,
      [Array.from(FINISHED_STAGING_STATUSES), safeRetentionDays],
    );

    return rows.length;
  } catch (error) {
    console.error('[data-retention] cleanStagingTable failed.', error);
    return 0;
  }
}

export async function cleanCostTracker(
  sql: Sql,
  retentionDays = DEFAULT_COST_TRACKER_RETENTION_DAYS,
): Promise<number> {
  try {
    const safeRetentionDays = normalizeRetentionDays(
      retentionDays,
      DEFAULT_COST_TRACKER_RETENTION_DAYS,
    );

    const rows = await sql(
      `
        DELETE FROM apify_cost_tracker
        WHERE created_at < NOW() - ($1::int * INTERVAL '1 day')
        RETURNING id
      `,
      [safeRetentionDays],
    );

    return rows.length;
  } catch (error) {
    console.error('[data-retention] cleanCostTracker failed.', error);
    return 0;
  }
}

export async function getRetentionStats(sql: Sql): Promise<RetentionStats> {
  try {
    const [
      totalPostsRows,
      oldPostsRows,
      pendingRows,
      processedRows,
      costTrackerRows,
    ] = await Promise.all([
      sql`SELECT COUNT(*) AS count FROM fb_organic_posts`,
      sql(
        `
          SELECT COUNT(*) AS count
          FROM fb_organic_posts
          WHERE COALESCE(posted_at, scraped_at, created_at) < NOW() - ($1::int * INTERVAL '1 day')
        `,
        [DEFAULT_POST_RETENTION_DAYS],
      ),
      sql`SELECT COUNT(*) AS count FROM apify_webhook_staging WHERE status = ${'pending'}`,
      sql(
        `
          SELECT COUNT(*) AS count
          FROM apify_webhook_staging
          WHERE status = ANY($1::text[])
        `,
        [Array.from(FINISHED_STAGING_STATUSES)],
      ),
      sql`SELECT COUNT(*) AS count FROM apify_cost_tracker`,
    ]);

    return {
      totalPosts: readCount(totalPostsRows[0] as CountRow | undefined),
      postsOlderThan180d: readCount(oldPostsRows[0] as CountRow | undefined),
      stagingPending: readCount(pendingRows[0] as CountRow | undefined),
      stagingProcessed: readCount(processedRows[0] as CountRow | undefined),
      costTrackerRecords: readCount(costTrackerRows[0] as CountRow | undefined),
    };
  } catch (error) {
    console.error('[data-retention] getRetentionStats failed.', error);
    return {
      totalPosts: 0,
      postsOlderThan180d: 0,
      stagingPending: 0,
      stagingProcessed: 0,
      costTrackerRecords: 0,
    };
  }
}

function resolveArchiveBucket(env: Record<string, unknown>): R2Bucket | undefined {
  const candidates = [
    env['DATA_RETENTION_ARCHIVE'],
    env['DATA_RETENTION_ARCHIVE_BUCKET'],
    env['R2_BUCKET'],
    env['SYNTHETICA_ASSETS'],
  ];

  for (const candidate of candidates) {
    if (isR2Bucket(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

function isR2Bucket(value: unknown): value is R2Bucket {
  return (
    typeof value === 'object' &&
    value !== null &&
    'put' in value &&
    typeof value.put === 'function' &&
    'get' in value &&
    typeof value.get === 'function' &&
    'delete' in value &&
    typeof value.delete === 'function'
  );
}

function normalizeRetentionDays(value: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  const normalized = Math.trunc(value);
  return normalized > 0 ? normalized : fallback;
}

function groupArchiveRows(
  rows: ArchiveCandidateRow[],
): Map<string, ArchiveCandidateRow[]> {
  const groupedRows = new Map<string, ArchiveCandidateRow[]>();

  for (const row of rows) {
    const archiveDate = resolveArchiveDate(row);
    const year = archiveDate.getUTCFullYear();
    const month = String(archiveDate.getUTCMonth() + 1).padStart(2, '0');
    const date = archiveDate.toISOString().slice(0, 10);
    const key = `archive/posts/${year}/${month}/${row.org_id}-${date}.json`;
    const existingGroup = groupedRows.get(key);

    if (existingGroup) {
      existingGroup.push(row);
      continue;
    }

    groupedRows.set(key, [row]);
  }

  return groupedRows;
}

function resolveArchiveDate(row: ArchiveCandidateRow): Date {
  const rawValue = row.posted_at ?? row.scraped_at ?? row.created_at;
  const date = rawValue ? new Date(rawValue) : new Date();

  if (Number.isNaN(date.getTime())) {
    return new Date();
  }

  return date;
}

function toIdNumber(value: number | string): number {
  const id = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(id)) {
    throw new Error(`Invalid post id for archival: ${String(value)}`);
  }

  return id;
}

function readCount(row: CountRow | undefined): number {
  const value = row?.count;

  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}
