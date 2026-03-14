#!/usr/bin/env node
/**
 * Synthetica Post Enrichment Script
 * 
 * Queries the DB for stub posts (zero engagement) and outputs them
 * as a task manifest for an OpenClaw agent to scrape with Camoufox.
 * 
 * Usage:
 *   node scripts/enrich-posts.mjs [--limit 20]
 *   node scripts/enrich-posts.mjs --update --id <post_id> --likes 5000 --comments 200 --shares 300 --caption "..." --page "PageName"
 */

import pg from '../node_modules/.pnpm/pg@8.20.0/node_modules/pg/lib/index.js';

const DB_URL = process.env.DATABASE_URL || (() => { console.error('Error: DATABASE_URL env var required'); process.exit(1); })();
const pool = new pg.Pool({ connectionString: DB_URL });

const args = process.argv.slice(2);

try {
if (args.includes('--update')) {
  // Update mode: called by the enrichment agent after scraping
  const getId = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i+1] : null; };
  const id = getId('--id');
  const likes = parseInt(getId('--likes') || '0', 10);
  const comments = parseInt(getId('--comments') || '0', 10);
  const shares = parseInt(getId('--shares') || '0', 10);
  const caption = getId('--caption');
  const pageName = getId('--page');
  const pageUrl = getId('--page-url');

  if (!id) { console.error('--id required'); process.exit(1); }

  const rawEngagement = likes + comments * 2 + shares * 3;

  // Update post
  await pool.query(`
    UPDATE fb_organic_posts
    SET likes_count = $1, comments_count = $2, shares_count = $3,
        caption = COALESCE($4, caption), viral_score = $5, raw_engagement = $6,
        updated_at = NOW()
    WHERE id = $7
  `, [likes, comments, shares, caption, rawEngagement, rawEngagement, id]);

  // Update page name if provided
  if (pageName) {
    const post = await pool.query('SELECT page_id FROM fb_organic_posts WHERE id = $1', [id]);
    if (post.rows.length > 0) {
      await pool.query(
        `UPDATE monitored_fb_pages SET page_name = COALESCE(NULLIF($1, ''), page_name), 
         page_url = COALESCE(NULLIF($2, ''), page_url) WHERE id = $3`,
        [pageName, pageUrl, post.rows[0].page_id]
      );
    }
  }

  console.log(`Updated post ${id}: 👍${likes} 💬${comments} 🔄${shares}`);
  await pool.end();
} else {
  // List mode: find stubs that need enrichment
  const limit = parseInt(args.find((_, i, a) => a[i-1] === '--limit') || '20', 10);

  const { rows } = await pool.query(`
    SELECT p.id, p.post_url, p.page_id, p.org_id, m.page_name
    FROM fb_organic_posts p
    LEFT JOIN monitored_fb_pages m ON p.page_id = m.id
    WHERE p.likes_count = 0 AND p.comments_count = 0 AND p.shares_count = 0
      AND p.post_url LIKE '%facebook.com%'
    ORDER BY p.created_at ASC
    LIMIT $1
  `, [limit]);

  if (rows.length === 0) {
    console.log('No stub posts need enrichment. All posts have data.');
  } else {
    console.log(`Found ${rows.length} posts needing Camoufox enrichment:\n`);
    for (const row of rows) {
      console.log(`ID: ${row.id} | Page: ${row.page_name || 'Unknown'} | URL: ${row.post_url}`);
    }
    console.log(`\nTo enrich: run OpenClaw agent task with Camoufox scraping for each URL above.`);
  }
  await pool.end();
}
} catch (err) {
  console.error('Fatal error:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => {});
}
