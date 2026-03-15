#!/usr/bin/env node
/**
 * Reel Chain Crawler — Instance Rotation Strategy
 * 
 * Crawls FB page reels using the "Next card" chain pattern:
 * 1. Open reel URL → extract engagement data
 * 2. Click "Next card" → get next reel (2-3 per instance before login wall)
 * 3. Close tab → open fresh instance → continue from last seen reel
 * 4. Repeat until target reached or no new reels found
 * 
 * This script manages crawl STATE and outputs results.
 * Actual Camoufox calls happen via OpenClaw agent task.
 * 
 * Usage:
 *   node scripts/reel-chain-crawler.mjs --page-url "https://www.facebook.com/KnowTheCause" \
 *     --page-id "abc" --org-id "xyz" --max-reels 200
 * 
 * State file: /tmp/synth-crawl-state-{pageId}.json
 * Output: /tmp/synth-crawl-{pageId}-results.json
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';

const args = process.argv.slice(2);
const getArg = (name) => {
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
};

const pageUrl = getArg('--page-url') || '';
const pageName = getArg('--page-name') || 'Unknown';
const pageId = getArg('--page-id') || '';
const orgId = getArg('--org-id') || '05d9d7b1-b4d4-4b5a-a084-a0480568b7a6';
const maxReels = parseInt(getArg('--max-reels') || '200');
const reelsPerInstance = parseInt(getArg('--reels-per-instance') || '3');
const proxyEndpoint = getArg('--proxy') || '';
const action = getArg('--action') || 'generate-task';
const filterMode = process.env.VIRAL_FILTER_MODE || 'shadow';

const stateFile = `/tmp/synth-crawl-state-${pageId || 'default'}.json`;
const resultsFile = `/tmp/synth-crawl-${pageId || 'default'}-results.json`;

// ============================================================
// State Management
// ============================================================

function loadState() {
  if (existsSync(stateFile)) {
    try {
      return JSON.parse(readFileSync(stateFile, 'utf-8'));
    } catch (err) {
      process.stderr.write(`[reel-chain-crawler] WARNING: Corrupt state file ${stateFile}, resetting: ${err.message}\n`);
    }
  }
  return {
    pageUrl,
    pageName,
    pageId,
    orgId,
    phase: 'discovery', // discovery → chain → posts → done
    discoveredReelUrls: [], // from /page/reels grid
    chainedReels: [], // from Next card chain (with engagement)
    postTabPosts: [], // from Posts tab
    seenUrls: [],
    lastReelUrl: null,
    instanceCount: 0,
    consecutiveEmptyBatches: 0,
    followerCount: 0,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

// ============================================================
// Record a batch of reels from an instance
// ============================================================

function recordBatch(state, reels) {
  let newCount = 0;
  for (const reel of reels) {
    if (!state.seenUrls.includes(reel.url)) {
      state.seenUrls.push(reel.url);
      state.chainedReels.push(reel);
      newCount++;
    }
  }
  state.instanceCount++;
  if (newCount === 0) {
    state.consecutiveEmptyBatches++;
  } else {
    state.consecutiveEmptyBatches = 0;
    state.lastReelUrl = reels[reels.length - 1]?.url || state.lastReelUrl;
  }
  saveState(state);
  return { newCount, totalUnique: state.chainedReels.length };
}

// ============================================================
// Generate OpenClaw Agent Task
// ============================================================

function generateTask(state) {
  const totalUnique = state.chainedReels.length;
  const remaining = maxReels - totalUnique;
  const instancesNeeded = Math.ceil(remaining / 2.5); // ~2.5 new reels per instance
  const maxInstances = Math.min(instancesNeeded, 100); // safety cap

  const startUrl = state.lastReelUrl || (state.discoveredReelUrls[0] 
    ? `https://www.facebook.com${state.discoveredReelUrls[0]}`
    : `${pageUrl}/reels`);

  const proxyConfig = proxyEndpoint 
    ? `\n## Proxy Configuration\nUse Thordata residential proxy for each instance:\n\`\`\`\nProxy: ${proxyEndpoint}\n\`\`\`\nEach new Camoufox tab gets a fresh IP automatically.\n`
    : '';

  return `
# Reel Chain Crawler — ${pageName}
Page: ${pageUrl}
Target: ${remaining} more reels (${totalUnique} already collected)
Strategy: Instance rotation with "Next card" chain

${proxyConfig}

## Already Seen URLs (SKIP THESE)
${state.seenUrls.map(u => `- ${u}`).join('\n') || '(none yet)'}

## Instructions

### Phase 1: Discovery (if not done)
${state.phase === 'discovery' ? `
1. \`camofox_create_tab(url="${pageUrl}/reels")\`
2. Close any login dialog (click "Close" button)
3. \`camofox_snapshot(tabId)\` — extract all reel URLs from grid
4. Record follower count from page header
5. \`camofox_close_tab(tabId)\`
6. Report: list of reel URLs found + follower count
` : '(Discovery already done — skip to Phase 2)'}

### Phase 2: Reel Chain Crawl
Repeat up to ${maxInstances} times:

1. **Create fresh tab**: \`camofox_create_tab(url="${startUrl}")\`
2. **Close login dialog** if it appears (click "Close" button ref)
3. **Snapshot** → extract: URL, likes count, comments count, shares count, views count (if visible), caption text
4. **Click "Next card"** button → snapshot again → extract data
5. **Keep clicking Next** until login wall dialog appears (usually 2-3 clicks)
6. **Close tab**: \`camofox_close_tab(tabId)\` — MANDATORY
7. **Wait 3 seconds**
8. **Track**: which reel URL you ended on (use as start for next instance)
9. **Skip duplicates**: if a reel URL is in the "Already Seen" list, don't re-extract

**Data to extract per reel:**
\`\`\`json
{
  "url": "https://www.facebook.com/reel/XXXXX",
  "type": "reel",
  "likes": NUMBER (from text near React button),
  "comments": NUMBER (from text near Comment button),
  "shares": NUMBER (from text near Share button),
  "views": NUMBER (if visible on the reel),
  "caption": "TEXT from the reel description"
}
\`\`\`

**Stop when:**
- ${remaining} new reels collected, OR
- 3 consecutive instances with 0 new reels, OR
- 50 consecutive reels are skipped by the viral filter, OR
- ${maxInstances} instances used

## Viral Filter
Before storing each reel, check viral thresholds:

\`\`\`javascript
const FILTER_MODE = '${filterMode}';

function parseEng(text) {
  if (!text && text !== 0) return null;
  const s = String(text).trim().replace(/,/g, '');
  const m = s.match(/^([\\d.]+)\\s*([KkMmBb])?/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (isNaN(n)) return null;
  return Math.round(n * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2]||'').toUpperCase()] || 1));
}

function filterReel(reel) {
  const l = parseEng(reel.likes) ?? 0;
  const s = parseEng(reel.shares) ?? 0;
  const c = parseEng(reel.comments) ?? 0;
  const v = parseEng(reel.views) ?? 0;
  
  if (parseEng(reel.likes) === null && parseEng(reel.shares) === null && 
      parseEng(reel.comments) === null && parseEng(reel.views) === null) {
    return { outcome: 'quarantine', reason: 'all engagement unparseable' };
  }
  if (l === 0 && s === 0 && c === 0 && v === 0) {
    return { outcome: 'quarantine', reason: 'all engagement zero' };
  }
  
  const rawEng = s * 5 + c * 2 + l;
  
  if (s >= 500) return { outcome: 'override', reason: 'shares >= 500' };
  if (v >= 100000) return { outcome: 'override', reason: 'views >= 100K' };
  if (rawEng < 100) return { outcome: 'skip', reason: 'rawEng < 100' };
  
  // Reel thresholds (views-focused)
  if ((v >= 10000 || l >= 100) && rawEng >= 300)
    return { outcome: 'pass', reason: 'reel viral' };
  
  return { outcome: 'skip', reason: \`below reel threshold (views=\${v},likes=\${l},eng=\${rawEng})\` };
}

let allReels = [];
let passedCount = 0, skippedCount = 0, quarantinedCount = 0, consecutiveFilterSkips = 0;
\`\`\`

For each reel extracted:
\`\`\`javascript
const filterResult = filterReel(reel);
reel._filterOutcome = filterResult.outcome;
reel._filterReason = filterResult.reason;

if (FILTER_MODE === 'enforce' && filterResult.outcome === 'skip') {
  skippedCount++;
  consecutiveFilterSkips++;
  console.log(\`[viral-filter] SKIP: \${reel.url} — \${filterResult.reason}\`);
  if (consecutiveFilterSkips >= 50) {
    console.log('[viral-filter] STOP: 50 consecutive reels skipped — no more viral reels.');
    break;
  }
  continue;
}

if (filterResult.outcome === 'pass' || filterResult.outcome === 'override') {
  passedCount++;
  consecutiveFilterSkips = 0;
} else if (filterResult.outcome === 'quarantine') {
  quarantinedCount++;
  consecutiveFilterSkips = 0;
} else {
  skippedCount++;
  consecutiveFilterSkips++;
  if (consecutiveFilterSkips >= 50) {
    console.log('[viral-filter] STOP: 50 consecutive reels skipped — no more viral reels.');
    break;
  }
}

// Shadow mode stores all reels; enforce mode stores only non-skipped reels.
allReels.push(reel);
\`\`\`

At the end, log:
\`\`\`javascript
console.log(\`[reel-summary] Reels found: \${allReels.length + (FILTER_MODE === 'enforce' ? skippedCount : 0)} | Passed: \${passedCount} | Skipped: \${skippedCount} | Quarantined: \${quarantinedCount} | Mode: \${FILTER_MODE}\`);
\`\`\`

Track consecutive filter skips. If 50 consecutive reels are skipped, stop — no more viral reels.

### Phase 3: Posts Tab — Regular Posts, Photos, Links (2-3 instances)
**IMPORTANT: Many pages have mostly photo/text posts, not reels. This phase catches ALL non-reel content.**

**Instance A:**
1. \`camofox_create_tab(url="${pageUrl}")\`
2. Close login dialog if it appears
3. Scroll down slowly 3-4 times (\`camofox_scroll(tabId, "down", 800)\`, wait 2s between)
4. \`camofox_snapshot(tabId)\` → extract ALL posts visible:
   - **Photo posts**: Look for image thumbnails + engagement counts (likes, comments, shares)
   - **Text posts**: Status updates with engagement
   - **Link posts**: Shared articles with preview cards
   - **Video posts** (non-reel): Embedded videos in timeline
5. For each post, extract: post URL (from timestamp link or "See more" link), post type (photo/text/link/video), likes, comments, shares, caption/text, image URL if visible
6. Close tab

**Instance B (if login wall didn't trigger on A):**
7. Open fresh tab to same page URL
8. Scroll past where Instance A stopped (scroll 5-6 times quickly)
9. Extract new posts not seen in Instance A
10. Close tab

**Data format for regular posts:**
\`\`\`json
{
  "url": "https://www.facebook.com/permalink.php?story_fbid=pfbid0...",
  "type": "photo",  
  "likes": NUMBER,
  "comments": NUMBER,
  "shares": NUMBER,
  "caption": "Post text content...",
  "imageUrl": "https://scontent..."  
}
\`\`\`
Valid types: "photo", "text", "link", "video", "carousel"

### Phase 4: Write Results
Write ALL collected data as JSON array to: \`${resultsFile}\`

Then run:
\`\`\`bash
cat ${resultsFile} | node ~/Projects/Bharath-Digital/synthetica/scripts/write-posts-to-db.mjs \\
  --org-id "${orgId}" --page-id "${pageId}"
\`\`\`

### Phase 5: Update State
Run:
\`\`\`bash
node ~/Projects/Bharath-Digital/synthetica/scripts/reel-chain-crawler.mjs \\
  --action update-state --page-id "${pageId}" \\
  --results-file "${resultsFile}"
\`\`\`

## Report
When done, report:
- Total unique reels collected
- Total instances used
- Any errors or blocks encountered
- Top 5 reels by engagement
`;
}

// ============================================================
// Actions
// ============================================================

if (action === 'generate-task') {
  const state = loadState();
  saveState(state); // create state file if new
  const task = generateTask(state);
  console.log(task);
  process.stderr.write(`[reel-chain-crawler] Task generated for ${pageName}\n`);
  process.stderr.write(`[reel-chain-crawler] State: ${state.chainedReels.length} reels, ${state.instanceCount} instances\n`);
  process.stderr.write(`[reel-chain-crawler] State file: ${stateFile}\n`);
  
} else if (action === 'update-state') {
  const state = loadState();
  const resultsPath = getArg('--results-file') || resultsFile;
  if (!existsSync(resultsPath)) {
    process.stderr.write(`[reel-chain-crawler] ERROR: Results file not found: ${resultsPath}\n`);
    process.exit(1);
  }
  {
    const results = JSON.parse(readFileSync(resultsPath, 'utf-8'));
    const { newCount, totalUnique } = recordBatch(state, results);
    process.stderr.write(`[reel-chain-crawler] State updated: +${newCount} new, ${totalUnique} total\n`);
    if (totalUnique >= maxReels || state.consecutiveEmptyBatches >= 3) {
      state.phase = 'done';
      saveState(state);
      process.stderr.write(`[reel-chain-crawler] Crawl COMPLETE for ${pageName}\n`);
    }
  }
  console.log(JSON.stringify({ 
    totalReels: state.chainedReels.length, 
    instances: state.instanceCount,
    phase: state.phase 
  }));

} else if (action === 'status') {
  const state = loadState();
  console.log(JSON.stringify({
    pageName: state.pageName,
    phase: state.phase,
    totalReels: state.chainedReels.length,
    totalPosts: state.postTabPosts.length,
    instances: state.instanceCount,
    consecutiveEmpty: state.consecutiveEmptyBatches,
    lastReelUrl: state.lastReelUrl,
    startedAt: state.startedAt,
    updatedAt: state.updatedAt,
  }, null, 2));

} else if (action === 'reset') {
  const state = loadState();
  state.phase = 'discovery';
  state.chainedReels = [];
  state.seenUrls = [];
  state.lastReelUrl = null;
  state.instanceCount = 0;
  state.consecutiveEmptyBatches = 0;
  saveState(state);
  process.stderr.write(`[reel-chain-crawler] State RESET for ${pageName}\n`);

} else {
  console.error(`Unknown action: ${action}. Use: generate-task, update-state, status, reset`);
  process.exit(1);
}
