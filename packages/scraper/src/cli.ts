#!/usr/bin/env tsx

import { scrapePageWithBrowser } from './fb-page-scraper.js';

const args = process.argv.slice(2);
const urlIndex = args.indexOf('--url');
const maxIndex = args.indexOf('--max');

const url = urlIndex >= 0 ? args[urlIndex + 1] : undefined;
const maxPosts = maxIndex >= 0 ? Number.parseInt(args[maxIndex + 1] ?? '50', 10) : 50;

if (!url) {
  console.error('Usage: pnpm scrape -- --url "https://facebook.com/PageName" [--max 50]');
  process.exit(1);
}

async function main(): Promise<void> {
  const targetUrl = url ?? '';

  console.log(`Scraping ${targetUrl} (max ${maxPosts} posts)...`);
  const result = await scrapePageWithBrowser(targetUrl, { maxPosts, headless: true });
  console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
