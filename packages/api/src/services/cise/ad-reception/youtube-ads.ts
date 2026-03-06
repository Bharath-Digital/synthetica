/**
 * YouTube Ad Reception Scraper
 *
 * Scrapes YouTube comments on ad-related content to extract audience
 * reception signals. Focuses on ad format preferences, emotional responses,
 * trust/credibility signals, and cultural resonance.
 *
 * Uses YouTube Data API v3 (requires YOUTUBE_API_KEY env var).
 */

import type { CISESource, SourceType } from '@synthetica/shared';

/** YouTube API base URL */
const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

/** Quota costs for YouTube API calls (free tier: 10,000 units/day) */
const QUOTA_COSTS = {
  search: 100,
  videos: 1,
  commentThreads: 1,
} as const;

/** Ad-specific search term generators */
const AD_SEARCH_SUFFIXES = [
  'ad',
  'commercial',
  'advertisement',
] as const;

/** Indian brand-specific search suffixes */
const INDIAN_AD_SUFFIXES = [
  'TVC',
  'film',
  'ad campaign',
] as const;

/** Ad reception signal patterns */
export interface AdReceptionSignal {
  /** Signal type category */
  type: 'format_preference' | 'emotional_response' | 'trust_credibility' | 'cultural_resonance';
  /** Raw signal text */
  text: string;
  /** Sentiment: -1 (negative) to 1 (positive) */
  sentiment: number;
  /** Author of the comment */
  author: string;
  /** Engagement (likes) on the comment */
  likes: number;
}

/** Configuration for YouTube ad reception scraper */
export interface YouTubeAdScraperConfig {
  /** Brand name to search for */
  brand: string;
  /** Whether the brand is Indian (enables TVC/film suffixes) */
  isIndianBrand?: boolean;
  /** Maximum videos to fetch per search term */
  maxVideosPerTerm?: number;
  /** Maximum comments per video */
  maxCommentsPerVideo?: number;
  /** Region code (default: IN) */
  regionCode?: string;
  /** Relevance language (default: en) */
  relevanceLanguage?: string;
  /** Pagination token for continuing search */
  pageToken?: string;
}

/** Result from YouTube ad reception scraper */
export interface YouTubeAdScraperResult {
  /** Scraped sources in CISESource format */
  sources: Omit<CISESource, 'id'>[];
  /** Extracted ad reception signals */
  signals: AdReceptionSignal[];
  /** Pagination info */
  pagination: {
    nextPageToken: string | null;
    hasMore: boolean;
  };
  /** API quota used */
  quotaUsed: number;
}

/** YouTube video search item */
interface YouTubeSearchItem {
  id: {
    kind: string;
    videoId: string;
  };
  snippet: {
    publishedAt: string;
    channelId: string;
    title: string;
    description: string;
    channelTitle: string;
  };
}

/** YouTube search response */
interface YouTubeSearchResponse {
  kind: string;
  nextPageToken?: string;
  prevPageToken?: string;
  pageInfo: {
    totalResults: number;
    resultsPerPage: number;
  };
  items: YouTubeSearchItem[];
}

/** YouTube video details */
interface YouTubeVideoItem {
  id: string;
  snippet: {
    publishedAt: string;
    channelId: string;
    title: string;
    description: string;
    channelTitle: string;
    tags?: string[];
  };
  statistics: {
    viewCount: string;
    likeCount?: string;
    commentCount?: string;
  };
}

/** YouTube videos list response */
interface YouTubeVideosResponse {
  kind: string;
  items: YouTubeVideoItem[];
}

/** YouTube comment thread item */
interface YouTubeCommentThread {
  id: string;
  snippet: {
    topLevelComment: {
      id: string;
      snippet: {
        textDisplay: string;
        textOriginal: string;
        authorDisplayName: string;
        authorChannelId?: {
          value: string;
        };
        likeCount: number;
        publishedAt: string;
        updatedAt: string;
      };
    };
    totalReplyCount: number;
  };
}

/** YouTube comment threads response */
interface YouTubeCommentThreadsResponse {
  kind: string;
  nextPageToken?: string;
  pageInfo: {
    totalResults: number;
    resultsPerPage: number;
  };
  items: YouTubeCommentThread[];
}

/** Ad reception signal pattern matching rules */
const SIGNAL_PATTERNS: Array<{
  type: AdReceptionSignal['type'];
  patterns: RegExp[];
  sentiment: number;
}> = [
  // Format preference - negative (skip/avoid)
  {
    type: 'format_preference',
    patterns: [
      /i (always )?skip (these|this|the) (ad|commercial)/i,
      /skip(ped)? (after|in) \d+ sec/i,
      /too long/i,
      /annoying ads?/i,
      /hate when brands/i,
      /stop showing (me )?this/i,
    ],
    sentiment: -0.8,
  },
  // Format preference - positive (watched/engaged)
  {
    type: 'format_preference',
    patterns: [
      /watched the (whole|entire|full) (thing|ad|video)/i,
      /didn't skip/i,
      /actually (watched|enjoyed)/i,
      /best ad i'?ve seen/i,
      /wish (more )?ads were like this/i,
      /this is how you do (an )?ad/i,
    ],
    sentiment: 0.8,
  },
  // Emotional response - positive
  {
    type: 'emotional_response',
    patterns: [
      /this made me (cry|tear up|emotional)/i,
      /gave me (goosebumps|chills)/i,
      /so touching/i,
      /beautiful (ad|commercial|message)/i,
      /love this/i,
      /heartwarming/i,
    ],
    sentiment: 0.9,
  },
  // Emotional response - negative
  {
    type: 'emotional_response',
    patterns: [
      /so annoying/i,
      /cringe(y)?/i,
      /makes me angry/i,
      /irritating/i,
      /hate this/i,
      /worst ad/i,
    ],
    sentiment: -0.9,
  },
  // Trust/credibility - positive
  {
    type: 'trust_credibility',
    patterns: [
      /finally (an )?honest (ad|brand)/i,
      /authentic/i,
      /real (people|story|experience)/i,
      /trust (this )?brand/i,
      /genuine/i,
      /not (just )?selling/i,
    ],
    sentiment: 0.7,
  },
  // Trust/credibility - negative
  {
    type: 'trust_credibility',
    patterns: [
      /feels fake/i,
      /so fake/i,
      /paid (promotion|actor|review)/i,
      /don't (trust|believe)/i,
      /misleading/i,
      /false (advertising|claims)/i,
      /celebrity just (wants|took) (the )?money/i,
    ],
    sentiment: -0.8,
  },
  // Cultural resonance - positive
  {
    type: 'cultural_resonance',
    patterns: [
      /so relatable/i,
      /this is (so )?us/i,
      /perfect for (india|indian|our)/i,
      /understands (our|indian) (culture|market|audience)/i,
      /finally someone gets it/i,
      /represents (us|india) well/i,
    ],
    sentiment: 0.8,
  },
  // Cultural resonance - negative
  {
    type: 'cultural_resonance',
    patterns: [
      /not for (our|indian) market/i,
      /doesn't understand (our|indian|india)/i,
      /out of touch/i,
      /this is not (how|what) (we|indians)/i,
      /tone deaf/i,
      /wrong audience/i,
    ],
    sentiment: -0.7,
  },
];

/**
 * Gets the YouTube API key from environment
 * @throws Error if YOUTUBE_API_KEY is not set
 */
function getApiKey(): string {
  const apiKey =
    (globalThis as unknown as { YOUTUBE_API_KEY?: string }).YOUTUBE_API_KEY ||
    (typeof process !== 'undefined' ? process.env?.YOUTUBE_API_KEY : undefined);

  if (!apiKey) {
    throw new Error('YOUTUBE_API_KEY environment variable is required');
  }

  return apiKey;
}

/**
 * Makes a request to YouTube Data API
 */
async function fetchYouTubeApi<T>(endpoint: string, params: Record<string, string>): Promise<T> {
  const apiKey = getApiKey();
  const url = new URL(`${YOUTUBE_API_BASE}/${endpoint}`);

  url.searchParams.set('key', apiKey);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const response = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`YouTube API error: ${response.status} ${response.statusText} - ${errorBody}`);
  }

  return response.json() as Promise<T>;
}

/**
 * Generates ad-focused search terms for a brand
 */
export function generateAdSearchTerms(brand: string, isIndianBrand: boolean): string[] {
  const terms: string[] = [];

  // Standard ad suffixes
  for (const suffix of AD_SEARCH_SUFFIXES) {
    terms.push(`${brand} ${suffix}`);
  }

  // Indian brand suffixes
  if (isIndianBrand) {
    for (const suffix of INDIAN_AD_SUFFIXES) {
      terms.push(`${brand} ${suffix}`);
    }
  }

  return terms;
}

/**
 * Searches for ad-related videos
 */
async function searchAdVideos(
  query: string,
  maxResults: number,
  regionCode: string,
  relevanceLanguage: string,
  pageToken?: string
): Promise<{ videos: YouTubeSearchItem[]; nextPageToken: string | null; quotaUsed: number }> {
  const params: Record<string, string> = {
    part: 'snippet',
    q: query,
    type: 'video',
    order: 'relevance',
    maxResults: String(Math.min(maxResults, 50)),
    regionCode,
    relevanceLanguage,
  };

  if (pageToken) {
    params.pageToken = pageToken;
  }

  const response = await fetchYouTubeApi<YouTubeSearchResponse>('search', params);

  return {
    videos: response.items,
    nextPageToken: response.nextPageToken || null,
    quotaUsed: QUOTA_COSTS.search,
  };
}

/**
 * Gets video details including statistics
 */
async function getVideoDetails(
  videoIds: string[]
): Promise<{ videos: YouTubeVideoItem[]; quotaUsed: number }> {
  if (videoIds.length === 0) {
    return { videos: [], quotaUsed: 0 };
  }

  const response = await fetchYouTubeApi<YouTubeVideosResponse>('videos', {
    part: 'snippet,statistics',
    id: videoIds.join(','),
  });

  return {
    videos: response.items,
    quotaUsed: QUOTA_COSTS.videos * videoIds.length,
  };
}

/**
 * Gets comment threads for a video
 */
async function getVideoComments(
  videoId: string,
  maxResults: number
): Promise<{ comments: YouTubeCommentThread[]; quotaUsed: number }> {
  try {
    const response = await fetchYouTubeApi<YouTubeCommentThreadsResponse>('commentThreads', {
      part: 'snippet',
      videoId,
      maxResults: String(Math.min(maxResults, 100)),
      order: 'relevance',
      textFormat: 'plainText',
    });

    return {
      comments: response.items,
      quotaUsed: QUOTA_COSTS.commentThreads,
    };
  } catch (error) {
    // Comments may be disabled on some videos
    console.warn(`Could not fetch comments for video ${videoId}:`, error);
    return { comments: [], quotaUsed: QUOTA_COSTS.commentThreads };
  }
}

/**
 * Extracts ad reception signals from comment text
 */
function extractSignalsFromComment(
  text: string,
  author: string,
  likes: number
): AdReceptionSignal[] {
  const signals: AdReceptionSignal[] = [];

  for (const rule of SIGNAL_PATTERNS) {
    for (const pattern of rule.patterns) {
      if (pattern.test(text)) {
        signals.push({
          type: rule.type,
          text: text.slice(0, 500), // Truncate for storage
          sentiment: rule.sentiment,
          author,
          likes,
        });
        break; // Only match first pattern per rule
      }
    }
  }

  return signals;
}

/**
 * Converts extracted video data to CISESource format
 */
function toCISESource(
  video: YouTubeVideoItem,
  comments: YouTubeCommentThread[],
  brand: string
): Omit<CISESource, 'id'> {
  const commentTexts = comments
    .map(
      (c) =>
        `[${c.snippet.topLevelComment.snippet.authorDisplayName}] (likes:${c.snippet.topLevelComment.snippet.likeCount}, replies:${c.snippet.totalReplyCount}): ${c.snippet.topLevelComment.snippet.textOriginal}`
    )
    .join('\n---\n');

  const rawText = [
    `[AD VIDEO] ${video.snippet.title}`,
    `Channel: ${video.snippet.channelTitle}`,
    `Brand: ${brand}`,
    `Views: ${parseInt(video.statistics.viewCount, 10).toLocaleString()} | Likes: ${parseInt(video.statistics.likeCount || '0', 10).toLocaleString()} | Comments: ${parseInt(video.statistics.commentCount || '0', 10).toLocaleString()}`,
    `Published: ${video.snippet.publishedAt}`,
    video.snippet.tags && video.snippet.tags.length > 0
      ? `Tags: ${video.snippet.tags.join(', ')}`
      : '',
    '',
    '=== DESCRIPTION ===',
    video.snippet.description.slice(0, 1000),
    '',
    '=== AD RECEPTION COMMENTS ===',
    commentTexts,
  ]
    .filter(Boolean)
    .join('\n');

  const sourceType: SourceType = 'social';

  return {
    category: 'ad_reception',
    sourceType,
    platform: 'youtube',
    rawText,
    url: `https://www.youtube.com/watch?v=${video.id}`,
    scrapedAt: new Date().toISOString(),
    language: 'en',
  };
}

/**
 * Scrapes YouTube for ad reception data
 *
 * Searches for brand + ad-related terms, extracts comments,
 * and identifies ad reception signals.
 *
 * @param config - Scraper configuration
 * @returns Sources, signals, pagination, and quota usage
 *
 * @example
 * ```ts
 * const result = await scrapeYouTubeAds({
 *   brand: 'Tata Motors',
 *   isIndianBrand: true,
 *   maxVideosPerTerm: 5,
 *   maxCommentsPerVideo: 50,
 * });
 *
 * console.log(`Found ${result.signals.length} ad reception signals`);
 * console.log(`Quota used: ${result.quotaUsed}`);
 * ```
 */
export async function scrapeYouTubeAds(
  config: YouTubeAdScraperConfig
): Promise<YouTubeAdScraperResult> {
  const {
    brand,
    isIndianBrand = true,
    maxVideosPerTerm = 5,
    maxCommentsPerVideo = 100,
    regionCode = 'IN',
    relevanceLanguage = 'en',
    pageToken,
  } = config;

  const sources: Omit<CISESource, 'id'>[] = [];
  const signals: AdReceptionSignal[] = [];
  let totalQuotaUsed = 0;
  let lastPageToken: string | null = null;

  // Generate search terms
  const searchTerms = generateAdSearchTerms(brand, isIndianBrand);

  // Process each search term
  for (const term of searchTerms) {
    try {
      // Search for videos
      const searchResult = await searchAdVideos(
        term,
        maxVideosPerTerm,
        regionCode,
        relevanceLanguage,
        pageToken
      );

      totalQuotaUsed += searchResult.quotaUsed;
      lastPageToken = searchResult.nextPageToken;

      if (searchResult.videos.length === 0) {
        continue;
      }

      // Get video details
      const videoIds = searchResult.videos.map((v) => v.id.videoId);
      const { videos: videoDetails, quotaUsed: detailsQuota } = await getVideoDetails(videoIds);
      totalQuotaUsed += detailsQuota;

      // Process each video
      for (const video of videoDetails) {
        // Get comments
        const { comments, quotaUsed: commentsQuota } = await getVideoComments(
          video.id,
          maxCommentsPerVideo
        );
        totalQuotaUsed += commentsQuota;

        // Extract signals from comments
        for (const comment of comments) {
          const snippet = comment.snippet.topLevelComment.snippet;
          const commentSignals = extractSignalsFromComment(
            snippet.textOriginal,
            snippet.authorDisplayName,
            snippet.likeCount
          );
          signals.push(...commentSignals);
        }

        // Create CISESource
        sources.push(toCISESource(video, comments, brand));
      }
    } catch (error) {
      console.error(`Error scraping YouTube ads for "${term}":`, error);
    }
  }

  return {
    sources,
    signals,
    pagination: {
      nextPageToken: lastPageToken,
      hasMore: lastPageToken !== null,
    },
    quotaUsed: totalQuotaUsed,
  };
}

/**
 * Estimates quota usage for a scraping operation
 *
 * @param searchTermCount - Number of search terms
 * @param videosPerTerm - Videos per search term
 * @param withComments - Whether to fetch comments
 * @returns Estimated quota units
 */
export function estimateAdQuotaUsage(
  searchTermCount: number,
  videosPerTerm: number,
  withComments: boolean
): number {
  const searchQuota = QUOTA_COSTS.search * searchTermCount;
  const detailsQuota = QUOTA_COSTS.videos * searchTermCount * videosPerTerm;
  const commentsQuota = withComments
    ? QUOTA_COSTS.commentThreads * searchTermCount * videosPerTerm
    : 0;

  return searchQuota + detailsQuota + commentsQuota;
}

/**
 * Gets signal type counts from an array of signals
 */
export function getSignalTypeCounts(signals: AdReceptionSignal[]): Record<string, number> {
  const counts: Record<string, number> = {
    format_preference: 0,
    emotional_response: 0,
    trust_credibility: 0,
    cultural_resonance: 0,
  };

  for (const signal of signals) {
    counts[signal.type] = (counts[signal.type] ?? 0) + 1;
  }

  return counts;
}
