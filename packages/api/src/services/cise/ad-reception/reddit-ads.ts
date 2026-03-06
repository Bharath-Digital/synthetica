/**
 * Reddit Ad Reception Scraper
 *
 * Scrapes Reddit threads discussing Indian ads to extract audience
 * reception signals. Focuses on ad format discussions, brand perception,
 * and creative fatigue signals.
 *
 * Uses Reddit's public JSON API (no authentication required).
 */

import type { CISESource, SourceType } from '@synthetica/shared';

/** Rate limit: 1 request per 2 seconds (Reddit API rules) */
const RATE_LIMIT_MS = 2000;

/** Subreddits for Indian ad discussions */
const AD_DISCUSSION_SUBREDDITS = [
  'india',
  'indianpeoplefacebook',
  'IndianGaming',
  'bollywood',
  'IndiaSpeaks',
  'IndianTelevision',
] as const;

/** Search terms for ad-related content */
const AD_SEARCH_TERMS = [
  'ad',
  'commercial',
  'advertisement',
  'TVC',
  'brand campaign',
  'marketing',
] as const;

/** Reddit ad reception signal patterns */
export interface RedditAdSignal {
  /** Signal type category */
  type: 'format_discussion' | 'brand_perception' | 'creative_fatigue' | 'ad_effectiveness';
  /** Raw signal text */
  text: string;
  /** Sentiment: -1 (negative) to 1 (positive) */
  sentiment: number;
  /** Author of the comment/post */
  author: string;
  /** Score (upvotes - downvotes) */
  score: number;
  /** Subreddit source */
  subreddit: string;
}

/** Configuration for Reddit ad reception scraper */
export interface RedditAdScraperConfig {
  /** Brand name to search for (optional - if not provided, general ad discussions) */
  brand?: string;
  /** Subreddits to search */
  subreddits?: string[];
  /** Additional search terms */
  searchTerms?: string[];
  /** Maximum posts to fetch */
  limit?: number;
  /** Maximum comments per post */
  maxCommentsPerPost?: number;
  /** Pagination cursor */
  after?: string;
}

/** Result from Reddit ad reception scraper */
export interface RedditAdScraperResult {
  /** Scraped sources in CISESource format */
  sources: Omit<CISESource, 'id'>[];
  /** Extracted ad reception signals */
  signals: RedditAdSignal[];
  /** Pagination info */
  pagination: {
    after: string | null;
    hasMore: boolean;
  };
}

/** Reddit post structure from JSON API */
interface RedditPost {
  data: {
    id: string;
    title: string;
    selftext: string;
    author: string;
    score: number;
    num_comments: number;
    created_utc: number;
    permalink: string;
    subreddit: string;
    url: string;
  };
}

/** Reddit comment structure */
interface RedditComment {
  data: {
    id: string;
    body: string;
    author: string;
    score: number;
    created_utc: number;
    replies?: RedditListing;
  };
}

/** Reddit listing wrapper */
interface RedditListing {
  kind: string;
  data: {
    children: Array<RedditPost | RedditComment>;
    after: string | null;
    before: string | null;
  };
}

/** Reddit search response */
interface RedditSearchResponse {
  kind: string;
  data: {
    children: RedditPost[];
    after: string | null;
  };
}

/** Ad reception signal pattern matching rules */
const REDDIT_SIGNAL_PATTERNS: Array<{
  type: RedditAdSignal['type'];
  patterns: RegExp[];
  sentiment: number;
}> = [
  // Format discussion - negative patterns
  {
    type: 'format_discussion',
    patterns: [
      /i hate when brands/i,
      /stop (with )?the (same|repetitive)/i,
      /tired of (seeing|these|this)/i,
      /enough (with|of) (these|the) ads/i,
      /spam(my|ming)?/i,
      /every (where|platform|app)/i,
    ],
    sentiment: -0.7,
  },
  // Format discussion - positive patterns
  {
    type: 'format_discussion',
    patterns: [
      /best ad i'?ve seen/i,
      /actually (good|great|well done)/i,
      /creative (ad|campaign)/i,
      /love (this|the) approach/i,
      /how (ads|marketing) should be/i,
      /brilliant (ad|marketing|campaign)/i,
    ],
    sentiment: 0.8,
  },
  // Brand perception - positive
  {
    type: 'brand_perception',
    patterns: [
      /trust (this )?brand/i,
      /loyal (to|customer)/i,
      /quality brand/i,
      /always (buy|use|prefer)/i,
      /best (in class|brand|company)/i,
      /respect (this|the) brand/i,
    ],
    sentiment: 0.7,
  },
  // Brand perception - negative
  {
    type: 'brand_perception',
    patterns: [
      /never (buying|using)/i,
      /boycott/i,
      /lost (my )?trust/i,
      /used to like/i,
      /disappointed (with|by|in)/i,
      /scam(my)?/i,
      /fraud/i,
    ],
    sentiment: -0.8,
  },
  // Creative fatigue
  {
    type: 'creative_fatigue',
    patterns: [
      /same (ad|commercial|thing) (again|over)/i,
      /seen (this|it) (a )?million times/i,
      /repetitive/i,
      /overplayed/i,
      /everywhere i (go|look)/i,
      /can't escape/i,
      /following me/i,
    ],
    sentiment: -0.6,
  },
  // Ad effectiveness - positive
  {
    type: 'ad_effectiveness',
    patterns: [
      /made me (buy|purchase|want)/i,
      /convinced me/i,
      /going to try/i,
      /actually (worked|effective)/i,
      /sold me on/i,
      /take my money/i,
    ],
    sentiment: 0.9,
  },
  // Ad effectiveness - negative
  {
    type: 'ad_effectiveness',
    patterns: [
      /will never buy/i,
      /put me off/i,
      /annoying (enough|to)/i,
      /opposite effect/i,
      /backfired/i,
      /bad (taste|impression)/i,
    ],
    sentiment: -0.8,
  },
];

let lastRequestTime = 0;
let rateLimitLock: Promise<void> | null = null;

/**
 * Enforces Reddit's rate limit of 1 request per 2 seconds.
 * Uses a lock to prevent race conditions with concurrent requests.
 */
async function enforceRateLimit(): Promise<void> {
  // Wait for any pending rate limit operation to complete
  while (rateLimitLock) {
    await rateLimitLock;
  }

  // Create a new lock
  let releaseLock: () => void;
  rateLimitLock = new Promise((resolve) => {
    releaseLock = resolve;
  });

  try {
    const now = Date.now();
    const elapsed = now - lastRequestTime;
    if (elapsed < RATE_LIMIT_MS) {
      await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_MS - elapsed));
    }
    lastRequestTime = Date.now();
  } finally {
    rateLimitLock = null;
    releaseLock!();
  }
}

/**
 * Makes a request to Reddit's JSON API with proper headers
 */
async function fetchRedditJson<T>(url: string): Promise<T> {
  await enforceRateLimit();

  const jsonUrl = url.endsWith('.json') ? url : `${url}.json`;

  const response = await fetch(jsonUrl, {
    headers: {
      'User-Agent': 'Synthetica/1.0 (CISE Ad Reception Intelligence)',
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Reddit API error: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<T>;
}

/**
 * Searches a subreddit for ad-related posts
 */
async function searchSubreddit(
  subreddit: string,
  query: string,
  limit: number,
  after?: string
): Promise<{ posts: RedditPost[]; after: string | null }> {
  const params = new URLSearchParams({
    q: query,
    restrict_sr: 'true',
    sort: 'relevance',
    t: 'year',
    limit: String(Math.min(limit, 100)),
  });

  if (after) {
    params.set('after', after);
  }

  const url = `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/search.json?${params.toString()}`;
  const response = await fetchRedditJson<RedditSearchResponse>(url);

  return {
    posts: response.data.children,
    after: response.data.after,
  };
}

/**
 * Fetches comments for a specific post
 */
async function fetchPostComments(
  permalink: string,
  maxComments: number
): Promise<RedditComment[]> {
  const url = `https://www.reddit.com${permalink}.json?limit=${maxComments}&sort=top`;

  const response = await fetchRedditJson<RedditListing[]>(url);

  if (!response[1]?.data?.children) {
    return [];
  }

  const comments: RedditComment[] = [];
  const commentData = response[1].data.children as RedditComment[];

  for (const comment of commentData) {
    if (comment.data.body && comment.data.author !== 'AutoModerator') {
      comments.push(comment);

      if (comments.length >= maxComments) {
        break;
      }
    }
  }

  return comments;
}

/**
 * Extracts ad reception signals from text
 */
function extractSignalsFromText(
  text: string,
  author: string,
  score: number,
  subreddit: string
): RedditAdSignal[] {
  const signals: RedditAdSignal[] = [];

  for (const rule of REDDIT_SIGNAL_PATTERNS) {
    for (const pattern of rule.patterns) {
      if (pattern.test(text)) {
        signals.push({
          type: rule.type,
          text: text.slice(0, 500), // Truncate for storage
          sentiment: rule.sentiment,
          author,
          score,
          subreddit,
        });
        break; // Only match first pattern per rule
      }
    }
  }

  return signals;
}

/**
 * Converts extracted Reddit data to CISESource format
 */
function toCISESource(
  post: RedditPost,
  comments: RedditComment[],
  brand?: string
): Omit<CISESource, 'id'> {
  const commentTexts = comments
    .slice(0, 20)
    .map((c) => `[${c.data.author}] (score:${c.data.score}): ${c.data.body}`)
    .join('\n---\n');

  const rawText = [
    `[AD DISCUSSION] r/${post.data.subreddit}`,
    brand ? `Brand: ${brand}` : '',
    `Title: ${post.data.title}`,
    `Author: ${post.data.author} | Score: ${post.data.score} | Comments: ${post.data.num_comments}`,
    `Date: ${new Date(post.data.created_utc * 1000).toISOString()}`,
    '',
    post.data.selftext || '(link post)',
    '',
    '=== TOP COMMENTS ===',
    commentTexts,
  ]
    .filter(Boolean)
    .join('\n');

  const sourceType: SourceType = 'forum';

  return {
    category: 'ad_reception',
    sourceType,
    platform: 'reddit',
    rawText,
    url: `https://www.reddit.com${post.data.permalink}`,
    scrapedAt: new Date().toISOString(),
    language: 'en',
  };
}

/**
 * Generates search queries for ad discussions
 */
export function generateAdSearchQueries(brand?: string, extraTerms?: string[]): string[] {
  const queries: string[] = [];

  if (brand) {
    // Brand-specific searches
    for (const term of AD_SEARCH_TERMS) {
      queries.push(`${brand} ${term}`);
    }
  } else {
    // General ad discussion searches
    queries.push(...AD_SEARCH_TERMS);
  }

  // Add extra terms
  if (extraTerms) {
    queries.push(...extraTerms);
  }

  return queries;
}

/**
 * Scrapes Reddit for ad reception data
 *
 * Searches specified subreddits for ad-related discussions,
 * extracts comments, and identifies ad reception signals.
 *
 * @param config - Scraper configuration
 * @returns Sources, signals, and pagination info
 *
 * @example
 * ```ts
 * // Search for specific brand
 * const brandResult = await scrapeRedditAds({
 *   brand: 'Tata Motors',
 *   limit: 25,
 * });
 *
 * // General ad discussions
 * const generalResult = await scrapeRedditAds({
 *   limit: 50,
 *   subreddits: ['india', 'bollywood'],
 * });
 *
 * console.log(`Found ${result.signals.length} ad reception signals`);
 * ```
 */
export async function scrapeRedditAds(
  config: RedditAdScraperConfig
): Promise<RedditAdScraperResult> {
  const {
    brand,
    subreddits = [...AD_DISCUSSION_SUBREDDITS],
    searchTerms,
    limit = 25,
    maxCommentsPerPost = 20,
    after,
  } = config;

  const sources: Omit<CISESource, 'id'>[] = [];
  const signals: RedditAdSignal[] = [];
  let lastAfter: string | null = null;
  let totalCollected = 0;

  // Generate search queries
  const queries = generateAdSearchQueries(brand, searchTerms);

  // Process each subreddit
  for (const subreddit of subreddits) {
    if (totalCollected >= limit) break;

    for (const query of queries) {
      if (totalCollected >= limit) break;

      try {
        const remaining = limit - totalCollected;
        const { posts, after: nextAfter } = await searchSubreddit(
          subreddit,
          query,
          remaining,
          after
        );

        lastAfter = nextAfter;

        for (const post of posts) {
          if (totalCollected >= limit) break;

          // Extract signals from post title and body
          const postSignals = extractSignalsFromText(
            `${post.data.title} ${post.data.selftext}`,
            post.data.author,
            post.data.score,
            post.data.subreddit
          );
          signals.push(...postSignals);

          // Fetch comments if available
          let comments: RedditComment[] = [];
          if (post.data.num_comments > 0) {
            comments = await fetchPostComments(post.data.permalink, maxCommentsPerPost);

            // Extract signals from comments
            for (const comment of comments) {
              const commentSignals = extractSignalsFromText(
                comment.data.body,
                comment.data.author,
                comment.data.score,
                post.data.subreddit
              );
              signals.push(...commentSignals);
            }
          }

          // Create CISESource
          sources.push(toCISESource(post, comments, brand));
          totalCollected++;
        }
      } catch (error) {
        console.error(`Error scraping r/${subreddit} for "${query}":`, error);
      }
    }
  }

  return {
    sources,
    signals,
    pagination: {
      after: lastAfter,
      hasMore: lastAfter !== null,
    },
  };
}

/**
 * Gets available subreddits for ad discussion scraping
 */
export function getAdDiscussionSubreddits(): readonly string[] {
  return AD_DISCUSSION_SUBREDDITS;
}

/**
 * Gets signal type counts from an array of signals
 */
export function getSignalTypeCounts(signals: RedditAdSignal[]): Record<string, number> {
  const counts: Record<string, number> = {
    format_discussion: 0,
    brand_perception: 0,
    creative_fatigue: 0,
    ad_effectiveness: 0,
  };

  for (const signal of signals) {
    counts[signal.type] = (counts[signal.type] ?? 0) + 1;
  }

  return counts;
}

/**
 * Filters signals by minimum score threshold
 */
export function filterByScore(signals: RedditAdSignal[], minScore: number): RedditAdSignal[] {
  return signals.filter((s) => s.score >= minScore);
}

/**
 * Groups signals by subreddit
 */
export function groupBySubreddit(
  signals: RedditAdSignal[]
): Record<string, RedditAdSignal[]> {
  const grouped: Record<string, RedditAdSignal[]> = {};

  for (const signal of signals) {
    if (!grouped[signal.subreddit]) {
      grouped[signal.subreddit] = [];
    }
    grouped[signal.subreddit]!.push(signal);
  }

  return grouped;
}
