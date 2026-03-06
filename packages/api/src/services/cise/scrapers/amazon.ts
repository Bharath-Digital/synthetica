/**
 * Amazon.in Review Scraper
 * Scrapes product reviews from Amazon India for CISE analysis
 */

import type { CISESource, SourceType } from '@synthetica/shared';
import {
  getScrapingHeaders,
  retryWithBackoff,
  waitForRateLimit,
  extractByPattern,
  extractAllByPattern,
  stripHtml,
  parseReviewDate,
  classifyReviewSentiment,
  isDuplicate,
  clearDeduplicationCache,
  ScraperError,
  type ScrapedReview,
} from './utils.js';

const AMAZON_DOMAIN = 'amazon.in';
const AMAZON_BASE_URL = 'https://www.amazon.in';

/** ASIN format: 10 alphanumeric characters */
const ASIN_PATTERN = /^[A-Z0-9]{10}$/;

/** Maximum total items to scrape across all pages */
const MAX_TOTAL_ITEMS = 1000;

/**
 * Validates ASIN format (Amazon Standard Identification Number)
 * @param asin - The ASIN to validate
 * @returns true if valid, false otherwise
 */
function isValidAsin(asin: string): boolean {
  return ASIN_PATTERN.test(asin.toUpperCase());
}

/** Configuration for Amazon scraper */
export interface AmazonScraperConfig {
  /** Amazon Standard Identification Number */
  asin: string;
  /** Product category for classification */
  category: string;
  /** Maximum number of pages to scrape (default: 10) */
  maxPages?: number;
  /** Filter by star rating (optional) */
  filterStars?: 1 | 2 | 3 | 4 | 5;
}

/** Result from Amazon scraper */
export interface AmazonScraperResult {
  reviews: ScrapedReview[];
  sources: CISESource[];
  objectionBank: ScrapedReview[];
  purchaseDrivers: ScrapedReview[];
  totalScraped: number;
  pagesScraped: number;
}

/**
 * Builds the URL for Amazon review pages
 * @param asin - Product ASIN
 * @param page - Page number (1-indexed)
 * @param filterStars - Optional star rating filter
 */
function buildReviewUrl(asin: string, page: number, filterStars?: number): string {
  const params = new URLSearchParams({
    pageNumber: String(page),
    reviewerType: 'all_reviews',
    sortBy: 'recent',
  });

  if (filterStars) {
    params.set('filterByStar', `${filterStars}_star`);
  }

  return `${AMAZON_BASE_URL}/product-reviews/${asin}?${params.toString()}`;
}

/**
 * Fetches a review page from Amazon
 * @param url - The URL to fetch
 * @returns HTML content of the page
 */
async function fetchReviewPage(url: string): Promise<string> {
  await waitForRateLimit(AMAZON_DOMAIN);

  const response = await retryWithBackoff(async () => {
    const res = await fetch(url, {
      headers: getScrapingHeaders(),
      redirect: 'follow',
    });

    if (!res.ok) {
      throw new ScraperError(
        `HTTP ${res.status}: ${res.statusText}`,
        'amazon',
        url,
        res.status
      );
    }

    return res;
  });

  return response.text();
}

/**
 * Parses a single review block from Amazon HTML
 * @param reviewHtml - HTML of a single review
 * @param url - URL of the review page
 */
function parseReviewBlock(reviewHtml: string, url: string): ScrapedReview | null {
  // Extract reviewer name
  const reviewerName = extractByPattern(
    reviewHtml,
    /class="a-profile-name"[^>]*>([^<]+)</i
  ) ?? 'Anonymous';

  // Extract star rating (1-5)
  const ratingMatch = reviewHtml.match(/(\d(?:\.\d)?)\s*out of\s*5\s*stars/i)
    ?? reviewHtml.match(/a-star-(\d)/i);

  const rating = ratingMatch?.[1]
    ? Math.round(parseFloat(ratingMatch[1]))
    : 0;

  if (rating === 0) {
    return null; // Invalid review without rating
  }

  // Extract review title
  const title = extractByPattern(
    reviewHtml,
    /data-hook="review-title"[^>]*>(?:<span[^>]*>)?([^<]+)/i
  ) ?? extractByPattern(
    reviewHtml,
    /review-title[^>]*>[\s\S]*?<span[^>]*>([^<]+)</i
  ) ?? '';

  // Extract review body
  const body = extractByPattern(
    reviewHtml,
    /data-hook="review-body"[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i
  ) ?? extractByPattern(
    reviewHtml,
    /review-text-content[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i
  ) ?? '';

  if (!body.trim()) {
    return null; // Skip reviews without content
  }

  // Extract date
  const dateMatch = extractByPattern(
    reviewHtml,
    /data-hook="review-date"[^>]*>([^<]+)</i
  ) ?? extractByPattern(
    reviewHtml,
    /review-date[^>]*>([^<]+)</i
  ) ?? '';

  const date = parseReviewDate(dateMatch);

  // Check verified purchase
  const verifiedPurchase = /verified\s*purchase/i.test(reviewHtml);

  return {
    reviewerName,
    rating,
    title,
    body,
    date: date ?? new Date().toISOString(),
    verifiedPurchase,
    sentiment: classifyReviewSentiment(rating),
    platform: 'amazon.in',
    url,
  };
}

/**
 * Extracts all review blocks from a page
 * @param html - Full page HTML
 * @returns Array of review HTML blocks
 */
function extractReviewBlocks(html: string): string[] {
  const blocks: string[] = [];

  // Match review containers - Amazon uses data-hook="review"
  const reviewPattern = /<div[^>]*data-hook="review"[^>]*>([\s\S]*?)(?=<div[^>]*data-hook="review"|<\/div>\s*<\/div>\s*<div[^>]*id="cm_cr-pagination)/gi;

  let match: RegExpExecArray | null;
  while ((match = reviewPattern.exec(html)) !== null) {
    blocks.push(match[0]);
  }

  // Fallback pattern for different page structures
  if (blocks.length === 0) {
    const altPattern = /<div[^>]*class="[^"]*review[^"]*"[^>]*id="[^"]*R[A-Z0-9]+"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*review[^"]*"[^>]*id="|<div[^>]*class="[^"]*pagination)/gi;

    while ((match = altPattern.exec(html)) !== null) {
      blocks.push(match[0]);
    }
  }

  return blocks;
}

/**
 * Checks if there are more pages to scrape
 * @param html - Current page HTML
 * @param currentPage - Current page number
 */
function hasNextPage(html: string, currentPage: number): boolean {
  // Check for "Next page" link
  if (/class="[^"]*a-disabled[^"]*"[^>]*>\s*Next/i.test(html)) {
    return false;
  }

  // Check if current page is the last in pagination
  const maxPageMatch = html.match(/page=(\d+)[^>]*>\s*\d+\s*<\/a>\s*<\/li>\s*<li[^>]*class="[^"]*a-last/i);
  if (maxPageMatch?.[1]) {
    const maxPage = parseInt(maxPageMatch[1], 10);
    return currentPage < maxPage;
  }

  // Check for any next page indicator
  return /class="[^"]*a-last[^"]*"[^>]*>\s*<a[^>]*href/i.test(html);
}

/**
 * Converts a scraped review to CISESource format
 * @param review - The scraped review
 * @param category - Product category
 */
function reviewToCISESource(review: ScrapedReview, category: string): CISESource {
  return {
    id: '', // Will be generated by the caller
    category,
    sourceType: 'review' as SourceType,
    platform: 'amazon.in',
    rawText: `${review.title}\n\n${review.body}`,
    url: review.url,
    scrapedAt: new Date().toISOString(),
    language: 'en',
  };
}

/**
 * Scrapes Amazon.in product reviews
 * @param config - Scraper configuration
 * @returns Scraped reviews and CISE sources
 */
export async function scrapeAmazonReviews(
  config: AmazonScraperConfig
): Promise<AmazonScraperResult> {
  const { asin, category, maxPages = 10, filterStars } = config;

  // Validate ASIN format
  if (!isValidAsin(asin)) {
    throw new ScraperError(
      `Invalid ASIN format: "${asin}". ASIN must be 10 alphanumeric characters.`,
      'amazon',
      '',
      400
    );
  }

  clearDeduplicationCache();

  const reviews: ScrapedReview[] = [];
  const sources: CISESource[] = [];
  let pagesScraped = 0;

  for (let page = 1; page <= maxPages; page++) {
    const url = buildReviewUrl(asin, page, filterStars);

    let html: string;
    try {
      html = await fetchReviewPage(url);
    } catch (error) {
      if (error instanceof ScraperError && error.statusCode === 404) {
        break; // Product not found or no more pages
      }
      throw error;
    }

    const reviewBlocks = extractReviewBlocks(html);

    if (reviewBlocks.length === 0) {
      break; // No reviews found on this page
    }

    for (const block of reviewBlocks) {
      // Enforce total items limit
      if (reviews.length >= MAX_TOTAL_ITEMS) {
        break;
      }

      const review = parseReviewBlock(block, url);

      if (review) {
        const contentKey = `${review.reviewerName}:${review.body}`;
        const duplicate = await isDuplicate(contentKey);

        if (!duplicate) {
          reviews.push(review);
          sources.push(reviewToCISESource(review, category));
        }
      }
    }

    pagesScraped++;

    // Stop if we've hit the total items limit
    if (reviews.length >= MAX_TOTAL_ITEMS) {
      break;
    }

    if (!hasNextPage(html, page)) {
      break;
    }
  }

  // Separate reviews by sentiment
  const objectionBank = reviews.filter((r) => r.sentiment === 'objection');
  const purchaseDrivers = reviews.filter((r) => r.sentiment === 'driver');

  return {
    reviews,
    sources,
    objectionBank,
    purchaseDrivers,
    totalScraped: reviews.length,
    pagesScraped,
  };
}

/**
 * Scrapes reviews for multiple ASINs in a category
 * @param asins - Array of ASINs to scrape
 * @param category - Product category
 * @param maxPagesPerProduct - Max pages per ASIN (default: 5)
 */
export async function scrapeAmazonCategory(
  asins: string[],
  category: string,
  maxPagesPerProduct: number = 5
): Promise<AmazonScraperResult> {
  const allReviews: ScrapedReview[] = [];
  const allSources: CISESource[] = [];
  let totalPages = 0;

  clearDeduplicationCache();

  for (const asin of asins) {
    // Stop if we've hit the total items limit
    if (allReviews.length >= MAX_TOTAL_ITEMS) {
      break;
    }

    try {
      const result = await scrapeAmazonReviews({
        asin,
        category,
        maxPages: maxPagesPerProduct,
      });

      allReviews.push(...result.reviews);
      allSources.push(...result.sources);
      totalPages += result.pagesScraped;
    } catch (error) {
      // Log error but continue with other ASINs
      console.error(`Failed to scrape ASIN "${asin}":`, error instanceof Error ? error.message : 'Unknown error');
    }
  }

  const objectionBank = allReviews.filter((r) => r.sentiment === 'objection');
  const purchaseDrivers = allReviews.filter((r) => r.sentiment === 'driver');

  return {
    reviews: allReviews,
    sources: allSources,
    objectionBank,
    purchaseDrivers,
    totalScraped: allReviews.length,
    pagesScraped: totalPages,
  };
}
