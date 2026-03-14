#!/usr/bin/env node
/**
 * Crawl Orchestrator — Manages crawling across multiple FB pages
 * 
 * Reads monitored pages from DB, generates crawl tasks for each,
 * tracks progress, and reports status.
 * 
 * Usage:
 *   node scripts/crawl-orchestrator.mjs --action queue-all
 *   node scripts/crawl-orchestrator.mjs --action status
 *   node scripts/crawl-orchestrator.mjs --action generate-tasks
 *   node scripts/crawl-orchestrator.mjs --action results --page-id <id>
 */

import pg from '../node_modules/.pnpm/pg@8.20.0/node_modules/pg/lib/index.js';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const args = process.argv.slice(2);
const getArg = (name) => {
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
};
const log = (msg) => process.stderr.write(`[crawl-orchestrator] ${msg}\n`);

const action = getArg('--action') || 'status';
const orgId = getArg('--org-id') || '05d9d7b1-b4d4-4b5a-a084-a0480568b7a6';
const maxReels = parseInt(getArg('--max-reels') || '200');
const proxyEndpoint = getArg('--proxy') || '';
const dbUrl = getArg('--db-url') || process.env.NEON_DATABASE_URL || process.env.DATABASE_URL
  || (() => { console.error('Error: NEON_DATABASE_URL or DATABASE_URL env var required'); process.exit(1); })();

const SCRIPTS_DIR = new URL('.', import.meta.url).pathname;
const STATE_DIR = '/tmp';

async function getMonitoredPages(pool) {
  const result = await pool.query(
    `SELECT id, page_url, page_name, follower_count, last_scan_at, last_scan_post_count, status
     FROM monitored_fb_pages WHERE org_id = $1 AND status = $2
     ORDER BY page_name ASC`,
    [orgId, 'active']
  );
  return result.rows;
}

function getPageCrawlState(pageId) {
  const stateFile = `${STATE_DIR}/synth-crawl-state-${pageId}.json`;
  if (existsSync(stateFile)) {
    try {
      return JSON.parse(readFileSync(stateFile, 'utf-8'));
    } catch (err) {
      log(`WARNING: Corrupt state file for ${pageId}, skipping: ${err.message}`);
    }
  }
  return null;
}

async function main() {
  const pool = new pg.Pool({ connectionString: dbUrl });

  switch (action) {
    case 'queue-all': {
      const pages = await getMonitoredPages(pool);
      log(`Found ${pages.length} active monitored pages`);
      
      const tasks = [];
      for (const page of pages) {
        const state = getPageCrawlState(page.id);
        const alreadyScraped = state?.chainedReels?.length || 0;
        
        if (alreadyScraped >= maxReels) {
          log(`  SKIP ${page.page_name} — already has ${alreadyScraped} reels`);
          continue;
        }
        
        log(`  QUEUE ${page.page_name} — ${alreadyScraped} reels so far, need ${maxReels - alreadyScraped} more`);
        tasks.push({
          pageId: page.id,
          pageUrl: page.page_url,
          pageName: page.page_name,
          alreadyScraped,
          remaining: maxReels - alreadyScraped,
        });
      }
      
      console.log(JSON.stringify({ queued: tasks.length, tasks }, null, 2));
      break;
    }

    case 'status': {
      const pages = await getMonitoredPages(pool);
      const statuses = [];
      
      for (const page of pages) {
        const state = getPageCrawlState(page.id);
        statuses.push({
          pageId: page.id,
          pageName: page.page_name,
          pageUrl: page.page_url,
          followerCount: page.follower_count,
          dbPostCount: page.last_scan_post_count || 0,
          lastScanAt: page.last_scan_at,
          crawlState: state ? {
            phase: state.phase,
            reelsCollected: state.chainedReels?.length || 0,
            instancesUsed: state.instanceCount || 0,
            lastUpdate: state.updatedAt,
          } : null,
        });
      }
      
      console.log(JSON.stringify({ pages: statuses.length, statuses }, null, 2));
      break;
    }

    case 'generate-tasks': {
      const pages = await getMonitoredPages(pool);
      const taskFiles = [];
      let taskErrors = 0;
      
      for (const page of pages) {
        const state = getPageCrawlState(page.id);
        const alreadyScraped = state?.chainedReels?.length || 0;
        
        if (alreadyScraped >= maxReels) continue;
        
        // Generate task file using reel-chain-crawler
        const taskFile = `${STATE_DIR}/synth-task-${page.id}.md`;
        try {
          const args = [
            `${SCRIPTS_DIR}reel-chain-crawler.mjs`,
            '--page-url', page.page_url,
            '--page-name', page.page_name,
            '--page-id', page.id,
            '--org-id', orgId,
            '--max-reels', String(maxReels),
            ...(proxyEndpoint ? ['--proxy', proxyEndpoint] : []),
            '--action', 'generate-task',
          ];
          const output = execFileSync('node', args, { encoding: 'utf-8', timeout: 10000 });
          writeFileSync(taskFile, output);
          taskFiles.push({ pageId: page.id, pageName: page.page_name, taskFile });
          log(`  Generated task: ${taskFile}`);
        } catch (err) {
          log(`  ERROR generating task for ${page.page_name}: ${err.message}`);
          taskErrors++;
        }
      }
      
      console.log(JSON.stringify({ generated: taskFiles.length, errors: taskErrors, taskFiles }, null, 2));
      if (taskErrors > 0) {
        log(`WARNING: ${taskErrors} task generation(s) failed`);
        process.exitCode = 1;
      }
      break;
    }

    case 'results': {
      const pageId = getArg('--page-id');
      if (!pageId) {
        log('Error: --page-id required for results action');
        process.exit(1);
      }
      
      const state = getPageCrawlState(pageId);
      if (!state) {
        log(`No crawl state found for page ${pageId}`);
        process.exit(1);
      }
      
      // Sort reels by engagement
      const sorted = [...state.chainedReels].sort((a, b) => {
        const engA = (a.likes || 0) + (a.shares || 0) * 3 + (a.comments || 0) * 2;
        const engB = (b.likes || 0) + (b.shares || 0) * 3 + (b.comments || 0) * 2;
        return engB - engA;
      });
      
      console.log(JSON.stringify({
        pageName: state.pageName,
        totalReels: sorted.length,
        topReels: sorted.slice(0, 10).map(r => ({
          url: r.url,
          likes: r.likes,
          comments: r.comments,
          shares: r.shares,
          engagement: (r.likes || 0) + (r.shares || 0) * 3 + (r.comments || 0) * 2,
          caption: r.caption?.slice(0, 80),
        })),
      }, null, 2));
      break;
    }

    case 'summary': {
      // Cross-page summary
      const pages = await getMonitoredPages(pool);
      let totalReels = 0;
      let totalInstances = 0;
      const pageStats = [];
      
      for (const page of pages) {
        const state = getPageCrawlState(page.id);
        const reels = state?.chainedReels?.length || 0;
        const instances = state?.instanceCount || 0;
        totalReels += reels;
        totalInstances += instances;
        if (reels > 0) {
          pageStats.push({
            name: page.page_name,
            reels,
            instances,
            phase: state?.phase || 'unknown',
          });
        }
      }
      
      console.log(JSON.stringify({
        totalPages: pages.length,
        pagesWithData: pageStats.length,
        totalReels,
        totalInstances,
        pages: pageStats,
      }, null, 2));
      break;
    }

    default:
      log(`Unknown action: ${action}. Use: queue-all, status, generate-tasks, results, summary`);
      process.exit(1);
  }

  await pool.end();
}

main().catch(err => {
  log(`Fatal: ${err.message}`);
  process.exit(1);
});
