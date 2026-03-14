#!/usr/bin/env node
/**
 * Write Posts to DB — upsert parsed FB posts into Railway Postgres
 * 
 * Usage:
 *   cat posts.json | node scripts/write-posts-to-db.mjs --org-id "abc" --page-id "xyz"
 *   node scripts/write-posts-to-db.mjs --input posts.json --org-id "abc" --page-id "xyz"
 *   node scripts/write-posts-to-db.mjs --help
 */

import pg from '../node_modules/.pnpm/pg@8.20.0/node_modules/pg/lib/index.js';
import { readFileSync } from 'fs';
import { createInterface } from 'readline';

const args = process.argv.slice(2);
const log = (msg) => process.stderr.write(`[write-posts-to-db] ${msg}\n`);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage:
  cat posts.json | node scripts/write-posts-to-db.mjs --org-id <id> --page-id <id> [--db-url <url>]
  node scripts/write-posts-to-db.mjs --input <file> --org-id <id> --page-id <id>

Options:
  --input <file>     Input JSON file (or read stdin)
  --org-id <id>      Organization ID (required)
  --page-id <id>     Page ID (required)
  --db-url <url>     Database URL (or NEON_DATABASE_URL / DATABASE_URL env)
  --help             Show this help`);
  process.exit(0);
}

const getArg = (name) => {
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
};

const inputFile = getArg('--input');
const orgId = getArg('--org-id');
const pageId = getArg('--page-id');
const dbUrl = getArg('--db-url') || process.env.NEON_DATABASE_URL || process.env.DATABASE_URL
  || (() => { console.error('Error: DATABASE_URL env var required'); process.exit(1); })();

if (!orgId || !pageId) {
  log('Error: --org-id and --page-id are required');
  process.exit(1);
}

async function main() {
  let text;
  if (inputFile) {
    text = readFileSync(inputFile, 'utf-8');
  } else {
    const lines = [];
    const rl = createInterface({ input: process.stdin });
    for await (const line of rl) lines.push(line);
    text = lines.join('\n');
  }

  const posts = JSON.parse(text);
  if (!Array.isArray(posts) || !posts.length) {
    log('No posts to write');
    process.exit(0);
  }

  const pool = new pg.Pool({ connectionString: dbUrl });
  let inserted = 0, updated = 0, skipped = 0, errors = 0;

  for (const post of posts) {
    if (!post.url || typeof post.url !== 'string' || !post.url.includes('facebook.com')) {
      skipped++;
      continue;
    }
    try {
      const result = await pool.query(
        `INSERT INTO fb_organic_posts (org_id, page_id, post_url, post_type, caption,
          likes_count, comments_count, shares_count, viral_score, raw_engagement,
          enrichment_status, enriched_at, scraped_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'enriched', NOW(), NOW())
         ON CONFLICT (org_id, post_url) DO UPDATE SET
           likes_count = EXCLUDED.likes_count,
           comments_count = EXCLUDED.comments_count,
           shares_count = EXCLUDED.shares_count,
           viral_score = EXCLUDED.viral_score,
           raw_engagement = EXCLUDED.raw_engagement,
           enrichment_status = 'enriched',
           enriched_at = NOW(),
           caption = COALESCE(EXCLUDED.caption, fb_organic_posts.caption),
           updated_at = NOW()
         RETURNING (xmax = 0) AS is_insert`,
        [orgId, pageId, post.url, post.type, post.caption || null,
         post.likes || 0, post.comments || 0, post.shares || 0,
         post.viralScore || 0, post.rawEngagement || 0]
      );
      if (result.rows[0]?.is_insert) inserted++;
      else updated++;
    } catch (err) {
      log(`Error for ${post.url}: ${err.message}`);
      errors++;
    }
  }

  // Update page scan metadata
  await pool.query(
    'UPDATE monitored_fb_pages SET last_scan_at = NOW(), last_scan_post_count = $1 WHERE id = $2',
    [inserted + updated, pageId]
  );

  const summary = { inserted, updated, skipped, errors, total: posts.length };
  console.log(JSON.stringify(summary, null, 2));
  log(`Done: ${inserted} inserted, ${updated} updated, ${errors} errors out of ${posts.length} total`);

  await pool.end();

  if (errors > 0) {
    process.exitCode = 1;
    log(`WARNING: ${errors} rows failed to insert/update`);
  }
}

main().catch(err => {
  log(`Fatal: ${err.message}`);
  process.exit(1);
});
