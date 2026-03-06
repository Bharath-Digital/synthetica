/**
 * CISE Job Queue
 *
 * Manages long-running scraping + extraction jobs with
 * progress tracking, timeout handling, and webhook callbacks.
 */

import type { D1Database } from '@cloudflare/workers-types';

/**
 * Job status states
 */
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed';

/**
 * Job progress tracking
 */
export interface JobProgress {
  totalSources: number;
  scraped: number;
  extracted: number;
  packed: number;
}

/**
 * CISE job record
 */
export interface CISEJob {
  id: string;
  orgId: string;
  category: string;
  geo: string;
  platforms: string[];
  status: JobStatus;
  progress: JobProgress;
  resultPackId: string | null;
  webhookUrl: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
}

/**
 * Input for creating a new job
 */
export interface CreateJobInput {
  orgId: string;
  category: string;
  geo: string;
  platforms?: string[];
  webhookUrl?: string;
}

/**
 * Job update input
 */
export interface UpdateJobInput {
  status?: JobStatus;
  progress?: Partial<JobProgress>;
  resultPackId?: string;
  error?: string;
}

/**
 * List jobs filter options
 */
export interface ListJobsFilter {
  orgId: string;
  status?: JobStatus;
  category?: string;
  limit?: number;
  offset?: number;
}

/** Default platforms for CISE scraping */
const DEFAULT_PLATFORMS = ['amazon', 'flipkart', 'reddit', 'youtube'];

/** Job timeout threshold in milliseconds (30 minutes) */
const JOB_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * CISE Job Queue Manager
 *
 * Manages job lifecycle, progress tracking, and webhook notifications
 * for long-running CISE scraping and extraction operations.
 */
export class CISEJobQueue {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  /**
   * Create a new CISE job
   */
  async createJob(input: CreateJobInput): Promise<CISEJob> {
    const id = this.generateJobId();
    const now = new Date().toISOString();
    const platforms = input.platforms || DEFAULT_PLATFORMS;

    const job: CISEJob = {
      id,
      orgId: input.orgId,
      category: input.category,
      geo: input.geo,
      platforms,
      status: 'queued',
      progress: {
        totalSources: 0,
        scraped: 0,
        extracted: 0,
        packed: 0,
      },
      resultPackId: null,
      webhookUrl: input.webhookUrl || null,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      completedAt: null,
      error: null,
    };

    await this.db
      .prepare(
        `INSERT INTO cise_jobs (
          id, org_id, category, geo, platforms, status, progress,
          result_pack_id, webhook_url, created_at, updated_at,
          started_at, completed_at, error
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        job.id,
        job.orgId,
        job.category,
        job.geo,
        JSON.stringify(job.platforms),
        job.status,
        JSON.stringify(job.progress),
        job.resultPackId,
        job.webhookUrl,
        job.createdAt,
        job.updatedAt,
        job.startedAt,
        job.completedAt,
        job.error
      )
      .run();

    return job;
  }

  /**
   * Get a job by ID
   */
  async getJob(jobId: string, orgId: string): Promise<CISEJob | null> {
    const result = await this.db
      .prepare(
        `SELECT * FROM cise_jobs WHERE id = ? AND org_id = ?`
      )
      .bind(jobId, orgId)
      .first<CISEJobRow>();

    if (!result) return null;

    return this.mapRowToJob(result);
  }

  /**
   * List jobs for an organization
   */
  async listJobs(filter: ListJobsFilter): Promise<{ jobs: CISEJob[]; total: number }> {
    const conditions: string[] = ['org_id = ?'];
    const params: (string | number)[] = [filter.orgId];

    if (filter.status) {
      conditions.push('status = ?');
      params.push(filter.status);
    }

    if (filter.category) {
      conditions.push('category = ?');
      params.push(filter.category);
    }

    const whereClause = conditions.join(' AND ');
    const limit = Math.min(filter.limit || 20, 100);
    const offset = filter.offset || 0;

    // Get total count
    const countResult = await this.db
      .prepare(`SELECT COUNT(*) as count FROM cise_jobs WHERE ${whereClause}`)
      .bind(...params)
      .first<{ count: number }>();

    const total = countResult?.count || 0;

    // Get jobs
    const results = await this.db
      .prepare(
        `SELECT * FROM cise_jobs WHERE ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`
      )
      .bind(...params, limit, offset)
      .all<CISEJobRow>();

    const jobs = results.results.map(row => this.mapRowToJob(row));

    return { jobs, total };
  }

  /**
   * Update a job
   */
  async updateJob(jobId: string, orgId: string, input: UpdateJobInput): Promise<CISEJob | null> {
    const job = await this.getJob(jobId, orgId);
    if (!job) return null;

    const now = new Date().toISOString();
    const updates: string[] = ['updated_at = ?'];
    const params: (string | null)[] = [now];

    if (input.status) {
      updates.push('status = ?');
      params.push(input.status);

      // Set started_at when moving to running
      if (input.status === 'running' && !job.startedAt) {
        updates.push('started_at = ?');
        params.push(now);
      }

      // Set completed_at when finishing
      if (input.status === 'completed' || input.status === 'failed') {
        updates.push('completed_at = ?');
        params.push(now);
      }
    }

    if (input.progress) {
      const newProgress = { ...job.progress, ...input.progress };
      updates.push('progress = ?');
      params.push(JSON.stringify(newProgress));
    }

    if (input.resultPackId !== undefined) {
      updates.push('result_pack_id = ?');
      params.push(input.resultPackId);
    }

    if (input.error !== undefined) {
      updates.push('error = ?');
      params.push(input.error);
    }

    params.push(jobId, orgId);

    await this.db
      .prepare(
        `UPDATE cise_jobs SET ${updates.join(', ')} WHERE id = ? AND org_id = ?`
      )
      .bind(...params)
      .run();

    // Fetch updated job
    const updatedJob = await this.getJob(jobId, orgId);

    // Send webhook if job completed or failed
    if (updatedJob && (input.status === 'completed' || input.status === 'failed')) {
      await this.sendWebhook(updatedJob);
    }

    return updatedJob;
  }

  /**
   * Start a job (mark as running)
   */
  async startJob(jobId: string, orgId: string, totalSources: number): Promise<CISEJob | null> {
    return this.updateJob(jobId, orgId, {
      status: 'running',
      progress: { totalSources },
    });
  }

  /**
   * Update job progress
   */
  async updateProgress(
    jobId: string,
    orgId: string,
    progress: Partial<JobProgress>
  ): Promise<CISEJob | null> {
    return this.updateJob(jobId, orgId, { progress });
  }

  /**
   * Complete a job successfully
   */
  async completeJob(jobId: string, orgId: string, resultPackId: string): Promise<CISEJob | null> {
    const job = await this.getJob(jobId, orgId);
    if (!job) return null;

    return this.updateJob(jobId, orgId, {
      status: 'completed',
      resultPackId,
      progress: {
        packed: 1,
      },
    });
  }

  /**
   * Fail a job
   */
  async failJob(jobId: string, orgId: string, error: string): Promise<CISEJob | null> {
    return this.updateJob(jobId, orgId, {
      status: 'failed',
      error,
    });
  }

  /**
   * Mark stale jobs as failed
   *
   * Jobs that have been running for more than 30 minutes
   * are considered stale and marked as failed.
   */
  async markStaleJobsAsFailed(): Promise<number> {
    const cutoffTime = new Date(Date.now() - JOB_TIMEOUT_MS).toISOString();

    const result = await this.db
      .prepare(
        `UPDATE cise_jobs
         SET status = 'failed',
             error = 'Job timed out after 30 minutes',
             completed_at = ?,
             updated_at = ?
         WHERE status = 'running'
         AND started_at < ?`
      )
      .bind(
        new Date().toISOString(),
        new Date().toISOString(),
        cutoffTime
      )
      .run();

    return result.meta.changes || 0;
  }

  /**
   * Get queued jobs ready to process
   */
  async getQueuedJobs(limit: number = 10): Promise<CISEJob[]> {
    const results = await this.db
      .prepare(
        `SELECT * FROM cise_jobs
         WHERE status = 'queued'
         ORDER BY created_at ASC
         LIMIT ?`
      )
      .bind(limit)
      .all<CISEJobRow>();

    return results.results.map(row => this.mapRowToJob(row));
  }

  /**
   * Delete old completed/failed jobs
   */
  async cleanupOldJobs(daysOld: number = 30): Promise<number> {
    const cutoffTime = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000).toISOString();

    const result = await this.db
      .prepare(
        `DELETE FROM cise_jobs
         WHERE status IN ('completed', 'failed')
         AND completed_at < ?`
      )
      .bind(cutoffTime)
      .run();

    return result.meta.changes || 0;
  }

  /**
   * Send webhook notification for job completion
   */
  private async sendWebhook(job: CISEJob): Promise<void> {
    if (!job.webhookUrl) return;

    try {
      await fetch(job.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          event: job.status === 'completed' ? 'job.completed' : 'job.failed',
          jobId: job.id,
          category: job.category,
          geo: job.geo,
          status: job.status,
          resultPackId: job.resultPackId,
          error: job.error,
          completedAt: job.completedAt,
        }),
      });
    } catch (err) {
      console.error(`Failed to send webhook for job ${job.id}:`, err);
    }
  }

  /**
   * Generate unique job ID
   */
  private generateJobId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 9);
    return `cise_job_${timestamp}_${random}`;
  }

  /**
   * Map database row to CISEJob
   */
  private mapRowToJob(row: CISEJobRow): CISEJob {
    return {
      id: row.id,
      orgId: row.org_id,
      category: row.category,
      geo: row.geo,
      platforms: JSON.parse(row.platforms),
      status: row.status as JobStatus,
      progress: JSON.parse(row.progress),
      resultPackId: row.result_pack_id,
      webhookUrl: row.webhook_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      error: row.error,
    };
  }
}

/**
 * Database row type for CISE jobs
 */
interface CISEJobRow {
  id: string;
  org_id: string;
  category: string;
  geo: string;
  platforms: string;
  status: string;
  progress: string;
  result_pack_id: string | null;
  webhook_url: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  error: string | null;
}
