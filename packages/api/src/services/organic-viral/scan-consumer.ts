/**
 * Scan Queue Consumer — processes D1 scan queue jobs
 */

export interface ScanJobResult {
  postsFound: number;
  mediaDownloaded: number;
}

export interface QueueStats {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  cancelled: number;
}

export class ScanConsumer {
  async claimNextJob(d1: D1Database, orgId?: string) {
    const whereClause = orgId
      ? `WHERE status = 'pending' AND org_id = ?`
      : `WHERE status = 'pending'`;
    const params = orgId ? [orgId] : [];

    const job = await d1.prepare(
      `SELECT * FROM organic_viral_scan_queue ${whereClause} ORDER BY priority ASC, created_at ASC LIMIT 1`
    ).bind(...params).first();

    if (!job) return null;

    await d1.prepare(
      `UPDATE organic_viral_scan_queue SET status = 'processing', started_at = datetime('now') WHERE id = ?`
    ).bind(job.id).run();

    return { ...job, status: 'processing' };
  }

  async completeJob(d1: D1Database, jobId: string, results: ScanJobResult) {
    await d1.prepare(
      `UPDATE organic_viral_scan_queue SET status = 'completed', posts_found = ?, media_downloaded = ?, completed_at = datetime('now') WHERE id = ?`
    ).bind(results.postsFound, results.mediaDownloaded, jobId).run();
  }

  async failJob(d1: D1Database, jobId: string, error: string) {
    await d1.prepare(
      `UPDATE organic_viral_scan_queue SET status = 'failed', error = ?, completed_at = datetime('now') WHERE id = ?`
    ).bind(error, jobId).run();
  }

  async getJobStatus(d1: D1Database, jobId: string) {
    return d1.prepare('SELECT * FROM organic_viral_scan_queue WHERE id = ?').bind(jobId).first();
  }

  async getActiveJobs(d1: D1Database, orgId?: string) {
    const query = orgId
      ? `SELECT * FROM organic_viral_scan_queue WHERE org_id = ? AND status IN ('pending', 'processing') ORDER BY created_at DESC`
      : `SELECT * FROM organic_viral_scan_queue WHERE status IN ('pending', 'processing') ORDER BY created_at DESC`;
    const params = orgId ? [orgId] : [];
    const result = await d1.prepare(query).bind(...params).all();
    return result.results || [];
  }

  async cancelJob(d1: D1Database, jobId: string) {
    await d1.prepare(
      `UPDATE organic_viral_scan_queue SET status = 'cancelled', completed_at = datetime('now') WHERE id = ? AND status IN ('pending', 'processing')`
    ).bind(jobId).run();
  }

  async cleanupOldJobs(d1: D1Database, olderThanDays = 30) {
    await d1.prepare(
      `DELETE FROM organic_viral_scan_queue WHERE status = 'completed' AND completed_at < datetime('now', '-' || ? || ' days')`
    ).bind(olderThanDays).run();
  }

  async getQueueStats(d1: D1Database): Promise<QueueStats> {
    const result = await d1.prepare(`
      SELECT
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) as processing,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled
      FROM organic_viral_scan_queue
    `).first();

    return {
      pending: Number(result?.pending) || 0,
      processing: Number(result?.processing) || 0,
      completed: Number(result?.completed) || 0,
      failed: Number(result?.failed) || 0,
      cancelled: Number(result?.cancelled) || 0,
    };
  }
}

export const scanConsumer = new ScanConsumer();
