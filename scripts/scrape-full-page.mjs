#!/usr/bin/env node
/**
 * Synthetica Full Page Scraper — Camoufox Instance Rotation
 * 
 * Scrapes ALL posts from a Facebook page by rotating fresh Camoufox
 * instances every ~6 posts to avoid FB's login wall fingerprinting.
 * 
 * Strategy:
 *   1. Open fresh Camoufox tab → navigate to FB page
 *   2. Scroll + collect ~6 posts (before login wall triggers)
 *   3. Close tab (destroy fingerprint)
 *   4. Open NEW fresh tab → navigate to page, scroll past already-seen posts
 *   5. Repeat until no new posts found or cap reached
 * 
 * Usage:
 *   Called by OpenClaw agent task (uses camofox_* tools internally)
 *   Input: page URL, org ID, page ID
 *   Output: posts.json with all scraped posts
 * 
 * This script generates the TASK for an OpenClaw agent.
 * The actual Camoufox calls happen inside the agent session.
 */

import { writeFileSync, readFileSync, existsSync } from 'fs';

const args = process.argv.slice(2);
const getArg = (name) => {
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
};

const pageUrl = getArg('--page-url') || 'https://www.facebook.com/KnowTheCause';
const pageName = getArg('--page-name') || 'Unknown Page';
const orgId = getArg('--org-id') || '05d9d7b1-b4d4-4b5a-a084-a0480568b7a6';
const pageId = getArg('--page-id') || '';
const maxPosts = Math.max(1, parseInt(getArg('--max-posts') || '200') || 200);
const postsPerInstance = Math.max(1, parseInt(getArg('--posts-per-instance') || '6') || 6);
const outputFile = getArg('--output') || `/tmp/synth-scrape-${Date.now()}.json`;

const maxInstances = Math.min(200, Math.ceil(maxPosts / postsPerInstance) + 2); // capped at 200

// Generate the OpenClaw agent task
const task = `
# Camoufox Page Scraper — Fresh Instance Rotation

You are scraping Facebook page: **${pageName}**
URL: ${pageUrl}
Target: Up to ${maxPosts} posts, rotating Camoufox every ${postsPerInstance} posts.

## CRITICAL: Instance Rotation Pattern
Facebook blocks after ~7 posts when not logged in. To bypass:
1. Open a FRESH Camoufox tab for each batch of ${postsPerInstance} posts
2. After collecting ${postsPerInstance} posts, CLOSE the tab completely
3. Open a NEW tab — this gives a fresh browser fingerprint
4. Track which posts you've already seen (by URL) to avoid duplicates

## Step-by-Step Instructions

### Variables to Track
- \`allPosts = []\` — accumulated across all instances
- \`seenUrls = new Set()\` — dedup tracker
- \`batchNumber = 0\`
- \`consecutiveEmptyBatches = 0\` — stop after 2 empty batches

### Add This Helper Before The Main Scraping Function
\`\`\`javascript
/**
 * Best-effort extraction of "Related Pages" from FB sidebar.
 * 5-second time budget, fails silently.
 */
async function extractRelatedPages(tab, pageUrl) {
  const relatedPages = [];
  const startTime = Date.now();
  const TIME_BUDGET_MS = 5000;

  try {
    // Look for "Related Pages" or "Pages you might like" section
    // This is best-effort — FB changes DOM frequently
    const snapshot = await tab.accessibility.snapshot();
    if (!snapshot || !snapshot.children) return relatedPages;
    
    // Search for links that look like FB page URLs in the sidebar
    function findPageLinks(node, depth = 0) {
      if (Date.now() - startTime > TIME_BUDGET_MS) return;
      if (depth > 10) return;
      
      if (node.role === 'link' && node.name && node.url) {
        const url = node.url || '';
        // Match Facebook page URLs (not posts, not profiles)
        if (url.match(/facebook\.com\/[^/]+\/?$/) && 
            !url.includes('/posts/') && 
            !url.includes('/profile.php') &&
            !url.includes(pageUrl.replace(/\/$/, '').split('/').pop())) {
          relatedPages.push({
            pageUrl: url.replace(/\/$/, ''),
            pageName: node.name,
            source: \`sidebar:\${pageUrl}\`,
          });
        }
      }
      
      if (node.children) {
        for (const child of node.children) {
          if (Date.now() - startTime > TIME_BUDGET_MS) return;
          findPageLinks(child, depth + 1);
        }
      }
    }
    
    findPageLinks(snapshot);
  } catch (err) {
    // Fail silently — this is best-effort
    console.log(\`[discovery] Sidebar extraction failed (expected): \${err.message}\`);
  }
  
  return relatedPages.slice(0, 10); // Max 10 related pages
}
\`\`\`

### For each batch (max ${maxInstances} batches):

1. **Create fresh tab**: \`camofox_create_tab(url="${pageUrl}")\`
2. **Wait 3 seconds** for page load
3. **Take snapshot**: \`camofox_snapshot(tabId)\`
4. **Scroll down slowly** — 3-4 scrolls of 800px each, waiting 2 seconds between
5. **Take snapshot again** after scrolling
6. **Extract posts** from the snapshot text:
   - Look for reel URLs: \`/reel/\\d+\`
   - Look for post URLs: \`/posts/\` or \`/videos/\`
   - Look for engagement: "Like: N person/people", "N comments", "N shares"
   - Look for captions/text content near posts
7. **Filter out already-seen URLs** (check seenUrls)
8. **Add new posts to allPosts**, mark URLs as seen
   Immediately after collecting the page's posts, add:
   \`\`\`javascript
// Best-effort: extract related pages from sidebar
const relatedPages = await extractRelatedPages(tab, pageUrl);
if (relatedPages.length > 0) {
  console.log(\`[discovery] Found \${relatedPages.length} related pages from sidebar\`);
  // Post to discovery API if API_URL is set
  const apiUrl = process.env.SYNTHETICA_API_URL || 'https://synthetica-api.ashwinsokke.workers.dev';
  for (const rp of relatedPages) {
    try {
      await fetch(\`\${apiUrl}/api/organic-viral/discovery\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageUrl: rp.pageUrl,
          pageName: rp.pageName,
          source: rp.source,
        }),
      });
    } catch { /* ignore individual failures */ }
  }
}
   \`\`\`
9. **CLOSE the tab**: \`camofox_close_tab(tabId)\` — MANDATORY to reset fingerprint
10. **Wait 5 seconds** between instances (rate limiting)
11. If 0 new posts found, increment consecutiveEmptyBatches
12. If consecutiveEmptyBatches >= 2, STOP — we've hit the end

### Post Data Format
For each post, extract:
\`\`\`json
{
  "url": "https://www.facebook.com/reel/123456",
  "type": "reel|video|photo|post",
  "likes": 1234,
  "comments": 56,
  "shares": 78,
  "caption": "Post text preview...",
  "rawEngagement": likes + shares*3 + comments*2
}
\`\`\`

### When Done
Write ALL collected posts as JSON to: \`${outputFile}\`

Then run this command to write to the database:
\`\`\`bash
cat ${outputFile} | node ~/Projects/Bharath-Digital/synthetica/scripts/write-posts-to-db.mjs \\
  --org-id "${orgId}" --page-id "${pageId}"
\`\`\`

Report: total posts scraped, instances used, any errors.

## Important Rules
- ALWAYS close the tab before opening the next one
- NEVER try to log in to Facebook
- If a page shows "You must log in" immediately, still extract what you can and move on
- Maximum ${maxInstances} instances total (safety cap)
- Wait 2-5 seconds between actions (don't hammer FB)
`;

console.log(task);

// Also write the task to a file for reference
writeFileSync(outputFile.replace('.json', '-task.md'), task);
console.error(`[scrape-full-page] Task generated for ${pageName}`);
console.error(`[scrape-full-page] Output will be: ${outputFile}`);
console.error(`[scrape-full-page] Strategy: ${maxInstances} instances × ${postsPerInstance} posts = up to ${maxPosts} posts`);
