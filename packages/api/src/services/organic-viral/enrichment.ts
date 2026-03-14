/**
 * Enrichment Service — orchestrates post enrichment lifecycle
 */

// @ts-ignore — pg types not bundled for CF Workers
import pg from 'pg';

export interface EnrichmentMediaData {
  mediaType: string;
  mediaUrl?: string;
  r2VideoKey?: string;
  r2OriginalKey?: string;
  mediaWidth?: number;
  mediaHeight?: number;
}

export interface EnrichmentStats {
  total: number;
  pending: number;
  processing: number;
  enriched: number;
  failed: number;
}

export class EnrichmentService {
  async getPostsNeedingEnrichment(pool: pg.Pool, orgId: string, limit = 50) {
    const result = await pool.query(
      `SELECT id, post_url, post_type, page_id, enrichment_status
       FROM fb_organic_posts
       WHERE org_id = $1 AND (enrichment_status = 'pending' OR enrichment_status = 'stub' OR enrichment_status IS NULL)
       ORDER BY created_at ASC LIMIT $2`,
      [orgId, limit]
    );
    return result.rows;
  }

  async markEnrichmentStarted(pool: pg.Pool, postIds: string[]) {
    if (!postIds.length) return;
    const placeholders = postIds.map((_, i) => `$${i + 1}`).join(',');
    await pool.query(
      `UPDATE fb_organic_posts SET enrichment_status = 'processing', updated_at = NOW()
       WHERE id IN (${placeholders})`,
      postIds
    );
  }

  async markEnrichmentComplete(pool: pg.Pool, postId: string, data: EnrichmentMediaData) {
    await pool.query(
      `UPDATE fb_organic_posts SET
        enrichment_status = 'enriched',
        enriched_at = NOW(),
        media_type = $2,
        media_url = $3,
        r2_video_key = $4,
        r2_original_key = $5,
        media_width = $6,
        media_height = $7,
        updated_at = NOW()
       WHERE id = $1`,
      [postId, data.mediaType, data.mediaUrl || null, data.r2VideoKey || null,
       data.r2OriginalKey || null, data.mediaWidth || null, data.mediaHeight || null]
    );
  }

  async markEnrichmentFailed(pool: pg.Pool, postId: string, error: string) {
    await pool.query(
      `UPDATE fb_organic_posts SET enrichment_status = 'failed', updated_at = NOW()
       WHERE id = $1`,
      [postId]
    );
  }

  async getEnrichmentStats(pool: pg.Pool, orgId: string): Promise<EnrichmentStats> {
    const result = await pool.query(
      `SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE enrichment_status = 'pending' OR enrichment_status IS NULL)::int AS pending,
        COUNT(*) FILTER (WHERE enrichment_status = 'processing')::int AS processing,
        COUNT(*) FILTER (WHERE enrichment_status = 'enriched')::int AS enriched,
        COUNT(*) FILTER (WHERE enrichment_status = 'failed')::int AS failed
       FROM fb_organic_posts WHERE org_id = $1`,
      [orgId]
    );
    return result.rows[0] || { total: 0, pending: 0, processing: 0, enriched: 0, failed: 0 };
  }

  async retryFailedEnrichments(pool: pg.Pool, orgId: string, maxRetries = 100): Promise<number> {
    const result = await pool.query(
      `UPDATE fb_organic_posts SET enrichment_status = 'pending', updated_at = NOW()
       WHERE org_id = $1 AND enrichment_status = 'failed'
       RETURNING id`,
      [orgId]
    );
    return result.rowCount || 0;
  }
}

export const enrichmentService = new EnrichmentService();
