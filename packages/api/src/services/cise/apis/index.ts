/**
 * CISE API Scrapers Index
 *
 * Exports all API scrapers for the Category Intelligence Source Engine.
 * These scrapers gather consumer insights from various platforms.
 */

import type { CISESource } from '@synthetica/shared';

// Re-export all scrapers
export {
  scrapeReddit,
  getSubredditsForCategory,
  getSearchTermsForCategory,
  type RedditScraperConfig,
  type RedditScraperResult,
} from './reddit.js';

export {
  scrapeYouTube,
  getYouTubeSearchTerms,
  estimateQuotaUsage,
  type YouTubeScraperConfig,
  type YouTubeScraperResult,
} from './youtube.js';

export {
  searchAds,
  getAdById,
  getAdsByPage,
  isRealScrapingAvailable,
  getSupportedCountries,
  type MetaAdLibScraperConfig,
  type MetaAdLibScraperResult,
  type MetaAdRecord,
  type AdMediaType,
  type EstimatedSpend,
} from './meta-adlib.js';

/** Supported API scraper types */
export type APIScraperType = 'reddit' | 'youtube' | 'meta-adlib';

/** Base configuration shared by all scrapers */
export interface BaseScraperConfig {
  /** Product/market category */
  category: string;
  /** Maximum results to return */
  limit?: number;
  /** Country/region code */
  country?: string;
}

/** Configuration for running an API scraper */
export interface APIScraperConfig extends BaseScraperConfig {
  /** Type of scraper to run */
  type: APIScraperType;

  /** Reddit-specific options */
  reddit?: {
    subreddits?: string[];
    searchTerms?: string[];
    maxCommentsPerPost?: number;
    after?: string;
  };

  /** YouTube-specific options */
  youtube?: {
    searchTerms?: string[];
    maxCommentsPerVideo?: number;
    regionCode?: string;
    relevanceLanguage?: string;
    pageToken?: string;
  };

  /** Meta Ad Library-specific options */
  metaAdLib?: {
    activeOnly?: boolean;
    mediaType?: 'image' | 'video' | 'carousel' | 'unknown';
    pageId?: string;
  };
}

/** Result from any API scraper */
export interface APIScraperResult {
  /** Scraped sources in CISESource format */
  sources: Omit<CISESource, 'id'>[];
  /** Pagination information */
  pagination: {
    hasMore: boolean;
    cursor?: string;
  };
  /** Additional metadata */
  metadata: {
    scraperType: APIScraperType;
    category: string;
    scrapedAt: string;
    /** YouTube-specific: quota units used */
    quotaUsed?: number;
  };
}

/**
 * Runs an API scraper based on configuration
 *
 * @param config - Scraper configuration
 * @returns Scraped sources and metadata
 *
 * @example
 * ```ts
 * // Scrape Reddit
 * const redditResult = await runAPIScraper({
 *   type: 'reddit',
 *   category: 'skincare',
 *   limit: 25,
 * });
 *
 * // Scrape YouTube
 * const youtubeResult = await runAPIScraper({
 *   type: 'youtube',
 *   category: 'fitness',
 *   limit: 10,
 *   youtube: { maxCommentsPerVideo: 50 },
 * });
 *
 * // Scrape Meta Ad Library (stub)
 * const metaResult = await runAPIScraper({
 *   type: 'meta-adlib',
 *   category: 'supplements',
 *   country: 'IN',
 * });
 * ```
 */
export async function runAPIScraper(config: APIScraperConfig): Promise<APIScraperResult> {
  const { type, category, limit, country } = config;
  const scrapedAt = new Date().toISOString();

  switch (type) {
    case 'reddit': {
      const { scrapeReddit } = await import('./reddit.js');
      const result = await scrapeReddit({
        category,
        limit,
        subreddits: config.reddit?.subreddits,
        searchTerms: config.reddit?.searchTerms,
        maxCommentsPerPost: config.reddit?.maxCommentsPerPost,
        after: config.reddit?.after,
      });

      return {
        sources: result.sources,
        pagination: {
          hasMore: result.pagination.hasMore,
          cursor: result.pagination.after || undefined,
        },
        metadata: {
          scraperType: 'reddit',
          category,
          scrapedAt,
        },
      };
    }

    case 'youtube': {
      const { scrapeYouTube } = await import('./youtube.js');
      const result = await scrapeYouTube({
        category,
        maxVideos: limit,
        searchTerms: config.youtube?.searchTerms,
        maxCommentsPerVideo: config.youtube?.maxCommentsPerVideo,
        regionCode: config.youtube?.regionCode || country || 'IN',
        relevanceLanguage: config.youtube?.relevanceLanguage || 'en',
        pageToken: config.youtube?.pageToken,
      });

      return {
        sources: result.sources,
        pagination: {
          hasMore: result.pagination.hasMore,
          cursor: result.pagination.nextPageToken || undefined,
        },
        metadata: {
          scraperType: 'youtube',
          category,
          scrapedAt,
          quotaUsed: result.quotaUsed,
        },
      };
    }

    case 'meta-adlib': {
      const { searchAds } = await import('./meta-adlib.js');
      const result = await searchAds({
        category,
        country: country || 'IN',
        limit,
        activeOnly: config.metaAdLib?.activeOnly,
        mediaType: config.metaAdLib?.mediaType,
        pageId: config.metaAdLib?.pageId,
      });

      // Convert Meta ads to CISESource format
      const sources: Omit<CISESource, 'id'>[] = result.ads.map((ad) => ({
        category,
        sourceType: 'social' as const,
        platform: 'meta-adlib',
        rawText: [
          `[AD] ${ad.pageName}`,
          `Ad ID: ${ad.adId}`,
          `Media: ${ad.mediaType} | Active: ${ad.isActive}`,
          `Started: ${ad.startDate}`,
          `Est. Spend: ${ad.estimatedSpend.lowerBound}-${ad.estimatedSpend.upperBound} ${ad.estimatedSpend.currency}`,
          `Platforms: ${ad.platforms.join(', ')}`,
          '',
          '=== AD COPY ===',
          ad.adText,
          ad.landingUrl ? `\nLanding: ${ad.landingUrl}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        url: ad.adLibraryUrl || undefined,
        scrapedAt,
        language: 'en',
      }));

      return {
        sources,
        pagination: {
          hasMore: result.hasMore,
        },
        metadata: {
          scraperType: 'meta-adlib',
          category,
          scrapedAt,
        },
      };
    }

    default: {
      const exhaustiveCheck: never = type;
      throw new Error(`Unknown scraper type: ${exhaustiveCheck}`);
    }
  }
}

/**
 * Runs multiple scrapers in parallel
 *
 * @param configs - Array of scraper configurations
 * @returns Combined results from all scrapers
 */
export async function runMultipleScrapers(
  configs: APIScraperConfig[]
): Promise<APIScraperResult[]> {
  return Promise.all(configs.map((config) => runAPIScraper(config)));
}

/**
 * Gets all available scraper types
 */
export function getAvailableScrapers(): APIScraperType[] {
  return ['reddit', 'youtube', 'meta-adlib'];
}

/**
 * Checks if a scraper type requires API keys
 */
export function requiresApiKey(type: APIScraperType): boolean {
  switch (type) {
    case 'youtube':
      return true;
    case 'reddit':
      return false; // Uses public JSON API
    case 'meta-adlib':
      return false; // Stub mode, real mode will need auth
    default:
      return false;
  }
}
