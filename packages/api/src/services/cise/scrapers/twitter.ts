/**
 * Twitter Scraper
 *
 * Uses X API v2 Basic tier to fetch recent tweets for CISE analysis.
 * Focuses on Indian market with Hindi/English language filtering.
 */

import type { CISESource } from '@synthetica/shared';
import { sleep, retryWithBackoff, ScraperError } from './utils.js';

/** Twitter API v2 response types */
interface TwitterUser {
  id: string;
  name: string;
  username: string;
  verified?: boolean;
  verified_type?: string;
}

interface TwitterPublicMetrics {
  retweet_count: number;
  reply_count: number;
  like_count: number;
  quote_count: number;
  bookmark_count?: number;
  impression_count?: number;
}

interface TwitterTweet {
  id: string;
  text: string;
  author_id: string;
  created_at: string;
  lang?: string;
  public_metrics?: TwitterPublicMetrics;
  referenced_tweets?: Array<{
    type: 'retweeted' | 'quoted' | 'replied_to';
    id: string;
  }>;
  geo?: {
    place_id?: string;
    coordinates?: {
      type: string;
      coordinates: [number, number];
    };
  };
}

interface TwitterSearchResponse {
  data?: TwitterTweet[];
  includes?: {
    users?: TwitterUser[];
  };
  meta?: {
    newest_id?: string;
    oldest_id?: string;
    result_count?: number;
    next_token?: string;
  };
  errors?: Array<{
    detail: string;
    title: string;
    type: string;
  }>;
}

/** Scraped tweet with enriched data */
export interface ScrapedTweet {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorVerified: boolean;
  likes: number;
  retweets: number;
  replies: number;
  quotes: number;
  createdAt: string;
  language: string;
  isQuoteTweet: boolean;
  url: string;
}

/** Configuration for Twitter scraping */
export interface TwitterScraperConfig {
  /** Bearer token for X API v2 authentication */
  bearerToken: string;
  /** Search query string */
  query: string;
  /** Category for classification */
  category: string;
  /** Maximum results per request (10-100, default 100) */
  maxResultsPerRequest?: number;
  /** Maximum total results to fetch (default 500) */
  maxTotalResults?: number;
  /** Filter for Indian market (default true) */
  indianMarketFilter?: boolean;
  /** Include quote tweets (default true) */
  includeQuoteTweets?: boolean;
}

/** Twitter scraper result */
export interface TwitterScraperResult {
  tweets: ScrapedTweet[];
  sources: CISESource[];
  totalFetched: number;
  apiCallsMade: number;
}

/** Rate limiting state */
interface RateLimitState {
  remaining: number;
  resetAt: number;
  windowMs: number;
}

// Rate limit: 300 requests per 15 minutes = 20 requests per minute
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_REQUESTS = 300;
const MIN_REQUEST_INTERVAL_MS = 3000; // 3 seconds between requests

// Track rate limit state
let rateLimitState: RateLimitState = {
  remaining: RATE_LIMIT_MAX_REQUESTS,
  resetAt: Date.now() + RATE_LIMIT_WINDOW_MS,
  windowMs: RATE_LIMIT_WINDOW_MS,
};

/**
 * Waits for rate limit window if necessary
 */
async function waitForRateLimit(): Promise<void> {
  const now = Date.now();

  // Reset window if expired
  if (now >= rateLimitState.resetAt) {
    rateLimitState = {
      remaining: RATE_LIMIT_MAX_REQUESTS,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
      windowMs: RATE_LIMIT_WINDOW_MS,
    };
  }

  // If no requests remaining, wait until reset
  if (rateLimitState.remaining <= 0) {
    const waitTime = rateLimitState.resetAt - now;
    if (waitTime > 0) {
      console.log(`Twitter rate limit reached, waiting ${Math.ceil(waitTime / 1000)}s...`);
      await sleep(waitTime + 1000); // Add 1s buffer
      rateLimitState.remaining = RATE_LIMIT_MAX_REQUESTS;
      rateLimitState.resetAt = Date.now() + RATE_LIMIT_WINDOW_MS;
    }
  }

  // Decrement remaining
  rateLimitState.remaining--;

  // Minimum delay between requests
  await sleep(MIN_REQUEST_INTERVAL_MS);
}

/**
 * Updates rate limit state from response headers
 */
function updateRateLimitFromHeaders(headers: Headers): void {
  const remaining = headers.get('x-rate-limit-remaining');
  const reset = headers.get('x-rate-limit-reset');

  if (remaining) {
    rateLimitState.remaining = parseInt(remaining, 10);
  }
  if (reset) {
    rateLimitState.resetAt = parseInt(reset, 10) * 1000;
  }
}

/**
 * Builds the search query with Indian market filters
 */
function buildSearchQuery(baseQuery: string, indianMarketFilter: boolean): string {
  let query = baseQuery;

  if (indianMarketFilter) {
    // Add language filter: Hindi OR English
    query += ' (lang:hi OR lang:en)';
    // Add India country filter (when available in tweet data)
    query += ' place_country:IN';
  }

  // Exclude retweets (pure retweets, not quote tweets)
  query += ' -is:retweet';

  return query;
}

/**
 * Fetches tweets from Twitter API v2 search/recent endpoint
 */
async function fetchRecentTweets(
  query: string,
  bearerToken: string,
  maxResults: number,
  nextToken?: string
): Promise<TwitterSearchResponse> {
  await waitForRateLimit();

  const params = new URLSearchParams({
    query,
    max_results: Math.min(Math.max(10, maxResults), 100).toString(),
    'tweet.fields': 'created_at,public_metrics,referenced_tweets,lang,geo,author_id',
    'user.fields': 'name,username,verified,verified_type',
    expansions: 'author_id',
  });

  if (nextToken) {
    params.set('next_token', nextToken);
  }

  const url = `https://api.twitter.com/2/tweets/search/recent?${params.toString()}`;

  const response = await retryWithBackoff(
    async () => {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
      });

      updateRateLimitFromHeaders(res.headers);

      if (!res.ok) {
        const errorText = await res.text();
        throw new ScraperError(
          `Twitter API error: ${res.status} - ${errorText}`,
          'twitter',
          url,
          res.status
        );
      }

      return res.json() as Promise<TwitterSearchResponse>;
    },
    { maxRetries: 3, baseDelayMs: 2000, maxDelayMs: 30000 }
  );

  return response;
}

/**
 * Maps Twitter user by ID from includes
 */
function getUserById(
  users: TwitterUser[] | undefined,
  authorId: string
): TwitterUser | undefined {
  return users?.find((u) => u.id === authorId);
}

/**
 * Checks if a tweet is a quote tweet (not a retweet)
 */
function isQuoteTweet(tweet: TwitterTweet): boolean {
  return tweet.referenced_tweets?.some((ref) => ref.type === 'quoted') ?? false;
}

/**
 * Checks if a tweet is a pure retweet
 */
function isRetweet(tweet: TwitterTweet): boolean {
  return tweet.referenced_tweets?.some((ref) => ref.type === 'retweeted') ?? false;
}

/**
 * Converts a Twitter tweet to ScrapedTweet format
 */
function mapToScrapedTweet(
  tweet: TwitterTweet,
  users: TwitterUser[] | undefined
): ScrapedTweet {
  const author = getUserById(users, tweet.author_id);
  const metrics = tweet.public_metrics;

  return {
    id: tweet.id,
    text: tweet.text,
    authorId: tweet.author_id,
    authorName: author?.name ?? 'Unknown',
    authorUsername: author?.username ?? 'unknown',
    authorVerified: author?.verified ?? false,
    likes: metrics?.like_count ?? 0,
    retweets: metrics?.retweet_count ?? 0,
    replies: metrics?.reply_count ?? 0,
    quotes: metrics?.quote_count ?? 0,
    createdAt: tweet.created_at,
    language: tweet.lang ?? 'en',
    isQuoteTweet: isQuoteTweet(tweet),
    url: `https://twitter.com/${author?.username ?? 'i'}/status/${tweet.id}`,
  };
}

/**
 * Converts a ScrapedTweet to CISESource format
 */
function mapToCISESource(tweet: ScrapedTweet, category: string): CISESource {
  return {
    id: `twitter-${tweet.id}`,
    category,
    sourceType: 'social',
    platform: 'twitter',
    rawText: tweet.text,
    url: tweet.url,
    scrapedAt: new Date().toISOString(),
    language: tweet.language === 'hi' ? 'hindi' : 'english',
  };
}

/**
 * TwitterScraper class for X API v2 Basic tier
 *
 * @example
 * ```ts
 * const scraper = new TwitterScraper({
 *   bearerToken: process.env.X_API_BEARER_TOKEN!,
 *   query: 'Ashwagandha supplements',
 *   category: 'health_supplements',
 * });
 *
 * const result = await scraper.scrape();
 * console.log(`Fetched ${result.totalFetched} tweets`);
 * ```
 */
export class TwitterScraper {
  private config: TwitterScraperConfig;

  constructor(config: TwitterScraperConfig) {
    if (!config.bearerToken) {
      throw new Error('X_API_BEARER_TOKEN is required');
    }
    if (!config.query) {
      throw new Error('Search query is required');
    }

    this.config = {
      maxResultsPerRequest: 100,
      maxTotalResults: 500,
      indianMarketFilter: true,
      includeQuoteTweets: true,
      ...config,
    };
  }

  /**
   * Searches for recent tweets matching the query
   * @param query - Search query (max 512 characters)
   * @param maxResults - Maximum results to return (default from config)
   * @returns Array of scraped tweets
   */
  async searchRecentTweets(
    query?: string,
    maxResults?: number
  ): Promise<ScrapedTweet[]> {
    const searchQuery = buildSearchQuery(
      query ?? this.config.query,
      this.config.indianMarketFilter ?? true
    );

    const totalMaxResults = maxResults ?? this.config.maxTotalResults ?? 500;
    const perRequestMax = this.config.maxResultsPerRequest ?? 100;

    const allTweets: ScrapedTweet[] = [];
    let nextToken: string | undefined;
    let apiCalls = 0;

    while (allTweets.length < totalMaxResults) {
      const remaining = totalMaxResults - allTweets.length;
      const fetchCount = Math.min(remaining, perRequestMax);

      const response = await fetchRecentTweets(
        searchQuery,
        this.config.bearerToken,
        fetchCount,
        nextToken
      );

      apiCalls++;

      // Handle errors
      if (response.errors?.length) {
        console.warn('Twitter API returned errors:', response.errors);
      }

      // No more data
      if (!response.data?.length) {
        break;
      }

      // Process tweets
      const users = response.includes?.users;

      for (const tweet of response.data) {
        // Skip pure retweets
        if (isRetweet(tweet)) {
          continue;
        }

        // Optionally skip quote tweets
        if (!this.config.includeQuoteTweets && isQuoteTweet(tweet)) {
          continue;
        }

        const scrapedTweet = mapToScrapedTweet(tweet, users);
        allTweets.push(scrapedTweet);
      }

      // Check for pagination
      nextToken = response.meta?.next_token;
      if (!nextToken) {
        break;
      }

      // Safety limit on API calls (10 pages max)
      if (apiCalls >= 10) {
        console.warn('Reached maximum API calls limit (10)');
        break;
      }
    }

    return allTweets;
  }

  /**
   * Scrapes tweets and returns CISE-compatible result
   */
  async scrape(): Promise<TwitterScraperResult> {
    const tweets = await this.searchRecentTweets();

    const sources: CISESource[] = tweets.map((tweet) =>
      mapToCISESource(tweet, this.config.category)
    );

    return {
      tweets,
      sources,
      totalFetched: tweets.length,
      apiCallsMade: Math.ceil(tweets.length / (this.config.maxResultsPerRequest ?? 100)),
    };
  }

  /**
   * Scrapes tweets for multiple queries and aggregates results
   */
  async scrapeMultipleQueries(queries: string[]): Promise<TwitterScraperResult> {
    const allTweets: ScrapedTweet[] = [];
    const seenIds = new Set<string>();
    let totalApiCalls = 0;

    for (const query of queries) {
      const tweets = await this.searchRecentTweets(query);
      totalApiCalls += Math.ceil(tweets.length / (this.config.maxResultsPerRequest ?? 100));

      // Deduplicate by tweet ID
      for (const tweet of tweets) {
        if (!seenIds.has(tweet.id)) {
          seenIds.add(tweet.id);
          allTweets.push(tweet);
        }
      }
    }

    const sources: CISESource[] = allTweets.map((tweet) =>
      mapToCISESource(tweet, this.config.category)
    );

    return {
      tweets: allTweets,
      sources,
      totalFetched: allTweets.length,
      apiCallsMade: totalApiCalls,
    };
  }
}

/**
 * Creates a Twitter scraper instance
 */
export function createTwitterScraper(config: TwitterScraperConfig): TwitterScraper {
  return new TwitterScraper(config);
}

/**
 * Convenience function to scrape Twitter
 */
export async function scrapeTwitter(
  config: TwitterScraperConfig
): Promise<TwitterScraperResult> {
  const scraper = createTwitterScraper(config);
  return scraper.scrape();
}

/**
 * Scrapes Twitter for multiple product/brand related queries
 */
export async function scrapeTwitterForCategory(
  bearerToken: string,
  category: string,
  searchTerms: string[],
  maxResultsPerTerm?: number
): Promise<TwitterScraperResult> {
  const scraper = createTwitterScraper({
    bearerToken,
    query: searchTerms[0] ?? category,
    category,
    maxTotalResults: maxResultsPerTerm ?? 100,
    indianMarketFilter: true,
    includeQuoteTweets: true,
  });

  return scraper.scrapeMultipleQueries(searchTerms);
}
