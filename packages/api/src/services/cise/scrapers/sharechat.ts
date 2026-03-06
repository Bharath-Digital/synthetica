/**
 * ShareChat Scraper
 *
 * Web scraper for ShareChat - India's vernacular social platform.
 * Extracts trending posts and hashtag searches across Indian languages.
 */

import type { CISESource } from '@synthetica/shared';
import {
  sleep,
  retryWithBackoff,
  getRotatingUserAgent,
  stripHtml,
  extractAllByPattern,
  ScraperError,
} from './utils.js';

/** ShareChat post data structure */
export interface ShareChatPost {
  id: string;
  text: string;
  language: ShareChatLanguage;
  creatorId: string;
  creatorName: string;
  creatorHandle?: string;
  likes: number;
  shares: number;
  comments: number;
  views?: number;
  mediaType: 'text' | 'image' | 'video' | 'audio';
  hashtags: string[];
  createdAt: string;
  url: string;
}

/** Supported ShareChat languages */
export type ShareChatLanguage =
  | 'hindi'
  | 'tamil'
  | 'telugu'
  | 'kannada'
  | 'malayalam'
  | 'bengali'
  | 'marathi'
  | 'gujarati'
  | 'punjabi'
  | 'odia'
  | 'english';

/** Language code mapping */
const LANGUAGE_CODES: Record<ShareChatLanguage, string> = {
  hindi: 'hi',
  tamil: 'ta',
  telugu: 'te',
  kannada: 'kn',
  malayalam: 'ml',
  bengali: 'bn',
  marathi: 'mr',
  gujarati: 'gu',
  punjabi: 'pa',
  odia: 'or',
  english: 'en',
};

/** Reverse language code mapping */
const CODE_TO_LANGUAGE: Record<string, ShareChatLanguage> = Object.fromEntries(
  Object.entries(LANGUAGE_CODES).map(([lang, code]) => [code, lang as ShareChatLanguage])
) as Record<string, ShareChatLanguage>;

/** ShareChat scraper configuration */
export interface ShareChatScraperConfig {
  /** Languages to scrape (default: Hindi, Tamil, Telugu, Kannada, Malayalam) */
  languages?: ShareChatLanguage[];
  /** Category for classification */
  category: string;
  /** Search terms or hashtags */
  searchTerms?: string[];
  /** Maximum posts per language (default: 50) */
  maxPostsPerLanguage?: number;
  /** Include trending posts (default: true) */
  includeTrending?: boolean;
  /** Request timeout in ms (default: 10000) */
  timeoutMs?: number;
}

/** ShareChat scraper result */
export interface ShareChatScraperResult {
  posts: ShareChatPost[];
  sources: CISESource[];
  totalScraped: number;
  languageBreakdown: Record<ShareChatLanguage, number>;
}

/** User-Agent pool for ShareChat (mobile preferred) */
const MOBILE_USER_AGENTS = [
  'Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 12; Redmi Note 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.6045.163 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; OnePlus 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 11; RMX3360) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.5993.111 Mobile Safari/537.36',
];

let mobileAgentIndex = 0;

function getRotatingMobileUserAgent(): string {
  const agent = MOBILE_USER_AGENTS[mobileAgentIndex % MOBILE_USER_AGENTS.length]!;
  mobileAgentIndex++;
  return agent;
}

// Rate limiting: 1 request per 5 seconds
const REQUEST_INTERVAL_MS = 5000;
let lastRequestTime = 0;

/**
 * Waits for rate limit interval
 */
async function waitForRateLimit(): Promise<void> {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;

  if (timeSinceLastRequest < REQUEST_INTERVAL_MS) {
    const waitTime = REQUEST_INTERVAL_MS - timeSinceLastRequest;
    await sleep(waitTime);
  }

  lastRequestTime = Date.now();
}

/**
 * Gets scraping headers for ShareChat
 */
function getShareChatHeaders(): Record<string, string> {
  return {
    'User-Agent': getRotatingMobileUserAgent(),
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-IN,hi;q=0.9,en-GB;q=0.8,en-US;q=0.7',
    'Accept-Encoding': 'gzip, deflate, br',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
    Connection: 'keep-alive',
  };
}

/**
 * Extracts post ID from various ShareChat URL formats
 */
function extractPostId(url: string): string | null {
  // URL formats: /post/*, /video/*, /audio/*
  const match = url.match(/\/(post|video|audio)\/([a-zA-Z0-9_-]+)/);
  return match?.[2] ?? null;
}

/**
 * Parses engagement count from formatted strings like "1.2K", "3.5M"
 */
function parseEngagementCount(text: string): number {
  const cleaned = text.replace(/[,\s]/g, '').toLowerCase();
  const match = cleaned.match(/^([\d.]+)([kmb])?$/);

  if (!match) return 0;

  let value = parseFloat(match[1] ?? '0');
  const suffix = match[2];

  switch (suffix) {
    case 'k':
      value *= 1000;
      break;
    case 'm':
      value *= 1000000;
      break;
    case 'b':
      value *= 1000000000;
      break;
  }

  return Math.round(value);
}

/**
 * Extracts hashtags from text
 */
function extractHashtags(text: string): string[] {
  const matches = text.match(/#[\w\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0B00-\u0B7F\u0C00-\u0C7F\u0D00-\u0D7F]+/g);
  return matches ?? [];
}

/**
 * Detects language from text content
 */
function detectLanguage(text: string): ShareChatLanguage {
  // Unicode ranges for Indian scripts
  const scriptPatterns: Array<{ lang: ShareChatLanguage; pattern: RegExp }> = [
    { lang: 'hindi', pattern: /[\u0900-\u097F]/ }, // Devanagari
    { lang: 'tamil', pattern: /[\u0B80-\u0BFF]/ },
    { lang: 'telugu', pattern: /[\u0C00-\u0C7F]/ },
    { lang: 'kannada', pattern: /[\u0C80-\u0CFF]/ },
    { lang: 'malayalam', pattern: /[\u0D00-\u0D7F]/ },
    { lang: 'bengali', pattern: /[\u0980-\u09FF]/ },
    { lang: 'gujarati', pattern: /[\u0A80-\u0AFF]/ },
    { lang: 'punjabi', pattern: /[\u0A00-\u0A7F]/ }, // Gurmukhi
    { lang: 'odia', pattern: /[\u0B00-\u0B7F]/ },
    { lang: 'marathi', pattern: /[\u0900-\u097F]/ }, // Also Devanagari
  ];

  for (const { lang, pattern } of scriptPatterns) {
    if (pattern.test(text)) {
      return lang;
    }
  }

  return 'english';
}

/**
 * Fetches and parses a ShareChat page
 */
async function fetchShareChatPage(
  url: string,
  timeoutMs: number = 10000
): Promise<string> {
  await waitForRateLimit();

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await retryWithBackoff(
      async () => {
        const res = await fetch(url, {
          method: 'GET',
          headers: getShareChatHeaders(),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new ScraperError(
            `ShareChat fetch error: ${res.status}`,
            'sharechat',
            url,
            res.status
          );
        }

        return res.text();
      },
      { maxRetries: 3, baseDelayMs: 5000, maxDelayMs: 30000 }
    );

    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Parses ShareChat HTML to extract posts
 * Note: This uses regex-based parsing as ShareChat uses dynamic rendering
 */
function parseShareChatPosts(html: string, language: ShareChatLanguage): ShareChatPost[] {
  const posts: ShareChatPost[] = [];

  // Pattern for post containers (these patterns may need adjustment based on actual HTML)
  // ShareChat uses various class names and data attributes

  // Try to find JSON data embedded in the page
  const jsonDataPattern = /<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi;
  let jsonMatch: RegExpExecArray | null;

  while ((jsonMatch = jsonDataPattern.exec(html)) !== null) {
    try {
      const jsonStr = jsonMatch[1];
      if (jsonStr?.includes('postId') || jsonStr?.includes('shareCount')) {
        const data = JSON.parse(jsonStr) as Record<string, unknown>;
        const extractedPosts = extractPostsFromJson(data, language);
        posts.push(...extractedPosts);
      }
    } catch {
      // Invalid JSON, continue
    }
  }

  // Fallback: Parse HTML structure
  if (posts.length === 0) {
    const postPattern =
      /data-postid="([^"]+)"[\s\S]*?class="post-text"[^>]*>([\s\S]*?)<\/div>[\s\S]*?class="like-count"[^>]*>([\d.KMkm]+)/gi;

    let match: RegExpExecArray | null;
    while ((match = postPattern.exec(html)) !== null) {
      const postId = match[1] ?? `sc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const text = stripHtml(match[2] ?? '');
      const likes = parseEngagementCount(match[3] ?? '0');

      if (text.length < 10) continue; // Skip too short posts

      posts.push({
        id: postId,
        text,
        language,
        creatorId: 'unknown',
        creatorName: 'ShareChat User',
        likes,
        shares: 0,
        comments: 0,
        mediaType: 'text',
        hashtags: extractHashtags(text),
        createdAt: new Date().toISOString(),
        url: `https://sharechat.com/post/${postId}`,
      });
    }
  }

  // Additional pattern for different HTML structure
  const cardPattern =
    /<div[^>]*class="[^"]*post-card[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/gi;
  const cardMatches = extractAllByPattern(html, cardPattern, 1);

  for (const cardHtml of cardMatches) {
    const idMatch = cardHtml.match(/data-id="([^"]+)"/);
    const textMatch = cardHtml.match(/<p[^>]*class="[^"]*caption[^"]*"[^>]*>([\s\S]*?)<\/p>/i);
    const likesMatch = cardHtml.match(/(\d+(?:\.\d+)?[KkMm]?)\s*(?:likes?|hearts?)/i);
    const sharesMatch = cardHtml.match(/(\d+(?:\.\d+)?[KkMm]?)\s*shares?/i);
    const commentsMatch = cardHtml.match(/(\d+(?:\.\d+)?[KkMm]?)\s*comments?/i);

    const postId = idMatch?.[1] ?? `sc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const text = textMatch ? stripHtml(textMatch[1] ?? '') : '';

    if (text.length < 10) continue;

    // Avoid duplicates
    if (posts.some((p) => p.id === postId || p.text === text)) continue;

    posts.push({
      id: postId,
      text,
      language: detectLanguage(text) || language,
      creatorId: 'unknown',
      creatorName: 'ShareChat User',
      likes: parseEngagementCount(likesMatch?.[1] ?? '0'),
      shares: parseEngagementCount(sharesMatch?.[1] ?? '0'),
      comments: parseEngagementCount(commentsMatch?.[1] ?? '0'),
      mediaType: cardHtml.includes('video') ? 'video' : cardHtml.includes('image') ? 'image' : 'text',
      hashtags: extractHashtags(text),
      createdAt: new Date().toISOString(),
      url: `https://sharechat.com/post/${postId}`,
    });
  }

  return posts;
}

/**
 * Extracts posts from embedded JSON data
 */
function extractPostsFromJson(
  data: Record<string, unknown>,
  language: ShareChatLanguage
): ShareChatPost[] {
  const posts: ShareChatPost[] = [];

  // Recursive function to find post-like objects
  function findPosts(obj: unknown): void {
    if (typeof obj !== 'object' || obj === null) return;

    const record = obj as Record<string, unknown>;

    // Check if this looks like a post object
    if (
      typeof record['postId'] === 'string' ||
      (typeof record['text'] === 'string' && typeof record['likeCount'] === 'number')
    ) {
      const postId =
        (record['postId'] as string) ||
        (record['id'] as string) ||
        `sc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const text =
        (record['text'] as string) ||
        (record['caption'] as string) ||
        (record['description'] as string) ||
        '';

      if (text.length >= 10) {
        posts.push({
          id: postId,
          text,
          language: detectLanguage(text) || language,
          creatorId: (record['userId'] as string) || (record['creatorId'] as string) || 'unknown',
          creatorName:
            (record['userName'] as string) ||
            (record['creatorName'] as string) ||
            'ShareChat User',
          creatorHandle: record['handle'] as string | undefined,
          likes: (record['likeCount'] as number) || (record['likes'] as number) || 0,
          shares: (record['shareCount'] as number) || (record['shares'] as number) || 0,
          comments: (record['commentCount'] as number) || (record['comments'] as number) || 0,
          views: (record['viewCount'] as number) || (record['views'] as number) || undefined,
          mediaType: (record['mediaType'] as ShareChatPost['mediaType']) || 'text',
          hashtags: extractHashtags(text),
          createdAt:
            (record['createdAt'] as string) ||
            (record['timestamp'] as string) ||
            new Date().toISOString(),
          url: `https://sharechat.com/post/${postId}`,
        });
      }
    }

    // Recurse into arrays and objects
    if (Array.isArray(record)) {
      for (const item of record) {
        findPosts(item);
      }
    } else {
      for (const value of Object.values(record)) {
        findPosts(value);
      }
    }
  }

  findPosts(data);
  return posts;
}

/**
 * Converts a ShareChatPost to CISESource format
 */
function mapToCISESource(post: ShareChatPost, category: string): CISESource {
  return {
    id: `sharechat-${post.id}`,
    category,
    sourceType: 'social',
    platform: 'sharechat',
    rawText: post.text,
    url: post.url,
    scrapedAt: new Date().toISOString(),
    language: post.language,
  };
}

/**
 * ShareChatScraper class for India's vernacular social platform
 *
 * @example
 * ```ts
 * const scraper = new ShareChatScraper({
 *   category: 'health_supplements',
 *   languages: ['hindi', 'tamil', 'telugu'],
 *   searchTerms: ['ashwagandha', 'immunity'],
 * });
 *
 * const result = await scraper.scrape();
 * console.log(`Scraped ${result.totalScraped} posts`);
 * ```
 */
export class ShareChatScraper {
  private config: ShareChatScraperConfig;
  private readonly baseUrl = 'https://sharechat.com';

  constructor(config: ShareChatScraperConfig) {
    this.config = {
      languages: ['hindi', 'tamil', 'telugu', 'kannada', 'malayalam'],
      maxPostsPerLanguage: 50,
      includeTrending: true,
      timeoutMs: 10000,
      ...config,
    };
  }

  /**
   * Fetches trending posts for a specific language
   */
  async fetchTrending(language: ShareChatLanguage): Promise<ShareChatPost[]> {
    const langCode = LANGUAGE_CODES[language];
    const url = `${this.baseUrl}/trending?lang=${langCode}`;

    try {
      const html = await fetchShareChatPage(url, this.config.timeoutMs);
      return parseShareChatPosts(html, language);
    } catch (error) {
      console.warn(`Failed to fetch trending for ${language}:`, error);
      return [];
    }
  }

  /**
   * Searches for posts by hashtag
   */
  async searchHashtag(
    hashtag: string,
    language: ShareChatLanguage
  ): Promise<ShareChatPost[]> {
    const cleanTag = hashtag.replace(/^#/, '');
    const langCode = LANGUAGE_CODES[language];
    const url = `${this.baseUrl}/tag/${encodeURIComponent(cleanTag)}?lang=${langCode}`;

    try {
      const html = await fetchShareChatPage(url, this.config.timeoutMs);
      return parseShareChatPosts(html, language);
    } catch (error) {
      console.warn(`Failed to search hashtag ${hashtag} for ${language}:`, error);
      return [];
    }
  }

  /**
   * Searches for posts by keyword
   */
  async searchKeyword(
    keyword: string,
    language: ShareChatLanguage
  ): Promise<ShareChatPost[]> {
    const langCode = LANGUAGE_CODES[language];
    const url = `${this.baseUrl}/search?q=${encodeURIComponent(keyword)}&lang=${langCode}`;

    try {
      const html = await fetchShareChatPage(url, this.config.timeoutMs);
      return parseShareChatPosts(html, language);
    } catch (error) {
      console.warn(`Failed to search keyword ${keyword} for ${language}:`, error);
      return [];
    }
  }

  /**
   * Main scrape method - fetches posts across languages and search terms
   */
  async scrape(): Promise<ShareChatScraperResult> {
    const allPosts: ShareChatPost[] = [];
    const languageBreakdown: Record<ShareChatLanguage, number> = {} as Record<
      ShareChatLanguage,
      number
    >;
    const seenIds = new Set<string>();

    const languages = this.config.languages ?? ['hindi', 'tamil', 'telugu', 'kannada', 'malayalam'];
    const maxPerLang = this.config.maxPostsPerLanguage ?? 50;

    for (const language of languages) {
      languageBreakdown[language] = 0;
      const langPosts: ShareChatPost[] = [];

      // Fetch trending if enabled
      if (this.config.includeTrending) {
        const trending = await this.fetchTrending(language);
        langPosts.push(...trending);
      }

      // Search by terms
      if (this.config.searchTerms?.length) {
        for (const term of this.config.searchTerms) {
          if (langPosts.length >= maxPerLang) break;

          // Try as hashtag first
          if (term.startsWith('#')) {
            const hashtagPosts = await this.searchHashtag(term, language);
            langPosts.push(...hashtagPosts);
          } else {
            // Search as keyword
            const keywordPosts = await this.searchKeyword(term, language);
            langPosts.push(...keywordPosts);
          }
        }
      }

      // Deduplicate and add to results
      for (const post of langPosts) {
        if (seenIds.has(post.id)) continue;
        if (allPosts.length >= maxPerLang * languages.length) break;

        seenIds.add(post.id);
        allPosts.push(post);
        languageBreakdown[language]++;

        if (languageBreakdown[language]! >= maxPerLang) break;
      }
    }

    const sources: CISESource[] = allPosts.map((post) =>
      mapToCISESource(post, this.config.category)
    );

    return {
      posts: allPosts,
      sources,
      totalScraped: allPosts.length,
      languageBreakdown,
    };
  }
}

/**
 * Creates a ShareChat scraper instance
 */
export function createShareChatScraper(config: ShareChatScraperConfig): ShareChatScraper {
  return new ShareChatScraper(config);
}

/**
 * Convenience function to scrape ShareChat
 */
export async function scrapeShareChat(
  config: ShareChatScraperConfig
): Promise<ShareChatScraperResult> {
  const scraper = createShareChatScraper(config);
  return scraper.scrape();
}
