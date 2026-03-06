/**
 * Flipkart.com Review Scraper
 * Scrapes product reviews from Flipkart for CISE analysis
 */

import type { CISESource, SourceType } from '@synthetica/shared';
import {
  getScrapingHeaders,
  retryWithBackoff,
  waitForRateLimit,
  extractByPattern,
  stripHtml,
  parseReviewDate,
  classifyReviewSentiment,
  isDuplicate,
  clearDeduplicationCache,
  ScraperError,
  type ScrapedReview,
} from './utils.js';

const FLIPKART_DOMAIN = 'flipkart.com';
const FLIPKART_BASE_URL = 'https://www.flipkart.com';

/** Configuration for Flipkart scraper */
export interface FlipkartScraperConfig {
  /** Product ID (pid) from Flipkart URL */
  productId: string;
  /** Product category for classification */
  category: string;
  /** Maximum number of pages to scrape (default: 10) */
  maxPages?: number;
  /** Filter by star rating (optional) */
  filterStars?: 1 | 2 | 3 | 4 | 5;
}

/** Result from Flipkart scraper */
export interface FlipkartScraperResult {
  reviews: ScrapedReview[];
  sources: CISESource[];
  objectionBank: ScrapedReview[];
  purchaseDrivers: ScrapedReview[];
  totalScraped: number;
  pagesScraped: number;
}

/** Flipkart review JSON structure (when available) */
interface FlipkartReviewJson {
  value?: {
    text?: string;
    title?: string;
    author?: string;
    rating?: number;
    certifiedBuyer?: boolean;
    date?: string;
  };
}

/**
 * Builds the URL for Flipkart review pages
 * @param productId - Product ID
 * @param page - Page number (1-indexed)
 * @param filterStars - Optional star rating filter
 */
function buildReviewUrl(productId: string, page: number, filterStars?: number): string {
  const params = new URLSearchParams({
    pid: productId,
    page: String(page),
    sort: 'MOST_RECENT',
  });

  if (filterStars) {
    params.set('rating', String(filterStars));
  }

  return `${FLIPKART_BASE_URL}/product-reviews/${productId}?${params.toString()}`;
}

/**
 * Fetches a review page from Flipkart
 * @param url - The URL to fetch
 * @returns HTML content of the page
 */
async function fetchReviewPage(url: string): Promise<string> {
  await waitForRateLimit(FLIPKART_DOMAIN);

  const response = await retryWithBackoff(async () => {
    const res = await fetch(url, {
      headers: {
        ...getScrapingHeaders(),
        'X-Requested-With': 'XMLHttpRequest',
      },
      redirect: 'follow',
    });

    if (!res.ok) {
      throw new ScraperError(
        `HTTP ${res.status}: ${res.statusText}`,
        'flipkart',
        url,
        res.status
      );
    }

    return res;
  });

  return response.text();
}

/**
 * Attempts to parse JSON review data from script tags
 * @param html - Page HTML
 */
function tryParseJsonReviews(html: string): FlipkartReviewJson[] {
  const jsonReviews: FlipkartReviewJson[] = [];

  // Flipkart sometimes embeds review data in script tags
  const scriptPattern = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;

  let match: RegExpExecArray | null;
  while ((match = scriptPattern.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]!) as Record<string, unknown>;
      if (data['@type'] === 'Review' || Array.isArray(data.review)) {
        const reviews = Array.isArray(data.review) ? data.review : [data];
        jsonReviews.push(...reviews.map((r) => ({ value: r as FlipkartReviewJson['value'] })));
      }
    } catch {
      // Ignore JSON parse errors
    }
  }

  return jsonReviews;
}

/**
 * Parses a single review block from Flipkart HTML
 * @param reviewHtml - HTML of a single review
 * @param url - URL of the review page
 */
function parseReviewBlock(reviewHtml: string, url: string): ScrapedReview | null {
  // Extract star rating
  // Flipkart uses various patterns for rating display
  const ratingMatch = reviewHtml.match(/(\d)\s*<svg[^>]*>/i)
    ?? reviewHtml.match(/<div[^>]*class="[^"]*XQDdHH[^"]*"[^>]*>(\d)/i)
    ?? reviewHtml.match(/<div[^>]*class="[^"]*_3LWZlK[^"]*"[^>]*>(\d)/i);

  const rating = ratingMatch?.[1] ? parseInt(ratingMatch[1], 10) : 0;

  if (rating === 0 || rating > 5) {
    return null;
  }

  // Extract review title
  const title = extractByPattern(
    reviewHtml,
    /<p[^>]*class="[^"]*z9E0IG[^"]*"[^>]*>([\s\S]*?)<\/p>/i
  ) ?? extractByPattern(
    reviewHtml,
    /<p[^>]*class="[^"]*_2-N8zT[^"]*"[^>]*>([\s\S]*?)<\/p>/i
  ) ?? '';

  // Extract review body
  const body = extractByPattern(
    reviewHtml,
    /<div[^>]*class="[^"]*ZmyHeo[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  ) ?? extractByPattern(
    reviewHtml,
    /<div[^>]*class="[^"]*t-ZTKy[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  ) ?? extractByPattern(
    reviewHtml,
    /<div[^>]*class="[^"]*_6K-7Co[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  ) ?? '';

  if (!body.trim()) {
    return null;
  }

  // Extract reviewer name
  const reviewerName = extractByPattern(
    reviewHtml,
    /<p[^>]*class="[^"]*_2NsDsF[^"]*"[^>]*>([\s\S]*?)<\/p>/i
  ) ?? extractByPattern(
    reviewHtml,
    /<p[^>]*class="[^"]*_2sc7ZR[^"]*"[^>]*>([\s\S]*?)<\/p>/i
  ) ?? 'Anonymous';

  // Extract date
  const dateMatch = extractByPattern(
    reviewHtml,
    /<p[^>]*class="[^"]*_2mcZGG[^"]*"[^>]*>([\s\S]*?)<\/p>/i
  ) ?? extractByPattern(
    reviewHtml,
    /<p[^>]*class="[^"]*_2NsDsF[^"]*"[^>]*>[\s\S]*?<\/p>\s*<p[^>]*>([\s\S]*?)<\/p>/i
  ) ?? '';

  const date = parseReviewDate(dateMatch);

  // Check for certified buyer badge
  const verifiedPurchase = /certified\s*buyer/i.test(reviewHtml)
    || /<span[^>]*class="[^"]*_2mcZGG[^"]*"[^>]*>[^<]*Certified/i.test(reviewHtml);

  return {
    reviewerName: stripHtml(reviewerName),
    rating,
    title: stripHtml(title),
    body: stripHtml(body),
    date: date ?? new Date().toISOString(),
    verifiedPurchase,
    sentiment: classifyReviewSentiment(rating),
    platform: 'flipkart.com',
    url,
  };
}

/**
 * Extracts all review blocks from a Flipkart page
 * @param html - Full page HTML
 * @returns Array of review HTML blocks
 */
function extractReviewBlocks(html: string): string[] {
  const blocks: string[] = [];

  // Flipkart review container patterns (class names may change)
  const patterns = [
    // Current Flipkart review card pattern
    /<div[^>]*class="[^"]*col EPCmJX[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*col EPCmJX|<nav|$)/gi,
    // Alternative review block pattern
    /<div[^>]*class="[^"]*_27M-vq[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*_27M-vq|<div[^>]*class="[^"]*_2MImiq|$)/gi,
    // Older pattern
    /<div[^>]*class="[^"]*_1AtVbE[^"]*col-12-12[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*_1AtVbE[^"]*col-12-12|$)/gi,
  ];

  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(html)) !== null) {
      // Verify this block contains rating elements (is actually a review)
      if (/class="[^"]*XQDdHH|class="[^"]*_3LWZlK|<svg[^>]*star/i.test(match[0])) {
        blocks.push(match[0]);
      }
    }

    if (blocks.length > 0) {
      break; // Use first successful pattern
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
  // Check for disabled next button
  if (/<a[^>]*class="[^"]*_9QVEpD[^"]*"[^>]*disabled/i.test(html)) {
    return false;
  }

  // Check for "Next" link
  if (/<a[^>]*class="[^"]*_1LKTO3[^"]*"[^>]*>[\s]*<span>Next<\/span>/i.test(html)) {
    return true;
  }

  // Check pagination numbers
  const pageMatch = html.match(/page=(\d+)[^"]*"[^>]*class="[^"]*_2MImiq/gi);
  if (pageMatch) {
    const maxPage = Math.max(
      ...pageMatch.map((m) => {
        const num = m.match(/page=(\d+)/);
        return num?.[1] ? parseInt(num[1], 10) : 0;
      })
    );
    return currentPage < maxPage;
  }

  return false;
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
    platform: 'flipkart.com',
    rawText: `${review.title}\n\n${review.body}`,
    url: review.url,
    scrapedAt: new Date().toISOString(),
    language: 'en',
  };
}

/**
 * Scrapes Flipkart product reviews
 * @param config - Scraper configuration
 * @returns Scraped reviews and CISE sources
 */
export async function scrapeFlipkartReviews(
  config: FlipkartScraperConfig
): Promise<FlipkartScraperResult> {
  const { productId, category, maxPages = 10, filterStars } = config;

  clearDeduplicationCache();

  const reviews: ScrapedReview[] = [];
  const sources: CISESource[] = [];
  let pagesScraped = 0;

  for (let page = 1; page <= maxPages; page++) {
    const url = buildReviewUrl(productId, page, filterStars);

    let html: string;
    try {
      html = await fetchReviewPage(url);
    } catch (error) {
      if (error instanceof ScraperError && error.statusCode === 404) {
        break;
      }
      throw error;
    }

    // Try JSON extraction first (more reliable when available)
    const jsonReviews = tryParseJsonReviews(html);

    if (jsonReviews.length > 0) {
      for (const jr of jsonReviews) {
        if (jr.value && jr.value.text) {
          const rating = jr.value.rating ?? 3;
          const review: ScrapedReview = {
            reviewerName: jr.value.author ?? 'Anonymous',
            rating,
            title: jr.value.title ?? '',
            body: jr.value.text ?? '',
            date: jr.value.date ? (parseReviewDate(jr.value.date) ?? new Date().toISOString()) : new Date().toISOString(),
            verifiedPurchase: jr.value.certifiedBuyer ?? false,
            sentiment: classifyReviewSentiment(rating),
            platform: 'flipkart.com',
            url,
          };

          const contentKey = `${review.reviewerName}:${review.body}`;
          const duplicate = await isDuplicate(contentKey);

          if (!duplicate) {
            reviews.push(review);
            sources.push(reviewToCISESource(review, category));
          }
        }
      }
    } else {
      // Fallback to HTML parsing
      const reviewBlocks = extractReviewBlocks(html);

      if (reviewBlocks.length === 0 && page === 1) {
        // First page with no reviews - product may not exist
        break;
      }

      if (reviewBlocks.length === 0) {
        break; // No more reviews
      }

      for (const block of reviewBlocks) {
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
    }

    pagesScraped++;

    if (!hasNextPage(html, page)) {
      break;
    }
  }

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
 * Scrapes reviews for multiple products in a category
 * @param productIds - Array of Flipkart product IDs
 * @param category - Product category
 * @param maxPagesPerProduct - Max pages per product (default: 5)
 */
export async function scrapeFlipkartCategory(
  productIds: string[],
  category: string,
  maxPagesPerProduct: number = 5
): Promise<FlipkartScraperResult> {
  const allReviews: ScrapedReview[] = [];
  const allSources: CISESource[] = [];
  let totalPages = 0;

  clearDeduplicationCache();

  for (const productId of productIds) {
    try {
      const result = await scrapeFlipkartReviews({
        productId,
        category,
        maxPages: maxPagesPerProduct,
      });

      allReviews.push(...result.reviews);
      allSources.push(...result.sources);
      totalPages += result.pagesScraped;
    } catch (error) {
      console.error(`Failed to scrape product ${productId}:`, error);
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
