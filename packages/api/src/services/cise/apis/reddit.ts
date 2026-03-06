/**
 * Reddit API Scraper for CISE
 *
 * Uses Reddit's public JSON API to extract consumer insights from
 * Indian subreddits. Append .json to any Reddit URL for JSON response.
 */

import type { CISESource, SourceType } from '@synthetica/shared';

/** Rate limit: 1 request per 2 seconds (Reddit API rules) */
const RATE_LIMIT_MS = 2000;

/** Subreddits mapped by category for Indian market research */
const CATEGORY_SUBREDDITS: Record<string, string[]> = {
  skincare: ['IndianSkincareAddicts', 'IndianBeauty', 'IndianMakeup'],
  fitness: ['IndianFitness', 'IndianGymBros', 'IndiaNonPolitical'],
  supplements: ['IndianFitness', 'IndianSkincareAddicts', 'india'],
  gaming: ['IndianGaming', 'IndianGamingDeals', 'pcmasterrace_india'],
  finance: ['IndiaInvestments', 'IndianStreetBets', 'FinancialPlanning'],
  tech: ['IndiaTech', 'developersIndia', 'IndianGaming'],
  food: ['IndianFood', 'IndianKeto', 'desifood'],
  fashion: ['IndianFashionAddicts', 'IndianMaleGrooming', 'india'],
  electronics: ['IndianGaming', 'india', 'mobilerepublicindia'],
  health: ['IndianSkincareAddicts', 'IndiaFitness', 'india'],
};

/** Search terms by category */
const CATEGORY_SEARCH_TERMS: Record<string, string[]> = {
  skincare: ['skincare routine', 'best sunscreen', 'acne treatment', 'moisturizer recommendation'],
  fitness: ['workout routine', 'gym equipment', 'protein powder', 'weight loss'],
  supplements: ['protein powder', 'creatine', 'vitamin supplements', 'whey protein'],
  gaming: ['gaming laptop', 'gaming mouse', 'best games', 'pc build'],
  finance: ['mutual funds', 'stock tips', 'investment', 'SIP'],
  tech: ['best phone', 'laptop recommendation', 'gadgets', 'tech review'],
  food: ['recipe', 'restaurant', 'diet', 'healthy eating'],
  fashion: ['fashion tips', 'clothing brands', 'style advice', 'shopping'],
  electronics: ['best tv', 'headphones', 'smart home', 'appliances'],
  health: ['health tips', 'doctor recommendation', 'medicine', 'wellness'],
};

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

/** Configuration for Reddit scraper */
export interface RedditScraperConfig {
  category: string;
  subreddits?: string[];
  searchTerms?: string[];
  limit?: number;
  maxCommentsPerPost?: number;
  after?: string;
}

/** Result from Reddit scraper */
export interface RedditScraperResult {
  sources: Omit<CISESource, 'id'>[];
  pagination: {
    after: string | null;
    hasMore: boolean;
  };
}

/** Extracted post with comments for processing */
interface ExtractedPost {
  postId: string;
  title: string;
  selftext: string;
  author: string;
  score: number;
  numComments: number;
  createdAt: Date;
  permalink: string;
  subreddit: string;
  comments: ExtractedComment[];
}

interface ExtractedComment {
  commentId: string;
  body: string;
  author: string;
  score: number;
  createdAt: Date;
}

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
      'User-Agent': 'Synthetica/1.0 (CISE Consumer Intelligence)',
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Reddit API error: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<T>;
}

/**
 * Searches a subreddit for posts matching query terms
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
): Promise<ExtractedComment[]> {
  const url = `https://www.reddit.com${permalink}.json?limit=${maxComments}&sort=top`;

  const response = await fetchRedditJson<RedditListing[]>(url);

  if (!response[1]?.data?.children) {
    return [];
  }

  const comments: ExtractedComment[] = [];
  const commentData = response[1].data.children as RedditComment[];

  for (const comment of commentData) {
    if (comment.data.body && comment.data.author !== 'AutoModerator') {
      comments.push({
        commentId: comment.data.id,
        body: comment.data.body,
        author: comment.data.author,
        score: comment.data.score,
        createdAt: new Date(comment.data.created_utc * 1000),
      });

      if (comments.length >= maxComments) {
        break;
      }
    }
  }

  return comments;
}

/**
 * Converts extracted Reddit data to CISESource format
 */
function toCISESource(post: ExtractedPost, category: string): Omit<CISESource, 'id'> {
  const commentTexts = post.comments
    .slice(0, 20)
    .map((c) => `[${c.author}] (score:${c.score}): ${c.body}`)
    .join('\n---\n');

  const rawText = [
    `[POST] r/${post.subreddit}`,
    `Title: ${post.title}`,
    `Author: ${post.author} | Score: ${post.score} | Comments: ${post.numComments}`,
    `Date: ${post.createdAt.toISOString()}`,
    '',
    post.selftext || '(link post)',
    '',
    '=== TOP COMMENTS ===',
    commentTexts,
  ].join('\n');

  const sourceType: SourceType = 'forum';

  return {
    category,
    sourceType,
    platform: 'reddit',
    rawText,
    url: `https://www.reddit.com${post.permalink}`,
    scrapedAt: new Date().toISOString(),
    language: 'en',
  };
}

/**
 * Main Reddit scraper function
 *
 * @param config - Scraper configuration
 * @returns Array of CISESource-compatible objects with pagination info
 *
 * @example
 * ```ts
 * const result = await scrapeReddit({
 *   category: 'skincare',
 *   limit: 10,
 * });
 * console.log(result.sources);
 * ```
 */
export async function scrapeReddit(config: RedditScraperConfig): Promise<RedditScraperResult> {
  const {
    category,
    subreddits = CATEGORY_SUBREDDITS[category] || ['india'],
    searchTerms = CATEGORY_SEARCH_TERMS[category] || [category],
    limit = 25,
    maxCommentsPerPost = 20,
    after,
  } = config;

  const sources: Omit<CISESource, 'id'>[] = [];
  let lastAfter: string | null = null;
  let totalCollected = 0;

  for (const subreddit of subreddits) {
    if (totalCollected >= limit) break;

    for (const term of searchTerms) {
      if (totalCollected >= limit) break;

      try {
        const remaining = limit - totalCollected;
        const { posts, after: nextAfter } = await searchSubreddit(
          subreddit,
          term,
          remaining,
          after
        );

        lastAfter = nextAfter;

        for (const post of posts) {
          if (totalCollected >= limit) break;

          const extractedPost: ExtractedPost = {
            postId: post.data.id,
            title: post.data.title,
            selftext: post.data.selftext,
            author: post.data.author,
            score: post.data.score,
            numComments: post.data.num_comments,
            createdAt: new Date(post.data.created_utc * 1000),
            permalink: post.data.permalink,
            subreddit: post.data.subreddit,
            comments: [],
          };

          if (post.data.num_comments > 0) {
            extractedPost.comments = await fetchPostComments(
              post.data.permalink,
              maxCommentsPerPost
            );
          }

          sources.push(toCISESource(extractedPost, category));
          totalCollected++;
        }
      } catch (error) {
        console.error(`Error scraping r/${subreddit} for "${term}":`, error);
      }
    }
  }

  return {
    sources,
    pagination: {
      after: lastAfter,
      hasMore: lastAfter !== null,
    },
  };
}

/**
 * Gets available subreddits for a category
 */
export function getSubredditsForCategory(category: string): string[] {
  return CATEGORY_SUBREDDITS[category] || ['india'];
}

/**
 * Gets search terms for a category
 */
export function getSearchTermsForCategory(category: string): string[] {
  return CATEGORY_SEARCH_TERMS[category] || [category];
}
