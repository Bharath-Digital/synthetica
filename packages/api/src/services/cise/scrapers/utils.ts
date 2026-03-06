/**
 * CISE Scraper Utilities
 * CF Workers compatible utilities for web scraping
 */

/** Maximum size for deduplication LRU cache */
const MAX_DEDUP_CACHE_SIZE = 10000;

/** User-Agent strings for rotation */
const USER_AGENTS: readonly string[] = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.0.0',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
] as const;

let userAgentIndex = 0;

/**
 * Gets a rotating User-Agent header
 * @returns A User-Agent string from the rotation pool
 */
export function getRotatingUserAgent(): string {
  const agent = USER_AGENTS[userAgentIndex]!;
  userAgentIndex = (userAgentIndex + 1) % USER_AGENTS.length;
  return agent;
}

/**
 * Returns common headers for scraping requests
 * @returns Headers object with User-Agent and common browser headers
 */
export function getScrapingHeaders(): Record<string, string> {
  return {
    'User-Agent': getRotatingUserAgent(),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-IN,en-GB;q=0.9,en-US;q=0.8,en;q=0.7,hi;q=0.6',
    'Accept-Encoding': 'gzip, deflate, br',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
  };
}

/** Retry configuration */
export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
};

/**
 * Executes an async function with exponential backoff retry
 * @param fn - The async function to execute
 * @param config - Retry configuration
 * @returns The result of the function
 * @throws The last error if all retries fail
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  config: Partial<RetryConfig> = {}
): Promise<T> {
  const { maxRetries, baseDelayMs, maxDelayMs } = { ...DEFAULT_RETRY_CONFIG, ...config };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt === maxRetries) {
        break;
      }

      // Exponential backoff with jitter
      const delay = Math.min(
        baseDelayMs * Math.pow(2, attempt) + Math.random() * 1000,
        maxDelayMs
      );

      await sleep(delay);
    }
  }

  throw lastError ?? new Error('Retry failed');
}

/**
 * Sleep for a given duration (CF Workers compatible)
 * @param ms - Duration in milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Rate limiter state per domain */
interface RateLimiterState {
  lastRequestTime: number;
  minIntervalMs: number;
}

const rateLimiters = new Map<string, RateLimiterState>();

/** Domain-specific rate limits (requests per second) */
const DOMAIN_RATE_LIMITS: Record<string, number> = {
  'amazon.in': 1,    // 1 request per second
  'flipkart.com': 2, // 2 requests per second
};

/**
 * Initializes rate limiter for a domain
 * @param domain - The domain to rate limit
 */
export function initRateLimiter(domain: string): void {
  const rps = DOMAIN_RATE_LIMITS[domain] ?? 1;
  rateLimiters.set(domain, {
    lastRequestTime: 0,
    minIntervalMs: 1000 / rps,
  });
}

/**
 * Waits if necessary to respect rate limits for a domain
 * @param domain - The domain to check rate limit for
 */
export async function waitForRateLimit(domain: string): Promise<void> {
  let state = rateLimiters.get(domain);

  if (!state) {
    initRateLimiter(domain);
    state = rateLimiters.get(domain)!;
  }

  const now = Date.now();
  const timeSinceLastRequest = now - state.lastRequestTime;

  if (timeSinceLastRequest < state.minIntervalMs) {
    const waitTime = state.minIntervalMs - timeSinceLastRequest;
    await sleep(waitTime);
  }

  state.lastRequestTime = Date.now();
}

/** Pre-compiled regex patterns for HTML stripping (optimization) */
const HTML_STRIP_PATTERNS = {
  scriptStyle: /<(script|style)[^>]*>[\s\S]*?<\/\1>/gi,
  tags: /<[^>]+>/g,
  whitespace: /\s+/g,
} as const;

/** HTML entity decode map */
const HTML_ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
};

/**
 * Strips HTML tags and normalizes whitespace
 * Optimized with pre-compiled regex patterns
 * @param html - The HTML string to clean
 * @returns Plain text with normalized whitespace
 */
export function stripHtml(html: string): string {
  // Remove script and style elements in one pass
  let result = html.replace(HTML_STRIP_PATTERNS.scriptStyle, '');

  // Remove HTML tags
  result = result.replace(HTML_STRIP_PATTERNS.tags, ' ');

  // Decode common HTML entities
  for (const [entity, char] of Object.entries(HTML_ENTITIES)) {
    result = result.split(entity).join(char);
  }

  // Decode numeric entities
  result = result.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)));

  // Normalize whitespace
  return result.replace(HTML_STRIP_PATTERNS.whitespace, ' ').trim();
}

/**
 * Extracts text content from an element by selector pattern
 * Uses regex-based extraction (no DOM parser needed for CF Workers)
 * @param html - The HTML string to search
 * @param pattern - Regex pattern to match content
 * @param group - Capture group index (default 1)
 * @returns The extracted text or null
 */
export function extractByPattern(
  html: string,
  pattern: RegExp,
  group: number = 1
): string | null {
  const match = html.match(pattern);
  if (match && match[group]) {
    return stripHtml(match[group]);
  }
  return null;
}

/**
 * Extracts all matches from HTML using a pattern
 * @param html - The HTML string to search
 * @param pattern - Regex pattern with global flag
 * @param group - Capture group index (default 1)
 * @returns Array of extracted text values
 */
export function extractAllByPattern(
  html: string,
  pattern: RegExp,
  group: number = 1
): string[] {
  const results: string[] = [];
  const globalPattern = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');

  let match: RegExpExecArray | null;
  while ((match = globalPattern.exec(html)) !== null) {
    if (match[group]) {
      results.push(stripHtml(match[group]));
    }
  }

  return results;
}

/**
 * Creates a content hash for deduplication (using Web Crypto API)
 * @param content - The content to hash
 * @returns A hex string hash
 */
export async function createContentHash(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content.toLowerCase().trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Simple LRU cache for deduplication with bounded size.
 * Uses a Map which maintains insertion order in JS.
 */
class LRUCache {
  private cache = new Map<string, boolean>();
  private readonly maxSize: number;

  constructor(maxSize: number) {
    this.maxSize = maxSize;
  }

  has(key: string): boolean {
    if (this.cache.has(key)) {
      // Move to end (most recently used)
      this.cache.delete(key);
      this.cache.set(key, true);
      return true;
    }
    return false;
  }

  add(key: string): void {
    // If at capacity, remove oldest entry (first in Map)
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) {
        this.cache.delete(firstKey);
      }
    }
    this.cache.set(key, true);
  }

  clear(): void {
    this.cache.clear();
  }
}

/** LRU cache for seen content hashes (bounded to prevent memory leaks) */
const seenHashes = new LRUCache(MAX_DEDUP_CACHE_SIZE);

/**
 * Checks if content is a duplicate based on hash
 * Uses LRU cache with max 10000 entries to prevent memory exhaustion
 * @param content - The content to check
 * @returns True if content is a duplicate
 */
export async function isDuplicate(content: string): Promise<boolean> {
  const hash = await createContentHash(content);
  if (seenHashes.has(hash)) {
    return true;
  }
  seenHashes.add(hash);
  return false;
}

/**
 * Clears the deduplication cache
 */
export function clearDeduplicationCache(): void {
  seenHashes.clear();
}

/**
 * Parses a date string in various formats to ISO string
 * @param dateStr - The date string to parse
 * @returns ISO date string or null if parsing fails (never returns original string to ensure consistent types)
 */
export function parseReviewDate(dateStr: string): string | null {
  if (!dateStr || typeof dateStr !== 'string') {
    return null;
  }

  // Common date formats from Indian e-commerce sites
  const patterns: Array<{ regex: RegExp; handler: (match: RegExpMatchArray) => Date | null }> = [
    // "Reviewed in India on 15 December 2024"
    {
      regex: /(\d{1,2})\s+(\w+)\s+(\d{4})/i,
      handler: (m) => {
        const months: Record<string, number> = {
          january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
          july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
        };
        const day = parseInt(m[1]!, 10);
        const month = m[2] ? months[m[2].toLowerCase()] : undefined;
        const year = parseInt(m[3]!, 10);
        if (month !== undefined) {
          return new Date(year, month, day);
        }
        return null;
      },
    },
    // "15/12/2024" or "15-12-2024"
    {
      regex: /(\d{1,2})[/-](\d{1,2})[/-](\d{4})/,
      handler: (m) => new Date(parseInt(m[3]!, 10), parseInt(m[2]!, 10) - 1, parseInt(m[1]!, 10)),
    },
    // "Dec 15, 2024"
    {
      regex: /(\w{3})\s+(\d{1,2}),?\s+(\d{4})/i,
      handler: (m) => {
        const months: Record<string, number> = {
          jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
          jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
        };
        const month = m[1] ? months[m[1].toLowerCase()] : undefined;
        if (month !== undefined) {
          return new Date(parseInt(m[3]!, 10), month, parseInt(m[2]!, 10));
        }
        return null;
      },
    },
  ];

  for (const { regex, handler } of patterns) {
    const match = dateStr.match(regex);
    if (match) {
      const date = handler(match);
      if (date && !isNaN(date.getTime())) {
        return date.toISOString();
      }
    }
  }

  return null;
}

/**
 * Classifies a review based on star rating
 * @param rating - The star rating (1-5)
 * @returns 'objection' for 1-2 stars, 'driver' for 4-5 stars, 'neutral' for 3 stars
 */
export function classifyReviewSentiment(rating: number): 'objection' | 'driver' | 'neutral' {
  if (rating <= 2) {
    return 'objection';
  }
  if (rating >= 4) {
    return 'driver';
  }
  return 'neutral';
}

/** Review data extracted from e-commerce platforms */
export interface ScrapedReview {
  reviewerName: string;
  rating: number;
  title: string;
  body: string;
  date: string;
  verifiedPurchase: boolean;
  sentiment: 'objection' | 'driver' | 'neutral';
  platform: string;
  url: string;
}

/** Scraper error with context */
export class ScraperError extends Error {
  constructor(
    message: string,
    public readonly platform: string,
    public readonly url: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = 'ScraperError';
  }
}
