import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

const POST_TTL_DAYS = 180;
const SCAN_ARCHIVE_DAYS = 90;
const MAX_POSTS_PER_PAGE = 200;

/**
 * Delete organic posts older than TTL_DAYS.
 * Returns count of deleted posts.
 */
export async function cleanupExpiredPosts(
  sql: NeonQueryFunction<false, false>,
  orgId?: string,
): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - POST_TTL_DAYS);
  const cutoff = cutoffDate.toISOString();

  console.log('[organic-viral] Cleaning up posts older than', cutoff, 'for org', orgId ?? 'all');

  const result = orgId
    ? await sql`
        DELETE FROM fb_organic_posts
        WHERE posted_at < ${cutoff}
        AND org_id = ${orgId}
        RETURNING id
      `
    : await sql`
        DELETE FROM fb_organic_posts
        WHERE posted_at < ${cutoff}
        RETURNING id
      `;

  console.log('[organic-viral] Cleaned up', result.length, 'expired posts');
  return result.length;
}

/**
 * Delete old completed/failed scan records.
 * Keeps the most recent scans per org.
 */
export async function cleanupOldScans(
  sql: NeonQueryFunction<false, false>,
  orgId?: string,
): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - SCAN_ARCHIVE_DAYS);
  const cutoff = cutoffDate.toISOString();

  console.log('[organic-viral] Archiving scans older than', cutoff, 'for org', orgId ?? 'all');

  const result = orgId
    ? await sql`
        DELETE FROM organic_viral_scans
        WHERE created_at < ${cutoff}
        AND status IN (${'completed'}, ${'failed'})
        AND org_id = ${orgId}
        RETURNING id
      `
    : await sql`
        DELETE FROM organic_viral_scans
        WHERE created_at < ${cutoff}
        AND status IN (${'completed'}, ${'failed'})
        RETURNING id
      `;

  console.log('[organic-viral] Archived', result.length, 'old scans');
  return result.length;
}

/**
 * Enforce per-page post cap — keep only the most recent MAX_POSTS_PER_PAGE posts.
 */
export async function enforcePostCap(
  sql: NeonQueryFunction<false, false>,
  orgId?: string,
): Promise<number> {
  console.log('[organic-viral] Enforcing post cap of', MAX_POSTS_PER_PAGE, 'per page for org', orgId ?? 'all');

  const overflowPages = orgId
    ? await sql`
        SELECT page_id, COUNT(*) as post_count
        FROM fb_organic_posts
        WHERE org_id = ${orgId}
        GROUP BY page_id
        HAVING COUNT(*) > ${MAX_POSTS_PER_PAGE}
      `
    : await sql`
        SELECT page_id, COUNT(*) as post_count
        FROM fb_organic_posts
        GROUP BY page_id
        HAVING COUNT(*) > ${MAX_POSTS_PER_PAGE}
      `;

  let totalDeleted = 0;

  for (const row of overflowPages) {
    const pageId = String(row['page_id']);
    const excess = Number(row['post_count']) - MAX_POSTS_PER_PAGE;

    const deleted = orgId
      ? await sql`
          DELETE FROM fb_organic_posts
          WHERE id IN (
            SELECT id FROM fb_organic_posts
            WHERE page_id = ${pageId}
            AND org_id = ${orgId}
            ORDER BY posted_at ASC NULLS FIRST
            LIMIT ${excess}
          )
          AND org_id = ${orgId}
          RETURNING id
        `
      : await sql`
          DELETE FROM fb_organic_posts
          WHERE id IN (
            SELECT id FROM fb_organic_posts
            WHERE page_id = ${pageId}
            ORDER BY posted_at ASC NULLS FIRST
            LIMIT ${excess}
          )
          RETURNING id
        `;

    totalDeleted += deleted.length;
    console.log('[organic-viral] Trimmed', deleted.length, 'excess posts for page', pageId);
  }

  return totalDeleted;
}

/**
 * Run all cleanup tasks. Call from scheduled handler or manual trigger.
 */
export async function runFullCleanup(neonUrl: string, orgId?: string): Promise<{
  expiredPosts: number;
  oldScans: number;
  cappedPosts: number;
}> {
  const sql = neon(neonUrl) as NeonQueryFunction<false, false>;

  const expiredPosts = await cleanupExpiredPosts(sql, orgId);
  const oldScans = await cleanupOldScans(sql, orgId);
  const cappedPosts = await enforcePostCap(sql, orgId);

  console.log('[organic-viral] Full cleanup complete', {
    expiredPosts,
    oldScans,
    cappedPosts,
  });

  return { expiredPosts, oldScans, cappedPosts };
}
