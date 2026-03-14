/**
 * Crawl Manager — Server-side crawl job tracking and progress
 * 
 * Manages crawl state in D1 for the reel chain crawler system.
 * Each page gets a crawl job that tracks:
 * - Instances used, reels found, phase, errors
 * - Progress percentage and ETA
 */

import type { HonoEnv } from '../../types';
import { generateId } from '@synthetica/shared';

export interface CrawlJob {
  id: string;
  orgId: string;
  pageId: string;
  pageName: string;
  pageUrl: string;
  status: 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
  phase: 'discovery' | 'chain' | 'posts' | 'done';
  reelsFound: number;
  reelsTarget: number;
  instancesUsed: number;
  consecutiveEmpty: number;
  lastReelUrl: string | null;
  error: string | null;
  proxyEndpoint: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrawlProgress {
  jobId: string;
  percentage: number;
  reelsFound: number;
  reelsTarget: number;
  instancesUsed: number;
  phase: string;
  status: string;
  eta: string | null;
}

// ============================================================
// D1 Schema (must be created via migration)
// ============================================================
// CREATE TABLE IF NOT EXISTS organic_viral_crawl_jobs (
//   id TEXT PRIMARY KEY,
//   org_id TEXT NOT NULL,
//   page_id TEXT NOT NULL,
//   page_name TEXT,
//   page_url TEXT,
//   status TEXT DEFAULT 'queued',
//   phase TEXT DEFAULT 'discovery',
//   reels_found INTEGER DEFAULT 0,
//   reels_target INTEGER DEFAULT 200,
//   instances_used INTEGER DEFAULT 0,
//   consecutive_empty INTEGER DEFAULT 0,
//   last_reel_url TEXT,
//   error TEXT,
//   proxy_endpoint TEXT,
//   started_at TEXT,
//   completed_at TEXT,
//   created_at TEXT DEFAULT (datetime('now')),
//   updated_at TEXT DEFAULT (datetime('now'))
// );

export class CrawlManager {
  async createJob(
    d1: D1Database,
    opts: {
      orgId: string;
      pageId: string;
      pageName: string;
      pageUrl: string;
      reelsTarget?: number;
      proxyEndpoint?: string;
    }
  ): Promise<string> {
    const id = generateId();
    await d1.prepare(`
      INSERT INTO organic_viral_crawl_jobs 
        (id, org_id, page_id, page_name, page_url, status, phase, reels_target, proxy_endpoint)
      VALUES (?, ?, ?, ?, ?, 'queued', 'discovery', ?, ?)
    `).bind(
      id, opts.orgId, opts.pageId, opts.pageName, opts.pageUrl,
      opts.reelsTarget || 200, opts.proxyEndpoint || null
    ).run();
    return id;
  }

  async startJob(d1: D1Database, jobId: string) {
    await d1.prepare(`
      UPDATE organic_viral_crawl_jobs 
      SET status = 'running', started_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).bind(jobId).run();
  }

  async updateProgress(
    d1: D1Database,
    jobId: string,
    update: {
      reelsFound?: number;
      instancesUsed?: number;
      phase?: string;
      lastReelUrl?: string;
      consecutiveEmpty?: number;
    }
  ) {
    const sets: string[] = ['updated_at = datetime(\'now\')'];
    const values: (string | number)[] = [];

    if (update.reelsFound !== undefined) {
      sets.push('reels_found = ?');
      values.push(update.reelsFound);
    }
    if (update.instancesUsed !== undefined) {
      sets.push('instances_used = ?');
      values.push(update.instancesUsed);
    }
    if (update.phase) {
      sets.push('phase = ?');
      values.push(update.phase);
    }
    if (update.lastReelUrl) {
      sets.push('last_reel_url = ?');
      values.push(update.lastReelUrl);
    }
    if (update.consecutiveEmpty !== undefined) {
      sets.push('consecutive_empty = ?');
      values.push(update.consecutiveEmpty);
    }

    values.push(jobId);
    await d1.prepare(
      `UPDATE organic_viral_crawl_jobs SET ${sets.join(', ')} WHERE id = ?`
    ).bind(...values).run();
  }

  async completeJob(d1: D1Database, jobId: string, reelsFound: number) {
    await d1.prepare(`
      UPDATE organic_viral_crawl_jobs 
      SET status = 'completed', phase = 'done', reels_found = ?,
          completed_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).bind(reelsFound, jobId).run();
  }

  async failJob(d1: D1Database, jobId: string, error: string) {
    await d1.prepare(`
      UPDATE organic_viral_crawl_jobs 
      SET status = 'failed', error = ?, completed_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).bind(error, jobId).run();
  }

  async cancelJob(d1: D1Database, jobId: string) {
    await d1.prepare(`
      UPDATE organic_viral_crawl_jobs 
      SET status = 'cancelled', completed_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ? AND status IN ('queued', 'running', 'paused')
    `).bind(jobId).run();
  }

  async getJob(d1: D1Database, jobId: string): Promise<CrawlJob | null> {
    const row = await d1.prepare(
      'SELECT * FROM organic_viral_crawl_jobs WHERE id = ?'
    ).bind(jobId).first();
    return row ? this.mapRow(row) : null;
  }

  async getActiveJobs(d1: D1Database, orgId: string): Promise<CrawlJob[]> {
    const result = await d1.prepare(`
      SELECT * FROM organic_viral_crawl_jobs 
      WHERE org_id = ? AND status IN ('queued', 'running', 'paused')
      ORDER BY created_at DESC
    `).bind(orgId).all();
    return (result.results || []).map(r => this.mapRow(r));
  }

  async getAllJobs(d1: D1Database, orgId: string, limit = 20): Promise<CrawlJob[]> {
    const result = await d1.prepare(`
      SELECT * FROM organic_viral_crawl_jobs 
      WHERE org_id = ? 
      ORDER BY created_at DESC LIMIT ?
    `).bind(orgId, limit).all();
    return (result.results || []).map(r => this.mapRow(r));
  }

  async getProgress(d1: D1Database, jobId: string): Promise<CrawlProgress | null> {
    const job = await this.getJob(d1, jobId);
    if (!job) return null;

    const percentage = job.reelsTarget > 0 
      ? Math.min(100, Math.round((job.reelsFound / job.reelsTarget) * 100))
      : 0;

    // Estimate ETA based on rate
    let eta: string | null = null;
    if (job.status === 'running' && job.instancesUsed > 0 && job.startedAt) {
      const elapsed = Date.now() - new Date(job.startedAt).getTime();
      const reelsPerMs = job.reelsFound / elapsed;
      if (reelsPerMs > 0) {
        const remaining = job.reelsTarget - job.reelsFound;
        const msRemaining = remaining / reelsPerMs;
        const minRemaining = Math.round(msRemaining / 60000);
        eta = `~${minRemaining} min`;
      }
    }

    return {
      jobId: job.id,
      percentage,
      reelsFound: job.reelsFound,
      reelsTarget: job.reelsTarget,
      instancesUsed: job.instancesUsed,
      phase: job.phase,
      status: job.status,
      eta,
    };
  }

  private mapRow(row: Record<string, unknown>): CrawlJob {
    return {
      id: String(row.id),
      orgId: String(row.org_id),
      pageId: String(row.page_id),
      pageName: String(row.page_name || ''),
      pageUrl: String(row.page_url || ''),
      status: String(row.status) as CrawlJob['status'],
      phase: String(row.phase) as CrawlJob['phase'],
      reelsFound: Number(row.reels_found) || 0,
      reelsTarget: Number(row.reels_target) || 200,
      instancesUsed: Number(row.instances_used) || 0,
      consecutiveEmpty: Number(row.consecutive_empty) || 0,
      lastReelUrl: row.last_reel_url ? String(row.last_reel_url) : null,
      error: row.error ? String(row.error) : null,
      proxyEndpoint: row.proxy_endpoint ? String(row.proxy_endpoint) : null,
      startedAt: row.started_at ? String(row.started_at) : null,
      completedAt: row.completed_at ? String(row.completed_at) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }
}

export const crawlManager = new CrawlManager();
