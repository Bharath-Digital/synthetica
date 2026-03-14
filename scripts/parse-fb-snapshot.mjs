#!/usr/bin/env node
/**
 * Parse Camoufox Snapshot — extract structured post data from FB page snapshots
 * 
 * Usage:
 *   cat snapshot.txt | node scripts/parse-fb-snapshot.mjs --page-name "BodyScience AI" --follower-count 1500
 *   node scripts/parse-fb-snapshot.mjs --input snapshot.txt --page-name "Test Page"
 *   node scripts/parse-fb-snapshot.mjs --help
 */

import { readFileSync } from 'fs';
import { createInterface } from 'readline';

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage:
  cat snapshot.txt | node scripts/parse-fb-snapshot.mjs [options]
  node scripts/parse-fb-snapshot.mjs --input <file> [options]

Options:
  --input <file>          Input snapshot file (or read stdin)
  --page-name <name>      Page name for metadata
  --follower-count <n>    Follower count for viral score calculation
  --help                  Show this help`);
  process.exit(0);
}

const getArg = (name) => {
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
};

const inputFile = getArg('--input');
const pageName = getArg('--page-name') || 'Unknown Page';
const followerCount = parseInt(getArg('--follower-count') || '0') || 0;

function parseSnapshot(text) {
  const posts = [];
  
  // Find reel/post URLs
  const reelPattern = /\/url:\s*(https:\/\/www\.facebook\.com\/reel\/\d+[^\s]*)/g;
  const postPattern = /\/url:\s*(https:\/\/www\.facebook\.com\/[^/]+\/posts\/[^\s]+)/g;
  
  // Find engagement counts
  const likePattern = /button "Like: (\d+[\d,]*)\s*(?:person|people)"/g;
  const commentPattern = /(\d+[\d,]*)\s*comment/gi;
  const sharePattern = /(\d+[\d,]*)\s*share/gi;
  
  // Find dates
  const datePattern = /link "(\d{1,2}\s+\w+(?:\s+at\s+\d{1,2}:\d{2})?|\d{1,2}\s+\w+)"/g;

  // Split into article sections
  const articles = text.split(/\n\s*-\s*article:/);
  
  for (const article of articles) {
    if (!article.trim()) continue;
    
    // Extract reel/post URL
    let url = null;
    const reelMatch = article.match(/\/url:\s*(https:\/\/www\.facebook\.com\/reel\/\d+)/);
    const postMatch = article.match(/\/url:\s*(https:\/\/www\.facebook\.com\/[^/]+\/posts\/[^\s?]+)/);
    const permalinkMatch = article.match(/\/url:\s*(https:\/\/www\.facebook\.com\/permalink\.php\?[^\s]+)/);
    const videoMatch = article.match(/\/url:\s*(https:\/\/www\.facebook\.com\/[^/]+\/videos\/\d+)/);
    const pfbidMatch = article.match(/\/url:\s*(https:\/\/www\.facebook\.com\/[^/]+\/[^/]*pfbid[^\s?]+)/);
    const watchMatch = article.match(/\/url:\s*(https:\/\/www\.facebook\.com\/watch\/?\?v=\d+)/);
    
    if (reelMatch) {
      url = reelMatch[1];
    } else if (postMatch) {
      url = postMatch[1];
    } else if (permalinkMatch) {
      url = permalinkMatch[1];
    } else if (videoMatch) {
      url = videoMatch[1];
    } else if (pfbidMatch) {
      url = pfbidMatch[1];
    } else if (watchMatch) {
      url = watchMatch[1];
    }
    
    if (!url) continue;
    
    // Determine type
    const type = url.includes('/reel/') ? 'reel' 
      : url.includes('/videos/') || url.includes('/watch') ? 'video'
      : 'post';
    
    // Extract likes
    let likes = 0;
    const likeMatch = article.match(/button "Like: (\d[\d,]*)\s*(?:person|people)"/);
    if (likeMatch) {
      likes = parseInt(likeMatch[1].replace(/,/g, '')) || 0;
    }
    
    // Extract comments
    let comments = 0;
    const commentMatch = article.match(/(\d[\d,]*)\s*comment/i);
    if (commentMatch) {
      comments = parseInt(commentMatch[1].replace(/,/g, '')) || 0;
    }
    
    // Extract shares
    let shares = 0;
    const shareMatch = article.match(/(\d[\d,]*)\s*share/i);
    if (shareMatch) {
      shares = parseInt(shareMatch[1].replace(/,/g, '')) || 0;
    }
    
    // Extract date text
    let dateText = null;
    const dateMatch = article.match(/link "(\d{1,2}\s+\w+(?:\s+at\s+\d{1,2}:\d{2})?)"/);
    if (dateMatch) dateText = dateMatch[1];
    
    // Extract caption
    let caption = null;
    const textMatch = article.match(/text:\s*(.+?)(?:\n|$)/);
    if (textMatch && !textMatch[1].startsWith('"All reactions')) {
      caption = textMatch[1].trim().slice(0, 500);
    }
    
    // Calculate viral score
    const rawEngagement = likes + shares * 3 + comments * 2;
    const viralScore = followerCount > 0 ? rawEngagement / followerCount : 0;
    
    // Dedupe by URL
    if (!posts.find(p => p.url === url)) {
      posts.push({
        url,
        type,
        likes,
        comments,
        shares,
        caption,
        dateText,
        rawEngagement,
        viralScore: Math.round(viralScore * 10000) / 10000,
        pageName,
        followerCount,
      });
    }
  }
  
  return posts;
}

async function main() {
  let text;
  
  if (inputFile) {
    text = readFileSync(inputFile, 'utf-8');
  } else {
    // Read from stdin
    const lines = [];
    const rl = createInterface({ input: process.stdin });
    for await (const line of rl) {
      lines.push(line);
    }
    text = lines.join('\n');
  }
  
  const posts = parseSnapshot(text);
  console.log(JSON.stringify(posts, null, 2));
  process.stderr.write(`[parse-fb-snapshot] Extracted ${posts.length} posts from ${pageName}\n`);
}

main().catch(err => {
  process.stderr.write(`[parse-fb-snapshot] Fatal: ${err.message}\n`);
  process.exit(1);
});
