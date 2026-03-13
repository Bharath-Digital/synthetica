import type { NeonQueryFunction } from '@neondatabase/serverless';

const MAX_CONSECUTIVE_FAILURES = 3;
const RETRY_BACKOFF_MINUTES = [5, 30, 120];

export interface PageStatusUpdate {
  pageId: string;
  previousStatus: string;
  newStatus: string;
  reason: string;
  errorCount: number;
}

function getRecordValue<T>(
  row: Record<string, unknown>,
  key: string,
  fallback: T
): T {
  return (row[key] as T | undefined) ?? fallback;
}

/**
 * Record a scrape failure for a page.
 * After MAX_CONSECUTIVE_FAILURES, auto-pauses the page.
 */
export async function recordPageFailure(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
  error: string,
): Promise<PageStatusUpdate> {
  const rows = await sql`
    SELECT id, status, error_count FROM monitored_fb_pages WHERE id = ${pageId}
  `;

  if (rows.length === 0) {
    throw new Error(`Page ${pageId} not found`);
  }

  const page = rows[0] as Record<string, unknown>;
  const currentErrorCount = getRecordValue(page, 'error_count', 0);
  const newErrorCount = currentErrorCount + 1;
  const previousStatus = getRecordValue(page, 'status', 'active');

  let newStatus = previousStatus;
  let reason = `Scrape failed: ${error}`;

  if (newErrorCount >= MAX_CONSECUTIVE_FAILURES) {
    newStatus = 'error';
    reason = `Auto-paused after ${newErrorCount} consecutive failures. Last error: ${error}`;
  }

  await sql`
    UPDATE monitored_fb_pages
    SET error_count = ${newErrorCount},
        status = ${newStatus},
        updated_at = NOW()
    WHERE id = ${pageId}
  `;

  console.log('[organic-viral] Page failure recorded', {
    pageId,
    errorCount: newErrorCount,
    status: newStatus,
  });

  return {
    pageId,
    previousStatus,
    newStatus,
    reason,
    errorCount: newErrorCount,
  };
}

/**
 * Record a successful scrape and reset error count.
 */
export async function recordPageSuccess(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
): Promise<void> {
  await sql`
    UPDATE monitored_fb_pages
    SET error_count = 0,
        status = ${'active'},
        updated_at = NOW()
    WHERE id = ${pageId}
  `;
}

/**
 * Reactivate a paused or error page.
 */
export async function reactivatePage(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
): Promise<PageStatusUpdate> {
  const rows = await sql`
    SELECT id, status, error_count FROM monitored_fb_pages WHERE id = ${pageId}
  `;

  if (rows.length === 0) {
    throw new Error(`Page ${pageId} not found`);
  }

  const page = rows[0] as Record<string, unknown>;
  const previousStatus = getRecordValue(page, 'status', 'unknown');

  await sql`
    UPDATE monitored_fb_pages
    SET status = ${'active'},
        error_count = 0,
        updated_at = NOW()
    WHERE id = ${pageId}
  `;

  return {
    pageId,
    previousStatus,
    newStatus: 'active',
    reason: 'Manually reactivated',
    errorCount: 0,
  };
}

/**
 * Get pages in error state that have waited long enough to retry.
 */
export async function getRetryablePages(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
): Promise<Array<{ id: string; pageUrl: string; errorCount: number }>> {
  const now = new Date();

  const rows = await sql`
    SELECT id, page_url, error_count, updated_at
    FROM monitored_fb_pages
    WHERE org_id = ${orgId}
      AND status = ${'error'}
  `;

  return rows
    .filter((row) => {
      const record = row as Record<string, unknown>;
      const errorCount = getRecordValue(record, 'error_count', 0);
      const updatedAt = getRecordValue(record, 'updated_at', '');

      const backoffIndex = Math.min(
        Math.max(errorCount - 1, 0),
        RETRY_BACKOFF_MINUTES.length - 1
      );
      const backoffMinutes = RETRY_BACKOFF_MINUTES[backoffIndex] ?? 120;
      const retryAfter = new Date(updatedAt);
      retryAfter.setMinutes(retryAfter.getMinutes() + backoffMinutes);

      return now >= retryAfter;
    })
    .map((row) => {
      const record = row as Record<string, unknown>;
      return {
        id: getRecordValue(record, 'id', ''),
        pageUrl: getRecordValue(record, 'page_url', ''),
        errorCount: getRecordValue(record, 'error_count', 0),
      };
    });
}
