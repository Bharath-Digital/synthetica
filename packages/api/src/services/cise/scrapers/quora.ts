/**
 * Quora Answer Scraper
 * Scrapes Quora answer discussions for CISE category intelligence
 */

import type { CISESource, SourceType } from '@synthetica/shared';
import {
  getRotatingUserAgent,
  retryWithBackoff,
  stripHtml,
  extractAllByPattern,
  ScraperError,
  sleep,
} from './utils.js';

const QUORA_DOMAIN = 'quora.com';
const QUORA_SEARCH_URL = 'https://www.quora.com/search';

/** Rate limit: 1 request per 3 seconds */
const RATE_LIMIT_MS = 3000;
let lastRequestTime = 0;

/** Maximum answers per query */
const MAX_ANSWERS_PER_QUERY = 20;

/** Quora answer result */
export interface QuoraAnswer {
  questionTitle: string;
  answerText: string;
  upvotes: number;
  url: string;
}

/** Quora scraper result */
export interface QuoraScraperResult {
  answers: QuoraAnswer[];
  sources: CISESource[];
  totalScraped: number;
}

/**
 * Gets scraping headers with rotating User-Agent
 */
function getQuoraHeaders(): Record<string, string> {
  return {
    'User-Agent': getRotatingUserAgent(),
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
  };
}

/**
 * Waits for rate limit compliance
 */
async function waitForRateLimit(): Promise<void> {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;

  if (timeSinceLastRequest < RATE_LIMIT_MS) {
    const waitTime = RATE_LIMIT_MS - timeSinceLastRequest;
    await sleep(waitTime);
  }

  lastRequestTime = Date.now();
}

/**
 * Fetches a Quora search page
 */
async function fetchQuoraPage(url: string): Promise<string> {
  await waitForRateLimit();

  const response = await retryWithBackoff(
    async () => {
      const res = await fetch(url, {
        headers: getQuoraHeaders(),
        redirect: 'follow',
      });

      if (!res.ok) {
        throw new ScraperError(
          `HTTP ${res.status}: ${res.statusText}`,
          QUORA_DOMAIN,
          url,
          res.status
        );
      }

      return res;
    },
    { maxRetries: 2, baseDelayMs: 2000 }
  );

  return response.text();
}

/**
 * Parses question titles from Quora search results HTML
 */
function parseQuestionTitles(html: string): string[] {
  const titles: string[] = [];

  // Pattern to match question titles in search results
  const patterns = [
    // Modern Quora layout
    /class="[^"]*q-text[^"]*"[^>]*>([^<]+)<\/span>/gi,
    // Question links
    /<a[^>]*href="\/[^"?]+\?"[^>]*>([^<]+)</gi,
    // Alternative title patterns
    /class="[^"]*question_link[^"]*"[^>]*>([^<]+)</gi,
    /data-tooltip="[^"]*"[^>]*title="([^"]+)"/gi,
  ];

  for (const pattern of patterns) {
    const matches = extractAllByPattern(html, pattern, 1);
    for (const match of matches) {
      const cleaned = stripHtml(match).trim();
      if (
        cleaned.length > 10 &&
        cleaned.length < 500 &&
        !titles.includes(cleaned)
      ) {
        titles.push(cleaned);
      }
    }
  }

  return titles.slice(0, MAX_ANSWERS_PER_QUERY);
}

/**
 * Parses answer texts from Quora search results HTML
 */
function parseAnswerTexts(html: string): string[] {
  const answers: string[] = [];

  // Patterns to match answer content in search results
  const patterns = [
    // Answer snippets in search results
    /class="[^"]*answer[^"]*truncated[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
    // Answer content divs
    /class="[^"]*q-text[^"]*"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/gi,
    // Answer preview text
    /class="[^"]*answer_preview[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
    // Rendered markdown content
    /class="[^"]*rendered_qtext[^"]*"[^>]*>([\s\S]*?)<\/span>/gi,
  ];

  for (const pattern of patterns) {
    const matches = extractAllByPattern(html, pattern, 1);
    for (const match of matches) {
      const cleaned = stripHtml(match).trim();
      if (
        cleaned.length > 50 &&
        cleaned.length < 5000 &&
        !answers.includes(cleaned)
      ) {
        answers.push(cleaned);
      }
    }
  }

  return answers.slice(0, MAX_ANSWERS_PER_QUERY);
}

/**
 * Parses upvote counts from answer HTML
 */
function parseUpvotes(html: string): number[] {
  const upvotes: number[] = [];

  // Patterns to match upvote counts
  const patterns = [
    // Upvote count display
    /(\d+(?:\.\d+)?[KkMm]?)\s*(?:upvotes?|likes?)/gi,
    // Number followed by arrow up
    />(\d+(?:\.\d+)?[KkMm]?)<[^>]*class="[^"]*upvote/gi,
  ];

  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    const globalPattern = new RegExp(pattern.source, 'gi');
    while ((match = globalPattern.exec(html)) !== null) {
      const countStr = match[1];
      if (countStr) {
        let count = parseFloat(countStr.replace(/[KkMm]/g, ''));
        if (/[Kk]/.test(countStr)) count *= 1000;
        if (/[Mm]/.test(countStr)) count *= 1000000;
        upvotes.push(Math.round(count));
      }
    }
  }

  // Pad with zeros if fewer upvotes than answers
  while (upvotes.length < MAX_ANSWERS_PER_QUERY) {
    upvotes.push(0);
  }

  return upvotes;
}

/**
 * Converts a Quora answer to CISESource format
 */
function answerToCISESource(
  answer: QuoraAnswer,
  category: string
): CISESource {
  return {
    id: '', // Will be generated by the caller
    category,
    sourceType: 'forum' as SourceType,
    platform: 'quora.com',
    rawText: `Q: ${answer.questionTitle}\n\nA: ${answer.answerText}`,
    url: answer.url,
    scrapedAt: new Date().toISOString(),
    language: 'en',
  };
}

/**
 * Scrapes Quora for category discussions
 *
 * @param query - Search query (category or topic)
 * @param category - Category for CISE classification
 * @returns Scraped answers and CISE sources
 *
 * @example
 * ```typescript
 * const result = await scrapeQuora('best smartphones 2024', 'smartphones');
 * console.log(`Found ${result.totalScraped} answers`);
 * ```
 */
export async function scrapeQuora(
  query: string,
  category: string
): Promise<QuoraScraperResult> {
  const answers: QuoraAnswer[] = [];
  const sources: CISESource[] = [];

  try {
    // Build search URL
    const searchUrl = `${QUORA_SEARCH_URL}?q=${encodeURIComponent(query)}&type=answer`;

    // Fetch search results
    const html = await fetchQuoraPage(searchUrl);

    // Parse results
    const questionTitles = parseQuestionTitles(html);
    const answerTexts = parseAnswerTexts(html);
    const upvoteCounts = parseUpvotes(html);

    // Combine into structured answers
    const count = Math.min(
      questionTitles.length,
      answerTexts.length,
      MAX_ANSWERS_PER_QUERY
    );

    for (let i = 0; i < count; i++) {
      const questionTitle = questionTitles[i];
      const answerText = answerTexts[i];
      const upvotes = upvoteCounts[i] ?? 0;

      if (questionTitle && answerText) {
        const answer: QuoraAnswer = {
          questionTitle,
          answerText,
          upvotes,
          url: searchUrl,
        };

        answers.push(answer);
        sources.push(answerToCISESource(answer, category));
      }
    }
  } catch (error) {
    // Handle errors gracefully - return empty on block/error
    if (error instanceof ScraperError) {
      console.warn(
        `Quora scraper blocked or errored: ${error.message}`,
        error.statusCode
      );
    } else {
      console.error('Quora scraper error:', error);
    }
    // Return empty results instead of throwing
    return {
      answers: [],
      sources: [],
      totalScraped: 0,
    };
  }

  return {
    answers,
    sources,
    totalScraped: answers.length,
  };
}

/**
 * Scrapes Quora for multiple related queries
 *
 * @param queries - Array of search queries
 * @param category - Category for CISE classification
 * @returns Combined scraped answers and CISE sources
 */
export async function scrapeQuoraMultiple(
  queries: string[],
  category: string
): Promise<QuoraScraperResult> {
  const allAnswers: QuoraAnswer[] = [];
  const allSources: CISESource[] = [];
  const seenTexts = new Set<string>();

  for (const query of queries) {
    const result = await scrapeQuora(query, category);

    // Deduplicate answers
    for (let i = 0; i < result.answers.length; i++) {
      const answer = result.answers[i];
      const source = result.sources[i];
      if (answer && source) {
        const key = answer.answerText.slice(0, 100);
        if (!seenTexts.has(key)) {
          seenTexts.add(key);
          allAnswers.push(answer);
          allSources.push(source);
        }
      }
    }

    // Stay within max limit
    if (allAnswers.length >= MAX_ANSWERS_PER_QUERY) {
      break;
    }
  }

  return {
    answers: allAnswers.slice(0, MAX_ANSWERS_PER_QUERY),
    sources: allSources.slice(0, MAX_ANSWERS_PER_QUERY),
    totalScraped: Math.min(allAnswers.length, MAX_ANSWERS_PER_QUERY),
  };
}
