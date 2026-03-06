/**
 * CISE Scrapers - Entry Point
 * E-commerce review and social media scrapers for Category Intelligence Source Engine
 */

import type { CISESource } from '@synthetica/shared';
import {
  scrapeAmazonReviews,
  scrapeAmazonCategory,
  type AmazonScraperConfig,
  type AmazonScraperResult,
} from './amazon.js';
import {
  scrapeFlipkartReviews,
  scrapeFlipkartCategory,
  type FlipkartScraperConfig,
  type FlipkartScraperResult,
} from './flipkart.js';
import {
  scrapeQuora,
  scrapeQuoraMultiple,
  type QuoraAnswer,
  type QuoraScraperResult,
} from './quora.js';
import {
  TwitterScraper,
  createTwitterScraper,
  scrapeTwitter,
  scrapeTwitterForCategory,
  type TwitterScraperConfig,
  type TwitterScraperResult,
  type ScrapedTweet,
} from './twitter.js';
import {
  ShareChatScraper,
  createShareChatScraper,
  scrapeShareChat,
  type ShareChatScraperConfig,
  type ShareChatScraperResult,
  type ShareChatPost,
  type ShareChatLanguage,
} from './sharechat.js';
import { type ScrapedReview, clearDeduplicationCache } from './utils.js';

// Re-export e-commerce scrapers
export {
  scrapeAmazonReviews,
  scrapeAmazonCategory,
  scrapeFlipkartReviews,
  scrapeFlipkartCategory,
};

// Re-export forum scrapers
export {
  scrapeQuora,
  scrapeQuoraMultiple,
};

// Re-export social media scrapers
export {
  TwitterScraper,
  createTwitterScraper,
  scrapeTwitter,
  scrapeTwitterForCategory,
  ShareChatScraper,
  createShareChatScraper,
  scrapeShareChat,
};

// Re-export types
export type {
  AmazonScraperConfig,
  AmazonScraperResult,
  FlipkartScraperConfig,
  FlipkartScraperResult,
  QuoraAnswer,
  QuoraScraperResult,
  TwitterScraperConfig,
  TwitterScraperResult,
  ScrapedTweet,
  ShareChatScraperConfig,
  ShareChatScraperResult,
  ShareChatPost,
  ShareChatLanguage,
  ScrapedReview,
};

// Re-export utilities
export {
  clearDeduplicationCache,
  getRotatingUserAgent,
  getScrapingHeaders,
  retryWithBackoff,
  waitForRateLimit,
  stripHtml,
  parseReviewDate,
  classifyReviewSentiment,
  ScraperError,
} from './utils.js';

/** Supported scraper platforms */
export type ScraperPlatform = 'amazon' | 'flipkart';

/**
 * Configuration for running scrapers
 */
export interface ScraperConfig {
  /** Platform to scrape */
  platform: ScraperPlatform;
  /** Product category for classification */
  category: string;
  /** Maximum pages to scrape per product (default: 10) */
  maxPages?: number;
  /** Search terms or product identifiers */
  searchTerms: string[];
  /** Filter by star rating (optional) */
  filterStars?: 1 | 2 | 3 | 4 | 5;
}

/**
 * Unified result from any scraper
 */
export interface ScraperResult {
  platform: ScraperPlatform;
  reviews: ScrapedReview[];
  sources: CISESource[];
  objectionBank: ScrapedReview[];
  purchaseDrivers: ScrapedReview[];
  totalScraped: number;
  pagesScraped: number;
}

/**
 * Runs the appropriate scraper based on configuration
 * @param config - Scraper configuration
 * @returns Unified scraper result
 * @throws Error if platform is not supported
 *
 * @example
 * ```typescript
 * const result = await runScraper({
 *   platform: 'amazon',
 *   category: 'smartphones',
 *   searchTerms: ['B0CHX3QBCH', 'B0CHX1Z93L'], // ASINs
 *   maxPages: 5,
 * });
 *
 * console.log(`Scraped ${result.totalScraped} reviews`);
 * console.log(`Objections: ${result.objectionBank.length}`);
 * console.log(`Drivers: ${result.purchaseDrivers.length}`);
 * ```
 */
export async function runScraper(config: ScraperConfig): Promise<ScraperResult> {
  const { platform, category, maxPages = 10, searchTerms, filterStars } = config;

  if (!searchTerms || searchTerms.length === 0) {
    throw new Error('At least one search term (product ID) is required');
  }

  clearDeduplicationCache();

  switch (platform) {
    case 'amazon': {
      if (searchTerms.length === 1) {
        const result = await scrapeAmazonReviews({
          asin: searchTerms[0]!,
          category,
          maxPages,
          filterStars,
        });
        return {
          platform: 'amazon',
          ...result,
        };
      }

      const result = await scrapeAmazonCategory(
        searchTerms,
        category,
        Math.min(maxPages, 5) // Limit per-product pages when scraping multiple
      );
      return {
        platform: 'amazon',
        ...result,
      };
    }

    case 'flipkart': {
      if (searchTerms.length === 1) {
        const result = await scrapeFlipkartReviews({
          productId: searchTerms[0]!,
          category,
          maxPages,
          filterStars,
        });
        return {
          platform: 'flipkart',
          ...result,
        };
      }

      const result = await scrapeFlipkartCategory(
        searchTerms,
        category,
        Math.min(maxPages, 5)
      );
      return {
        platform: 'flipkart',
        ...result,
      };
    }

    default: {
      const exhaustiveCheck: never = platform;
      throw new Error(`Unsupported platform: ${exhaustiveCheck}`);
    }
  }
}

/**
 * Runs multiple scrapers in parallel
 * @param configs - Array of scraper configurations
 * @returns Array of scraper results
 *
 * @example
 * ```typescript
 * const results = await runMultipleScrapers([
 *   { platform: 'amazon', category: 'smartphones', searchTerms: ['B0CHX3QBCH'] },
 *   { platform: 'flipkart', category: 'smartphones', searchTerms: ['MOBFWQ6BXGJCEAUN'] },
 * ]);
 * ```
 */
export async function runMultipleScrapers(
  configs: ScraperConfig[]
): Promise<ScraperResult[]> {
  return Promise.all(configs.map(runScraper));
}

/**
 * Aggregates results from multiple scrapers
 * @param results - Array of scraper results
 * @returns Combined result with all reviews and sources
 */
export function aggregateScraperResults(results: ScraperResult[]): {
  reviews: ScrapedReview[];
  sources: CISESource[];
  objectionBank: ScrapedReview[];
  purchaseDrivers: ScrapedReview[];
  totalScraped: number;
  platformBreakdown: Record<ScraperPlatform, number>;
} {
  const allReviews: ScrapedReview[] = [];
  const allSources: CISESource[] = [];
  const platformBreakdown: Record<ScraperPlatform, number> = {
    amazon: 0,
    flipkart: 0,
  };

  for (const result of results) {
    allReviews.push(...result.reviews);
    allSources.push(...result.sources);
    platformBreakdown[result.platform] += result.totalScraped;
  }

  return {
    reviews: allReviews,
    sources: allSources,
    objectionBank: allReviews.filter((r) => r.sentiment === 'objection'),
    purchaseDrivers: allReviews.filter((r) => r.sentiment === 'driver'),
    totalScraped: allReviews.length,
    platformBreakdown,
  };
}
