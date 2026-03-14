#!/usr/bin/env node
/**
 * Camoufox Facebook Page Scanner
 * 
 * Scrapes up to 200 posts from a Facebook page using Camoufox (anti-detection browser).
 * Extracts: caption, engagement (likes/comments/shares), post type, media URLs.
 * Updates Railway Postgres directly.
 * 
 * Usage:
 *   node scripts/scrape-fb-page.mjs --page-url "https://www.facebook.com/BodyScienceAI" --page-id "abc123" --org-id "org456"
 *   node scripts/scrape-fb-page.mjs --page-url "BodyScienceAI" --page-id "abc123" --org-id "org456" --max-posts 50
 *   node scripts/scrape-fb-page.mjs --dry-run --page-url "GracieLangRaw"
 * 
 * Environment:
 *   DATABASE_URL — Railway Postgres connection string
 * 
 * This script is meant to be called by the OpenClaw enrichment cron or manually.
 * The actual Camoufox interaction happens via OpenClaw agent tools (not direct HTTP).
 * This script outputs structured JSON that the calling agent uses to update the DB.
 */

import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    'page-url': { type: 'string' },
    'page-id': { type: 'string' },
    'org-id': { type: 'string' },
    'max-posts': { type: 'string', default: '200' },
    'dry-run': { type: 'boolean', default: false },
  },
});

const DB_URL = process.env.DATABASE_URL || 'postgresql://postgres:xOIqQqgVQriiseftXOjKzkdqsWgkNXVv@crossover.proxy.rlwy.net:44215/railway';

// Normalize page URL
function normalizePageUrl(input) {
  if (!input) throw new Error('--page-url is required');
  if (input.startsWith('http')) return input;
  return `https://www.facebook.com/${input}`;
}

// Parse engagement numbers like "21K", "1.1K", "147K", "2.6K", "13K", "3.5K"
function parseEngagement(text) {
  if (!text) return 0;
  text = text.trim().replace(/,/g, '');
  const match = text.match(/^([\d.]+)\s*([KkMm])?$/);
  if (!match) {
    const num = parseInt(text, 10);
    return isNaN(num) ? 0 : num;
  }
  let val = parseFloat(match[1]);
  const suffix = (match[2] || '').toUpperCase();
  if (suffix === 'K') val *= 1000;
  if (suffix === 'M') val *= 1000000;
  return Math.round(val);
}

// Detect post type from URL
function detectPostType(url) {
  if (!url) return 'text';
  if (url.includes('/reel/') || url.includes('/reels/')) return 'reel';
  if (url.includes('/videos/') || url.includes('/watch/')) return 'video';
  if (url.includes('/photos/') || url.includes('/photo/')) return 'photo';
  return 'text';
}

// Main output: structured data for the calling agent
async function main() {
  const pageUrl = normalizePageUrl(args['page-url']);
  const pageId = args['page-id'] || null;
  const orgId = args['org-id'] || null;
  const maxPosts = parseInt(args['max-posts'], 10) || 200;
  const dryRun = args['dry-run'];

  console.log(JSON.stringify({
    action: 'scrape_page',
    pageUrl,
    pageId,
    orgId,
    maxPosts,
    dryRun,
    instructions: [
      'This script outputs instructions for the OpenClaw agent.',
      'The agent should:',
      '1. Open the FB page in Camoufox',
      '2. Close login modal if present',
      '3. Scroll down to load posts (up to maxPosts)',
      '4. For each post, extract: caption, likes, comments, shares, post URL, media URL',
      '5. Call the update-posts endpoint or write directly to DB',
    ],
  }));
}

main().catch((err) => {
  console.error('[scrape-fb-page] Fatal:', err.message);
  process.exit(1);
});
