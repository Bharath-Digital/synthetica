/**
 * YouTube Data API v3 Scraper for CISE
 *
 * Fetches videos and comments from YouTube for consumer intelligence.
 * Requires YOUTUBE_API_KEY environment variable.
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

/** Search terms by category for Indian market */
const CATEGORY_SEARCH_TERMS: Record<string, string[]> = {
  skincare: ['best skincare products india', 'skincare routine indian skin', 'sunscreen review india'],
  fitness: ['home workout india', 'gym workout indian', 'protein powder review india'],
  supplements: ['whey protein india review', 'supplements india', 'creatine review hindi'],
  gaming: ['gaming laptop india', 'best gaming setup india', 'mobile gaming india'],
  finance: ['mutual funds india', 'stock market india beginners', 'SIP investment india'],
  tech: ['smartphone review india', 'tech gadgets india', 'laptop review hindi'],
  food: ['indian cooking recipes', 'healthy diet india', 'restaurant review india'],
  fashion: ['fashion tips india', 'ethnic wear styling', 'men fashion india'],
  electronics: ['best tv india', 'headphones review india', 'smart home india'],
  health: ['health tips hindi', 'ayurveda wellness', 'doctor advice india'],
};

/** YouTube video search result item */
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

/** Configuration for YouTube scraper */
export interface YouTubeScraperConfig {
  category: string;
  searchTerms?: string[];
  maxVideos?: number;
  maxCommentsPerVideo?: number;
  regionCode?: string;
  relevanceLanguage?: string;
  pageToken?: string;
}

/** Result from YouTube scraper */
export interface YouTubeScraperResult {
  sources: Omit<CISESource, 'id'>[];
  pagination: {
    nextPageToken: string | null;
    hasMore: boolean;
  };
  quotaUsed: number;
}

/** Extracted video with comments */
interface ExtractedVideo {
  videoId: string;
  title: string;
  description: string;
  channelTitle: string;
  channelId: string;
  publishedAt: Date;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  tags: string[];
  comments: ExtractedYouTubeComment[];
}

interface ExtractedYouTubeComment {
  commentId: string;
  text: string;
  authorName: string;
  likeCount: number;
  publishedAt: Date;
  replyCount: number;
}

/**
 * Gets the YouTube API key from environment
 * @throws Error if YOUTUBE_API_KEY is not set
 */
function getApiKey(): string {
  const apiKey = (globalThis as unknown as { YOUTUBE_API_KEY?: string }).YOUTUBE_API_KEY
    || (typeof process !== 'undefined' ? process.env?.YOUTUBE_API_KEY : undefined);

  if (!apiKey) {
    throw new Error('YOUTUBE_API_KEY environment variable is required');
  }

  return apiKey;
}

/**
 * Sanitizes a URL for logging by masking the API key parameter.
 * The API key is replaced with '[REDACTED]' to prevent accidental exposure in logs.
 */
function sanitizeUrl(url: string): string {
  return url.replace(/([?&])key=[^&]+/, '$1key=[REDACTED]');
}

/**
 * Makes a request to YouTube Data API
 *
 * NOTE: The YouTube Data API v3 requires the API key to be passed as a URL query
 * parameter ('key'). This is an API requirement, not a bug. Unlike other Google APIs
 * that accept keys via headers, YouTube's API specifically mandates URL-based key auth.
 * See: https://developers.google.com/youtube/v3/getting-started#calling-the-api
 *
 * SECURITY: The sanitizeUrl() function is used to mask the key in any logged URLs.
 */
async function fetchYouTubeApi<T>(endpoint: string, params: Record<string, string>): Promise<T> {
  const apiKey = getApiKey();
  const url = new URL(`${YOUTUBE_API_BASE}/${endpoint}`);

  // API key MUST be in URL - YouTube Data API v3 requirement (see function docstring)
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
    // Use sanitizeUrl to prevent API key from being logged
    throw new Error(`YouTube API error: ${response.status} ${response.statusText} - ${sanitizeUrl(url.toString())} - ${errorBody}`);
  }

  return response.json() as Promise<T>;
}

/**
 * Searches for videos by query
 */
async function searchVideos(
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
    order: 'viewCount',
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
 * Gets comment threads for a video.
 *
 * NOTE: YouTube Data API v3 does not support batch comment fetching across
 * multiple videos in a single request. Each video requires a separate API call.
 * Consider caching results or implementing a job queue for high-volume use cases.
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
 * Converts extracted YouTube data to CISESource format
 */
function toCISESource(video: ExtractedVideo, category: string): Omit<CISESource, 'id'> {
  const commentTexts = video.comments
    .map(
      (c) =>
        `[${c.authorName}] (likes:${c.likeCount}, replies:${c.replyCount}): ${c.text}`
    )
    .join('\n---\n');

  const rawText = [
    `[VIDEO] ${video.title}`,
    `Channel: ${video.channelTitle}`,
    `Views: ${video.viewCount.toLocaleString()} | Likes: ${video.likeCount.toLocaleString()} | Comments: ${video.commentCount.toLocaleString()}`,
    `Published: ${video.publishedAt.toISOString()}`,
    video.tags.length > 0 ? `Tags: ${video.tags.join(', ')}` : '',
    '',
    '=== DESCRIPTION ===',
    video.description.slice(0, 1000),
    '',
    '=== TOP COMMENTS ===',
    commentTexts,
  ]
    .filter(Boolean)
    .join('\n');

  const sourceType: SourceType = 'social';

  return {
    category,
    sourceType,
    platform: 'youtube',
    rawText,
    url: `https://www.youtube.com/watch?v=${video.videoId}`,
    scrapedAt: new Date().toISOString(),
    language: 'en',
  };
}

/**
 * Main YouTube scraper function
 *
 * @param config - Scraper configuration
 * @returns Array of CISESource-compatible objects with pagination info
 *
 * @example
 * ```ts
 * const result = await scrapeYouTube({
 *   category: 'skincare',
 *   maxVideos: 10,
 *   maxCommentsPerVideo: 50,
 * });
 * console.log(result.sources);
 * console.log(`Quota used: ${result.quotaUsed}`);
 * ```
 */
export async function scrapeYouTube(config: YouTubeScraperConfig): Promise<YouTubeScraperResult> {
  const {
    category,
    searchTerms = CATEGORY_SEARCH_TERMS[category] || [category],
    maxVideos = 10,
    maxCommentsPerVideo = 100,
    regionCode = 'IN',
    relevanceLanguage = 'en',
    pageToken,
  } = config;

  const sources: Omit<CISESource, 'id'>[] = [];
  let totalQuotaUsed = 0;
  let lastPageToken: string | null = null;
  let totalCollected = 0;

  for (const term of searchTerms) {
    if (totalCollected >= maxVideos) break;

    try {
      const remaining = maxVideos - totalCollected;
      const searchResult = await searchVideos(
        term,
        remaining,
        regionCode,
        relevanceLanguage,
        pageToken
      );

      totalQuotaUsed += searchResult.quotaUsed;
      lastPageToken = searchResult.nextPageToken;

      const videoIds = searchResult.videos.map((v) => v.id.videoId);
      const { videos: videoDetails, quotaUsed: detailsQuota } = await getVideoDetails(videoIds);
      totalQuotaUsed += detailsQuota;

      for (const video of videoDetails) {
        if (totalCollected >= maxVideos) break;

        const { comments, quotaUsed: commentsQuota } = await getVideoComments(
          video.id,
          maxCommentsPerVideo
        );
        totalQuotaUsed += commentsQuota;

        const extractedVideo: ExtractedVideo = {
          videoId: video.id,
          title: video.snippet.title,
          description: video.snippet.description,
          channelTitle: video.snippet.channelTitle,
          channelId: video.snippet.channelId,
          publishedAt: new Date(video.snippet.publishedAt),
          viewCount: parseInt(video.statistics.viewCount, 10) || 0,
          likeCount: parseInt(video.statistics.likeCount || '0', 10),
          commentCount: parseInt(video.statistics.commentCount || '0', 10),
          tags: video.snippet.tags || [],
          comments: comments.map((c) => ({
            commentId: c.id,
            text: c.snippet.topLevelComment.snippet.textOriginal,
            authorName: c.snippet.topLevelComment.snippet.authorDisplayName,
            likeCount: c.snippet.topLevelComment.snippet.likeCount,
            publishedAt: new Date(c.snippet.topLevelComment.snippet.publishedAt),
            replyCount: c.snippet.totalReplyCount,
          })),
        };

        sources.push(toCISESource(extractedVideo, category));
        totalCollected++;
      }
    } catch (error) {
      console.error(`Error searching YouTube for "${term}":`, error);
    }
  }

  return {
    sources,
    pagination: {
      nextPageToken: lastPageToken,
      hasMore: lastPageToken !== null,
    },
    quotaUsed: totalQuotaUsed,
  };
}

/**
 * Gets search terms for a category
 */
export function getYouTubeSearchTerms(category: string): string[] {
  return CATEGORY_SEARCH_TERMS[category] || [category];
}

/**
 * Estimates quota usage for a scraping operation
 *
 * @param videoCount - Number of videos to fetch
 * @param withComments - Whether to fetch comments
 * @returns Estimated quota units
 */
export function estimateQuotaUsage(videoCount: number, withComments: boolean): number {
  const searchQuota = QUOTA_COSTS.search;
  const detailsQuota = QUOTA_COSTS.videos * videoCount;
  const commentsQuota = withComments ? QUOTA_COSTS.commentThreads * videoCount : 0;

  return searchQuota + detailsQuota + commentsQuota;
}
