/**
 * Meta Ad Library API Scraper
 *
 * Full implementation using Meta Ad Library API with fallback to public page scraping.
 * Features:
 * - Search by advertiser name, keyword, country, category
 * - Extract creative text, media URLs, dates, platforms, spend estimates
 * - Rate limiting (200 requests/hour)
 * - Cursor-based pagination
 * - R2 caching with deduplication by ad_id
 */

/** Media type in an ad creative */
export type AdMediaType = 'image' | 'video' | 'carousel' | 'unknown';

/** Platform where ad runs */
export type AdPlatform = 'facebook' | 'instagram' | 'messenger' | 'audience_network';

/** Meta Ad Library ad record */
export interface MetaAdRecord {
  /** Unique ad identifier from Meta */
  adId: string;
  /** Page ID that owns the ad */
  pageId: string;
  /** Display name of the page */
  pageName: string;
  /** Primary ad text/copy */
  adText: string;
  /** Type of media in the ad */
  mediaType: AdMediaType;
  /** Date the ad started running (ISO format) */
  startDate: string;
  /** Date the ad stopped running (ISO format, null if active) */
  endDate: string | null;
  /** Whether the ad is currently active */
  isActive: boolean;
  /** Estimated spend range */
  estimatedSpend: EstimatedSpend;
  /** URL to the ad in Ad Library */
  adLibraryUrl?: string;
  /** Landing page URL */
  landingUrl?: string;
  /** Image URLs (for image/carousel ads) */
  imageUrls: string[];
  /** Video URL (for video ads) */
  videoUrl?: string;
  /** Thumbnail URL (for video ads) */
  thumbnailUrl?: string;
  /** Platforms where the ad is running */
  platforms: AdPlatform[];
  /** Page info */
  pageInfo: PageInfo;
  /** Ad categories (if available) */
  categories?: string[];
  /** Impressions data (if available) */
  impressions?: ImpressionRange;
  /** Demographics targeting (if available) */
  demographicDistribution?: DemographicDistribution[];
}

/** Estimated spend range */
export interface EstimatedSpend {
  /** Lower bound in local currency */
  lowerBound: number;
  /** Upper bound in local currency */
  upperBound: number;
  /** Currency code (e.g., 'INR') */
  currency: string;
}

/** Page information */
export interface PageInfo {
  /** Page ID */
  id: string;
  /** Page name */
  name: string;
  /** Page profile picture URL */
  profilePictureUrl?: string;
  /** Page category */
  category?: string;
  /** Page likes count */
  likes?: number;
}

/** Impression range */
export interface ImpressionRange {
  lowerBound: number;
  upperBound: number;
}

/** Demographic distribution */
export interface DemographicDistribution {
  age: string;
  gender: string;
  percentage: number;
}

/** Configuration for Meta Ad Library scraper */
export interface MetaAdLibScraperConfig {
  /** Search query or category */
  category: string;
  /** Advertiser name to search */
  advertiserName?: string;
  /** Keyword to search in ad text */
  keyword?: string;
  /** Country code (default: 'IN') */
  country?: string;
  /** Maximum ads to return */
  limit?: number;
  /** Filter by active ads only */
  activeOnly?: boolean;
  /** Filter by media type */
  mediaType?: AdMediaType;
  /** Page ID to filter by */
  pageId?: string;
  /** Pagination cursor */
  cursor?: string;
  /** Start date filter (ISO format) */
  startDateAfter?: string;
  /** End date filter (ISO format) */
  startDateBefore?: string;
}

/** Result from Meta Ad Library scraper */
export interface MetaAdLibScraperResult {
  ads: MetaAdRecord[];
  /** Whether more results are available */
  hasMore: boolean;
  /** Cursor for next page */
  nextCursor?: string;
  /** Total estimated results (if available) */
  totalEstimate?: number;
  /** Whether results came from cache */
  fromCache?: boolean;
}

/** Environment with optional Meta token and R2 bucket */
export interface MetaAdLibEnv {
  META_AD_LIBRARY_TOKEN?: string;
  META_ACCESS_TOKEN?: string;
  R2_BUCKET?: R2Bucket;
}

/** R2 Bucket interface (minimal for typing) */
interface R2Bucket {
  get(key: string): Promise<R2Object | null>;
  put(key: string, value: string | ArrayBuffer | ReadableStream): Promise<R2Object>;
  delete(key: string): Promise<void>;
}

interface R2Object {
  body: ReadableStream;
  text(): Promise<string>;
}

/** Rate limiter state */
interface RateLimiterState {
  requestCount: number;
  windowStart: number;
}

const RATE_LIMIT = 200; // requests per hour
const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour

const rateLimiterState: RateLimiterState = {
  requestCount: 0,
  windowStart: Date.now(),
};

/**
 * Check and update rate limiter
 * @returns true if request is allowed
 */
function checkRateLimit(): boolean {
  const now = Date.now();

  // Reset window if expired
  if (now - rateLimiterState.windowStart > RATE_WINDOW_MS) {
    rateLimiterState.requestCount = 0;
    rateLimiterState.windowStart = now;
  }

  if (rateLimiterState.requestCount >= RATE_LIMIT) {
    return false;
  }

  rateLimiterState.requestCount++;
  return true;
}

/**
 * Get cache key for R2
 */
function getCacheKey(config: MetaAdLibScraperConfig): string {
  const parts = [
    'meta-adlib',
    config.country || 'IN',
    config.category,
    config.advertiserName || '',
    config.keyword || '',
    config.pageId || '',
    config.cursor || '',
  ];
  return parts.join('/').replace(/[^a-zA-Z0-9/-]/g, '_');
}

/**
 * Get cached results from R2
 */
async function getCachedResults(
  config: MetaAdLibScraperConfig,
  r2: R2Bucket | undefined
): Promise<MetaAdLibScraperResult | null> {
  if (!r2) return null;

  try {
    const key = getCacheKey(config);
    const cached = await r2.get(key);
    if (!cached) return null;

    const data = JSON.parse(await cached.text()) as {
      result: MetaAdLibScraperResult;
      cachedAt: number;
    };

    // Cache valid for 6 hours
    if (Date.now() - data.cachedAt > 6 * 60 * 60 * 1000) {
      return null;
    }

    return { ...data.result, fromCache: true };
  } catch {
    return null;
  }
}

/**
 * Cache results to R2
 */
async function cacheResults(
  config: MetaAdLibScraperConfig,
  result: MetaAdLibScraperResult,
  r2: R2Bucket | undefined
): Promise<void> {
  if (!r2) return;

  try {
    const key = getCacheKey(config);
    await r2.put(
      key,
      JSON.stringify({
        result,
        cachedAt: Date.now(),
      })
    );
  } catch {
    // Ignore cache errors
  }
}

/**
 * Searches Meta Ad Library for ads using the official API.
 *
 * @param config - Scraper configuration
 * @param env - Environment with optional META_AD_LIBRARY_TOKEN and R2_BUCKET
 * @returns Ad records with pagination info
 *
 * @example
 * ```ts
 * const result = await searchAds({
 *   category: 'skincare',
 *   country: 'IN',
 *   limit: 50,
 * }, env);
 * console.log(result.ads);
 * ```
 */
export async function searchAds(
  config: MetaAdLibScraperConfig,
  env: MetaAdLibEnv = {}
): Promise<MetaAdLibScraperResult> {
  const {
    category,
    advertiserName,
    keyword,
    country = 'IN',
    limit = 50,
    activeOnly = true,
    mediaType,
    pageId,
    cursor,
    startDateAfter,
    startDateBefore,
  } = config;

  // Check cache first
  const cached = await getCachedResults(config, env.R2_BUCKET);
  if (cached) {
    return cached;
  }

  // Check rate limit
  if (!checkRateLimit()) {
    console.warn('[META-ADLIB] Rate limit exceeded, using fallback');
    return fallbackScrape(config);
  }

  // Build search query
  const searchTerms: string[] = [];
  if (keyword) searchTerms.push(keyword);
  if (category) searchTerms.push(category);
  const searchQuery = searchTerms.join(' ') || 'advertisement';

  // Try official API if token available
  if (env.META_AD_LIBRARY_TOKEN) {
    try {
      const result = await fetchFromOfficialAPI(
        {
          searchQuery,
          advertiserName,
          country,
          limit,
          activeOnly,
          mediaType,
          pageId,
          cursor,
          startDateAfter,
          startDateBefore,
        },
        env.META_AD_LIBRARY_TOKEN
      );

      // Cache results
      await cacheResults(config, result, env.R2_BUCKET);

      return result;
    } catch (error) {
      console.warn('[META-ADLIB] Official API failed, using fallback:', error);
    }
  }

  // Fallback to public scraping
  const result = await fallbackScrape(config);

  // Cache results
  await cacheResults(config, result, env.R2_BUCKET);

  return result;
}

/**
 * Fetch from Meta Ad Library official API
 */
async function fetchFromOfficialAPI(
  params: {
    searchQuery: string;
    advertiserName?: string;
    country: string;
    limit: number;
    activeOnly: boolean;
    mediaType?: AdMediaType;
    pageId?: string;
    cursor?: string;
    startDateAfter?: string;
    startDateBefore?: string;
  },
  accessToken: string
): Promise<MetaAdLibScraperResult> {
  const baseUrl = 'https://graph.facebook.com/v18.0/ads_archive';

  const queryParams = new URLSearchParams({
    access_token: accessToken,
    search_terms: params.searchQuery,
    ad_reached_countries: `["${params.country}"]`,
    limit: String(Math.min(params.limit, 100)), // API max is 100 per request
    fields: [
      'id',
      'ad_creative_bodies',
      'ad_creative_link_captions',
      'ad_creative_link_descriptions',
      'ad_creative_link_titles',
      'ad_delivery_start_time',
      'ad_delivery_stop_time',
      'ad_snapshot_url',
      'bylines',
      'currency',
      'delivery_by_region',
      'demographic_distribution',
      'estimated_audience_size',
      'impressions',
      'languages',
      'page_id',
      'page_name',
      'publisher_platforms',
      'spend',
    ].join(','),
  });

  if (params.activeOnly) {
    queryParams.append('ad_active_status', 'ACTIVE');
  }

  if (params.pageId) {
    queryParams.append('search_page_ids', params.pageId);
  }

  if (params.cursor) {
    queryParams.append('after', params.cursor);
  }

  if (params.startDateAfter) {
    queryParams.append('ad_delivery_date_min', params.startDateAfter);
  }

  if (params.startDateBefore) {
    queryParams.append('ad_delivery_date_max', params.startDateBefore);
  }

  const response = await fetch(`${baseUrl}?${queryParams.toString()}`);

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Meta Ad Library API error: ${error}`);
  }

  const data = (await response.json()) as {
    data: Array<{
      id: string;
      page_id: string;
      page_name: string;
      ad_creative_bodies?: string[];
      ad_creative_link_titles?: string[];
      ad_delivery_start_time: string;
      ad_delivery_stop_time?: string;
      publisher_platforms?: string[];
      spend?: { lower_bound: string; upper_bound: string };
      currency?: string;
      impressions?: { lower_bound: string; upper_bound: string };
      demographic_distribution?: Array<{
        age: string;
        gender: string;
        percentage: string;
      }>;
    }>;
    paging?: {
      cursors?: {
        after?: string;
      };
    };
  };

  const ads: MetaAdRecord[] = data.data.map((ad) => {
    const adText =
      ad.ad_creative_bodies?.[0] || ad.ad_creative_link_titles?.[0] || '';
    const isActive = !ad.ad_delivery_stop_time;

    // Parse spend
    const spend: EstimatedSpend = {
      lowerBound: ad.spend ? parseInt(ad.spend.lower_bound, 10) : 0,
      upperBound: ad.spend ? parseInt(ad.spend.upper_bound, 10) : 0,
      currency: ad.currency || 'INR',
    };

    // Parse platforms
    const platforms: AdPlatform[] = (ad.publisher_platforms || [])
      .map((p) => p.toLowerCase())
      .filter((p): p is AdPlatform =>
        ['facebook', 'instagram', 'messenger', 'audience_network'].includes(p)
      );

    // Parse impressions
    const impressions: ImpressionRange | undefined = ad.impressions
      ? {
          lowerBound: parseInt(ad.impressions.lower_bound, 10),
          upperBound: parseInt(ad.impressions.upper_bound, 10),
        }
      : undefined;

    // Parse demographics
    const demographics: DemographicDistribution[] | undefined =
      ad.demographic_distribution?.map((d) => ({
        age: d.age,
        gender: d.gender,
        percentage: parseFloat(d.percentage),
      }));

    return {
      adId: ad.id,
      pageId: ad.page_id,
      pageName: ad.page_name,
      adText,
      mediaType: 'unknown' as AdMediaType, // API doesn't directly provide this
      startDate: ad.ad_delivery_start_time,
      endDate: ad.ad_delivery_stop_time || null,
      isActive,
      estimatedSpend: spend,
      adLibraryUrl: `https://www.facebook.com/ads/library/?id=${ad.id}`,
      landingUrl: undefined,
      imageUrls: [],
      platforms,
      pageInfo: {
        id: ad.page_id,
        name: ad.page_name,
      },
      impressions,
      demographicDistribution: demographics,
    };
  });

  // Filter by media type if specified
  let filteredAds = ads;
  if (params.mediaType) {
    filteredAds = ads.filter((ad) => ad.mediaType === params.mediaType);
  }

  return {
    ads: filteredAds.slice(0, params.limit),
    hasMore: !!data.paging?.cursors?.after,
    nextCursor: data.paging?.cursors?.after,
    totalEstimate: ads.length,
  };
}

/**
 * Fallback scraping from public Ad Library page.
 * Used when API token is unavailable or API fails.
 */
async function fallbackScrape(
  config: MetaAdLibScraperConfig
): Promise<MetaAdLibScraperResult> {
  const { category, country = 'IN', limit = 50, activeOnly = true } = config;

  // Build public Ad Library URL
  const searchQuery = encodeURIComponent(config.keyword || config.advertiserName || category);
  const url = `https://www.facebook.com/ads/library/?active_status=${activeOnly ? 'active' : 'all'}&ad_type=all&country=${country}&q=${searchQuery}&media_type=all`;

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const ads = parseAdLibraryHtml(html, country, limit);

    return {
      ads,
      hasMore: ads.length >= limit,
      totalEstimate: ads.length,
    };
  } catch (error) {
    console.warn('[META-ADLIB] Fallback scrape failed:', error);

    // Return empty result on complete failure
    return {
      ads: [],
      hasMore: false,
      totalEstimate: 0,
    };
  }
}

/**
 * Parse Ad Library HTML for ad data.
 * This is a best-effort parser for public Ad Library pages.
 */
function parseAdLibraryHtml(
  html: string,
  country: string,
  limit: number
): MetaAdRecord[] {
  const ads: MetaAdRecord[] = [];

  // Look for JSON data embedded in the page
  const jsonDataMatch = html.match(
    /"forward_ad_results":\s*(\[[\s\S]*?\])\s*,\s*"forward/
  );

  if (jsonDataMatch && jsonDataMatch[1]) {
    try {
      const rawAds = JSON.parse(jsonDataMatch[1]) as Array<{
        adArchiveID?: string;
        pageID?: string;
        pageName?: string;
        snapshot?: {
          body?: { text?: string };
          cards?: Array<{ body?: string }>;
          images?: Array<{ uri?: string }>;
          videos?: Array<{ video_hd_url?: string; video_preview_image_url?: string }>;
        };
        startDate?: number;
        endDate?: number;
        isActive?: boolean;
        currency?: string;
        lowerBoundSpend?: number;
        upperBoundSpend?: number;
        publisherPlatform?: string[];
      }>;

      for (const rawAd of rawAds.slice(0, limit)) {
        if (!rawAd.adArchiveID) continue;

        const snapshot = rawAd.snapshot || {};
        const adText = snapshot.body?.text || snapshot.cards?.[0]?.body || '';

        // Determine media type
        let mediaType: AdMediaType = 'unknown';
        const imageUrls: string[] = [];
        let videoUrl: string | undefined;
        let thumbnailUrl: string | undefined;

        if (snapshot.videos && snapshot.videos.length > 0) {
          mediaType = 'video';
          videoUrl = snapshot.videos[0]?.video_hd_url;
          thumbnailUrl = snapshot.videos[0]?.video_preview_image_url;
        } else if (snapshot.images && snapshot.images.length > 0) {
          if (snapshot.images.length > 1 || (snapshot.cards && snapshot.cards.length > 1)) {
            mediaType = 'carousel';
          } else {
            mediaType = 'image';
          }
          for (const img of snapshot.images) {
            if (img.uri) imageUrls.push(img.uri);
          }
        }

        // Parse platforms
        const platforms: AdPlatform[] = (rawAd.publisherPlatform || [])
          .map((p) => p.toLowerCase())
          .filter((p): p is AdPlatform =>
            ['facebook', 'instagram', 'messenger', 'audience_network'].includes(p)
          );

        ads.push({
          adId: rawAd.adArchiveID,
          pageId: rawAd.pageID || '',
          pageName: rawAd.pageName || '',
          adText,
          mediaType,
          startDate: rawAd.startDate
            ? new Date(rawAd.startDate * 1000).toISOString()
            : new Date().toISOString(),
          endDate: rawAd.endDate ? new Date(rawAd.endDate * 1000).toISOString() : null,
          isActive: rawAd.isActive !== false,
          estimatedSpend: {
            lowerBound: rawAd.lowerBoundSpend || 0,
            upperBound: rawAd.upperBoundSpend || 0,
            currency: rawAd.currency || 'INR',
          },
          adLibraryUrl: `https://www.facebook.com/ads/library/?id=${rawAd.adArchiveID}&country=${country}`,
          imageUrls,
          videoUrl,
          thumbnailUrl,
          platforms: platforms.length > 0 ? platforms : ['facebook'],
          pageInfo: {
            id: rawAd.pageID || '',
            name: rawAd.pageName || '',
          },
        });
      }
    } catch {
      // JSON parsing failed, try regex fallback
    }
  }

  // Regex fallback for basic extraction
  if (ads.length === 0) {
    const adIdMatches = html.matchAll(/ad_archive_id['"]\s*:\s*['"](\d+)['"]/g);
    const pageNameMatches = html.matchAll(/page_name['"]\s*:\s*['"]([^'"]+)['"]/g);
    const bodyMatches = html.matchAll(/body['"]\s*:\s*\{[^}]*text['"]\s*:\s*['"]([^'"]+)['"]/g);

    const adIds = [...adIdMatches].map((m) => m[1]);
    const pageNames = [...pageNameMatches].map((m) => m[1]);
    const bodies = [...bodyMatches].map((m) => m[1]);

    for (let i = 0; i < Math.min(adIds.length, limit); i++) {
      const adId = adIds[i];
      if (!adId) continue;

      ads.push({
        adId,
        pageId: `page_${i}`,
        pageName: pageNames[i] || 'Unknown Page',
        adText: bodies[i] || '',
        mediaType: 'unknown',
        startDate: new Date().toISOString(),
        endDate: null,
        isActive: true,
        estimatedSpend: { lowerBound: 0, upperBound: 0, currency: 'INR' },
        adLibraryUrl: `https://www.facebook.com/ads/library/?id=${adId}&country=${country}`,
        imageUrls: [],
        platforms: ['facebook'],
        pageInfo: {
          id: `page_${i}`,
          name: pageNames[i] || 'Unknown Page',
        },
      });
    }
  }

  return ads;
}

/**
 * Gets ad details by ID
 *
 * @param adId - Ad identifier
 * @param country - Country code
 * @param env - Environment
 * @returns Ad record or null if not found
 */
export async function getAdById(
  adId: string,
  country = 'IN',
  env: MetaAdLibEnv = {}
): Promise<MetaAdRecord | null> {
  // Check cache first
  const cacheKey = `meta-adlib/ad/${adId}`;
  if (env.R2_BUCKET) {
    try {
      const cached = await env.R2_BUCKET.get(cacheKey);
      if (cached) {
        const data = JSON.parse(await cached.text()) as {
          ad: MetaAdRecord;
          cachedAt: number;
        };
        if (Date.now() - data.cachedAt < 24 * 60 * 60 * 1000) {
          return data.ad;
        }
      }
    } catch {
      // Ignore cache errors
    }
  }

  // Try to fetch the specific ad
  if (env.META_AD_LIBRARY_TOKEN && checkRateLimit()) {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v18.0/${adId}?` +
          new URLSearchParams({
            access_token: env.META_AD_LIBRARY_TOKEN,
            fields: 'id,page_id,page_name,ad_creative_bodies,ad_delivery_start_time,ad_delivery_stop_time,publisher_platforms,spend,currency',
          })
      );

      if (response.ok) {
        const data = (await response.json()) as {
          id: string;
          page_id?: string;
          page_name?: string;
          ad_creative_bodies?: string[];
          ad_delivery_start_time?: string;
          ad_delivery_stop_time?: string;
          publisher_platforms?: string[];
          spend?: { lower_bound: string; upper_bound: string };
          currency?: string;
        };

        const ad: MetaAdRecord = {
          adId: data.id,
          pageId: data.page_id || '',
          pageName: data.page_name || '',
          adText: data.ad_creative_bodies?.[0] || '',
          mediaType: 'unknown',
          startDate: data.ad_delivery_start_time || new Date().toISOString(),
          endDate: data.ad_delivery_stop_time || null,
          isActive: !data.ad_delivery_stop_time,
          estimatedSpend: {
            lowerBound: data.spend ? parseInt(data.spend.lower_bound, 10) : 0,
            upperBound: data.spend ? parseInt(data.spend.upper_bound, 10) : 0,
            currency: data.currency || 'INR',
          },
          adLibraryUrl: `https://www.facebook.com/ads/library/?id=${adId}&country=${country}`,
          imageUrls: [],
          platforms: (data.publisher_platforms || ['facebook'])
            .map((p) => p.toLowerCase())
            .filter((p): p is AdPlatform =>
              ['facebook', 'instagram', 'messenger', 'audience_network'].includes(p)
            ),
          pageInfo: {
            id: data.page_id || '',
            name: data.page_name || '',
          },
        };

        // Cache the result
        if (env.R2_BUCKET) {
          try {
            await env.R2_BUCKET.put(
              cacheKey,
              JSON.stringify({ ad, cachedAt: Date.now() })
            );
          } catch {
            // Ignore cache errors
          }
        }

        return ad;
      }
    } catch {
      // Fall through to null
    }
  }

  return null;
}

/**
 * Gets ads by page ID
 *
 * @param pageId - Page identifier
 * @param config - Additional configuration
 * @param env - Environment
 * @returns Ads from the specified page
 */
export async function getAdsByPage(
  pageId: string,
  config: Partial<MetaAdLibScraperConfig> = {},
  env: MetaAdLibEnv = {}
): Promise<MetaAdLibScraperResult> {
  return searchAds(
    {
      ...config,
      category: config.category || 'default',
      pageId,
    },
    env
  );
}

/**
 * Checks if real Meta Ad Library API is available
 *
 * @param env - Environment with META_AD_LIBRARY_TOKEN
 * @returns true if API token is configured
 */
export function isRealScrapingAvailable(env: MetaAdLibEnv = {}): boolean {
  return !!env.META_AD_LIBRARY_TOKEN;
}

/**
 * Gets supported countries for Ad Library
 *
 * @returns List of country codes
 */
export function getSupportedCountries(): string[] {
  return [
    'IN', // India
    'US', // United States
    'GB', // United Kingdom
    'CA', // Canada
    'AU', // Australia
    'DE', // Germany
    'FR', // France
    'BR', // Brazil
    'MX', // Mexico
    'ID', // Indonesia
    'PH', // Philippines
    'MY', // Malaysia
    'SG', // Singapore
    'AE', // UAE
    'JP', // Japan
    'KR', // South Korea
    'TH', // Thailand
    'VN', // Vietnam
    'NL', // Netherlands
    'ES', // Spain
    'IT', // Italy
    'PL', // Poland
    'TR', // Turkey
    'SA', // Saudi Arabia
    'ZA', // South Africa
    'NG', // Nigeria
    'EG', // Egypt
    'PK', // Pakistan
    'BD', // Bangladesh
    'AR', // Argentina
    'CO', // Colombia
    'CL', // Chile
    'PE', // Peru
  ];
}

/**
 * Get rate limiter status
 */
export function getRateLimiterStatus(): {
  requestsUsed: number;
  requestsRemaining: number;
  windowResetAt: Date;
} {
  const now = Date.now();
  const windowResetAt = new Date(rateLimiterState.windowStart + RATE_WINDOW_MS);

  // Check if window has expired
  if (now - rateLimiterState.windowStart > RATE_WINDOW_MS) {
    return {
      requestsUsed: 0,
      requestsRemaining: RATE_LIMIT,
      windowResetAt: new Date(now + RATE_WINDOW_MS),
    };
  }

  return {
    requestsUsed: rateLimiterState.requestCount,
    requestsRemaining: RATE_LIMIT - rateLimiterState.requestCount,
    windowResetAt,
  };
}

/**
 * Deduplicate ads by ad_id when merging from multiple sources
 */
export function deduplicateAds(ads: MetaAdRecord[]): MetaAdRecord[] {
  const seen = new Set<string>();
  return ads.filter((ad) => {
    if (seen.has(ad.adId)) {
      return false;
    }
    seen.add(ad.adId);
    return true;
  });
}
