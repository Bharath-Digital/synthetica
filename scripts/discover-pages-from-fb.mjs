#!/usr/bin/env node

import { mkdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';

const DEFAULT_API_URL =
  process.env.SYNTHETICA_API_URL || 'https://synthetica-api.ashwinsokke.workers.dev';
const ALLOWED_OPTIONS = new Set([
  'keywords',
  'org-id',
  'max-per-keyword',
  'delay',
  'output',
  'api-url',
  'help',
]);

function getTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function defaultOutputPath() {
  return `/tmp/discovered-pages-${getTimestamp()}.json`;
}

function printUsage() {
  console.error(`Usage:
  node scripts/discover-pages-from-fb.mjs --keywords "fitness india,home workout,healthy recipes" --org-id <org_id> --max-per-keyword 20

Options:
  --keywords           Required. Comma-separated Facebook page search keywords
  --org-id             Required. Organization ID
  --max-per-keyword    Optional. Max pages to discover per keyword (default: 20)
  --delay              Optional. Delay between keywords in ms (default: 30000)
  --output             Optional. Output JSON file path (default: /tmp/discovered-pages-{timestamp}.json)
  --api-url            Optional. API URL (default: SYNTHETICA_API_URL env or ${DEFAULT_API_URL})
  --help               Show this help text
`);
}

function parseCli(argv) {
  const options = {
    'max-per-keyword': '20',
    delay: '30000',
    output: defaultOutputPath(),
    'api-url': DEFAULT_API_URL,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === '--help') {
      printUsage();
      process.exit(0);
    }

    if (!token.startsWith('--')) {
      throw new Error(`Unexpected argument: ${token}`);
    }

    const key = token.slice(2);
    if (!key) {
      throw new Error('Invalid empty option name');
    }

    if (!ALLOWED_OPTIONS.has(key)) {
      throw new Error(`Unknown option: --${key}`);
    }

    const value = argv[index + 1];
    if (value == null || value.startsWith('--')) {
      throw new Error(`Missing value for --${key}`);
    }

    options[key] = value;
    index += 1;
  }

  return options;
}

function parseInteger(name, value, minimum) {
  if (value == null || value === '') {
    throw new Error(`--${name} is required`);
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error(`--${name} must be an integer >= ${minimum}`);
  }

  return parsed;
}

function parseKeywords(rawKeywords) {
  if (!rawKeywords) {
    throw new Error('--keywords is required');
  }

  const keywords = rawKeywords
    .split(',')
    .map((keyword) => keyword.trim())
    .filter(Boolean);

  if (keywords.length === 0) {
    throw new Error('--keywords must include at least one non-empty keyword');
  }

  return keywords;
}

function getDirname(filePath) {
  const separatorIndex = filePath.lastIndexOf('/');
  if (separatorIndex <= 0) {
    return '.';
  }

  return filePath.slice(0, separatorIndex);
}

function ensureParentDirectory(filePath) {
  const directory = getDirname(filePath);
  mkdirSync(directory, { recursive: true });
}

function buildInstructions({ keyword, searchUrl, maxPerKeyword, orgId, apiUrl }) {
  return [
    `Use Camoufox to discover up to ${maxPerKeyword} Facebook pages for the keyword "${keyword}".`,
    `Navigate to ${searchUrl}.`,
    'If a login or signup modal blocks the page, dismiss it without logging in.',
    `Scroll the results feed until ${maxPerKeyword} viable page cards are visible or the feed stops loading new results.`,
    'For each discovered page card, extract the page name, canonical page URL, page category, and follower count text.',
    'Open each discovered page in a new tab and collect 2-3 recent sample posts.',
    'For each sample post, capture the post URL, post text snippet, post type if visible, and visible engagement text if present.',
    `Return the data tagged with orgId "${orgId}" and keyword "${keyword}".`,
    `If results are submitted to an API later, use ${apiUrl} as the base endpoint.`,
  ].join(' ');
}

function buildTask({ keyword, orgId, maxPerKeyword, delayMs, apiUrl }) {
  const searchUrl = `https://www.facebook.com/search/pages/?q=${encodeURIComponent(keyword)}`;

  return {
    keyword,
    orgId,
    searchUrl,
    maxResults: maxPerKeyword,
    delayAfterCompletionMs: delayMs,
    instructions: buildInstructions({ keyword, searchUrl, maxPerKeyword, orgId, apiUrl }),
    extractionSchema: {
      page: ['name', 'url', 'category', 'followerCount'],
      samplePosts: ['postUrl', 'textSnippet', 'postType', 'engagementText'],
      samplePostsPerPage: {
        min: 2,
        max: 3,
      },
    },
  };
}

function buildPayload({ keywords, orgId, maxPerKeyword, delayMs, apiUrl }) {
  return {
    keywords,
    orgId,
    maxPerKeyword,
    delayMs,
    apiUrl,
    tasks: keywords.map((keyword) =>
      buildTask({ keyword, orgId, maxPerKeyword, delayMs, apiUrl })
    ),
    generatedAt: new Date().toISOString(),
  };
}

function printSummary({ payload, outputPath }) {
  console.log(`Generated ${payload.tasks.length} Facebook discovery task(s)`);
  console.log(`Org ID: ${payload.orgId}`);
  console.log(`API URL: ${payload.apiUrl}`);
  console.log(`Max pages per keyword: ${payload.maxPerKeyword}`);
  console.log(`Delay between keywords: ${payload.delayMs}ms`);
  console.log(`Output: ${outputPath}`);
  console.log('Keywords:');

  for (const task of payload.tasks) {
    console.log(`- ${task.keyword} -> ${task.searchUrl}`);
  }
}

function main() {
  const options = parseCli(process.argv.slice(2));
  const keywords = parseKeywords(options.keywords);
  const orgId = options['org-id'];
  const maxPerKeyword = parseInteger('max-per-keyword', options['max-per-keyword'], 1);
  const delayMs = parseInteger('delay', options.delay, 0);
  const outputPath = options.output;
  const apiUrl = options['api-url'];

  if (!orgId || !orgId.trim()) {
    throw new Error('--org-id is required');
  }

  if (!outputPath || !outputPath.trim()) {
    throw new Error('--output must be a non-empty file path');
  }

  if (!apiUrl || !apiUrl.trim()) {
    throw new Error('--api-url must be a non-empty URL');
  }

  const payload = buildPayload({
    keywords,
    orgId: orgId.trim(),
    maxPerKeyword,
    delayMs,
    apiUrl: apiUrl.trim(),
  });

  ensureParentDirectory(outputPath);
  writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  printSummary({ payload, outputPath });
}

try {
  main();
} catch (error) {
  console.error(`[discover-pages-from-fb] ${error.message}`);
  printUsage();
  process.exit(1);
}
