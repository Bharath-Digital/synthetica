#!/usr/bin/env node
/**
 * Synthetica Media Download Script
 * 
 * Downloads Facebook reel/post videos using yt-dlp and extracts thumbnails.
 * 
 * Usage:
 *   node scripts/download-media.mjs --url "https://www.facebook.com/reel/123" --output-dir ./downloads
 *   echo "url1\nurl2" | node scripts/download-media.mjs --batch --output-dir ./downloads
 *   node scripts/download-media.mjs --help
 * 
 * Exit codes: 0=success, 1=download failed, 2=thumbnail failed
 */

import { execFileSync } from 'child_process';
import { existsSync, mkdirSync, statSync, createReadStream } from 'fs';
import { join, basename } from 'path';
import { createInterface } from 'readline';

const args = process.argv.slice(2);
const log = (msg) => process.stderr.write(`[download-media] ${msg}\n`);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage:
  node scripts/download-media.mjs --url <facebook_url> [--output-dir <dir>]
  echo "urls..." | node scripts/download-media.mjs --batch [--output-dir <dir>]

Options:
  --url <url>         Facebook reel/post URL to download
  --output-dir <dir>  Output directory (default: ./downloads)
  --batch             Read URLs from stdin, one per line
  --help              Show this help

Exit codes:
  0  Success
  1  Download failed
  2  Thumbnail extraction failed`);
  process.exit(0);
}

const getArg = (name) => {
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
};

const outputDir = getArg('--output-dir') || './downloads';
const singleUrl = getArg('--url');
const batchMode = args.includes('--batch');

if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true });

async function downloadMedia(url) {
  const ts = Date.now();
  const safeId = url.replace(/[^a-zA-Z0-9]/g, '_').slice(-60);
  const videoFile = join(outputDir, `${safeId}_${ts}.mp4`);
  const thumbFile = join(outputDir, `${safeId}_${ts}_thumb.jpg`);

  log(`Downloading: ${url}`);

  // Download video with yt-dlp
  try {
    execFileSync('yt-dlp', ['-f', 'best[ext=mp4]/best', '--no-playlist', '-o', videoFile, url],
      { stdio: ['pipe', 'pipe', 'pipe'], timeout: 120000 }
    );
  } catch (err) {
    log(`Download failed: ${err.message}`);
    return { success: false, error: 'download_failed', url, exitCode: 1 };
  }

  if (!existsSync(videoFile)) {
    log(`Video file not found after download`);
    return { success: false, error: 'file_not_found', url, exitCode: 1 };
  }

  // Get video metadata
  let width = 0, height = 0, duration = 0;
  try {
    const probe = execFileSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_streams', '-show_format', videoFile],
      { encoding: 'utf-8', timeout: 30000 }
    );
    const data = JSON.parse(probe);
    const videoStream = data.streams?.find(s => s.codec_type === 'video');
    if (videoStream) {
      width = parseInt(videoStream.width) || 0;
      height = parseInt(videoStream.height) || 0;
    }
    duration = parseFloat(data.format?.duration) || 0;
  } catch (err) {
    log(`Probe warning: ${err.message}`);
  }

  // Extract thumbnail at 2 seconds
  try {
    const seekTime = Math.min(2, duration > 0 ? duration / 2 : 2);
    execFileSync('ffmpeg', ['-y', '-ss', String(seekTime), '-i', videoFile, '-vframes', '1', '-q:v', '2', thumbFile],
      { stdio: ['pipe', 'pipe', 'pipe'], timeout: 30000 }
    );
  } catch (err) {
    log(`Thumbnail extraction failed: ${err.message}`);
    const fileSize = existsSync(videoFile) ? statSync(videoFile).size : 0;
    return {
      success: true,
      url,
      videoPath: videoFile,
      thumbnailPath: null,
      width, height, duration, fileSize,
      warning: 'thumbnail_failed',
      exitCode: 2,
    };
  }

  const fileSize = statSync(videoFile).size;
  const result = {
    success: true,
    url,
    videoPath: videoFile,
    thumbnailPath: existsSync(thumbFile) ? thumbFile : null,
    width, height, duration, fileSize,
    exitCode: 0,
  };

  log(`Done: ${width}x${height}, ${duration.toFixed(1)}s, ${(fileSize / 1024 / 1024).toFixed(1)}MB`);
  return result;
}

async function main() {
  if (batchMode) {
    const rl = createInterface({ input: process.stdin });
    const results = [];
    for await (const line of rl) {
      const url = line.trim();
      if (!url || url.startsWith('#')) continue;
      const result = await downloadMedia(url);
      results.push(result);
      // Output each result as it completes
      process.stdout.write(JSON.stringify(result) + '\n');
    }
    log(`Batch complete: ${results.length} URLs processed, ${results.filter(r => r.success).length} succeeded`);
    const hasFailures = results.some(r => !r.success);
    process.exit(hasFailures ? 1 : 0);
  } else if (singleUrl) {
    const result = await downloadMedia(singleUrl);
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.exitCode || 0);
  } else {
    log('Error: Provide --url or --batch. Use --help for usage.');
    process.exit(1);
  }
}

main().catch(err => {
  log(`Fatal: ${err.message}`);
  process.exit(1);
});
