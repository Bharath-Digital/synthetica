/**
 * Meta Ad Library Scraper (Stub)
 *
 * This module provides a stub interface for Meta Ad Library scraping.
 * In production, this will use CamoFox for browser automation.
 *
 * NOTE: This is a Sprint 0 stub - real implementation in Sprint 2
 */

/** Media type in an ad creative */
export type AdMediaType = 'image' | 'video' | 'carousel' | 'unknown';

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
  /** Date the ad started running */
  startDate: string;
  /** Whether the ad is currently active */
  isActive: boolean;
  /** Estimated spend range (mock data for stub) */
  estimatedSpend: EstimatedSpend;
  /** URL to the ad in Ad Library (if available) */
  adLibraryUrl?: string;
  /** Landing page URL */
  landingUrl?: string;
  /** Platforms where the ad is running */
  platforms: ('facebook' | 'instagram' | 'messenger' | 'audience_network')[];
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

/** Configuration for Meta Ad Library scraper */
export interface MetaAdLibScraperConfig {
  /** Search query or category */
  category: string;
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
}

/** Result from Meta Ad Library scraper */
export interface MetaAdLibScraperResult {
  ads: MetaAdRecord[];
  /** Whether more results are available */
  hasMore: boolean;
  /** Total estimated results (if available) */
  totalEstimate?: number;
}

/** Mock data for different categories */
const MOCK_ADS: Record<string, MetaAdRecord[]> = {
  skincare: [
    {
      adId: 'mock_ad_001',
      pageId: 'page_skincare_001',
      pageName: 'GlowUp Skincare India',
      adText: 'Say goodbye to acne with our dermatologist-approved formula. 50% off for first-time buyers! Your skin deserves the best care.',
      mediaType: 'image',
      startDate: '2024-01-15',
      isActive: true,
      estimatedSpend: { lowerBound: 50000, upperBound: 100000, currency: 'INR' },
      platforms: ['facebook', 'instagram'],
      landingUrl: 'https://example.com/skincare',
    },
    {
      adId: 'mock_ad_002',
      pageId: 'page_skincare_002',
      pageName: 'Ayurvedic Glow',
      adText: 'Natural ingredients for natural beauty. Our kumkumadi oil is made with 100% authentic saffron. Free shipping on orders above Rs 999.',
      mediaType: 'video',
      startDate: '2024-02-01',
      isActive: true,
      estimatedSpend: { lowerBound: 25000, upperBound: 50000, currency: 'INR' },
      platforms: ['instagram'],
      landingUrl: 'https://example.com/ayurvedic',
    },
    {
      adId: 'mock_ad_003',
      pageId: 'page_skincare_003',
      pageName: 'DermaCare Pro',
      adText: 'Sunscreen that actually works for Indian skin. SPF 50+ with no white cast. Dermatologist recommended.',
      mediaType: 'carousel',
      startDate: '2024-01-20',
      isActive: true,
      estimatedSpend: { lowerBound: 75000, upperBound: 150000, currency: 'INR' },
      platforms: ['facebook', 'instagram', 'messenger'],
      landingUrl: 'https://example.com/dermacare',
    },
  ],
  supplements: [
    {
      adId: 'mock_ad_011',
      pageId: 'page_supp_001',
      pageName: 'FitIndia Nutrition',
      adText: 'Premium whey protein at unbeatable prices. 24g protein per scoop. No added sugar. Lab tested for purity.',
      mediaType: 'image',
      startDate: '2024-01-10',
      isActive: true,
      estimatedSpend: { lowerBound: 100000, upperBound: 200000, currency: 'INR' },
      platforms: ['facebook', 'instagram'],
      landingUrl: 'https://example.com/fitindia',
    },
    {
      adId: 'mock_ad_012',
      pageId: 'page_supp_002',
      pageName: 'Muscle Blaze Official',
      adText: 'Build muscle faster with our advanced creatine formula. Used by 1M+ athletes. 30-day money back guarantee.',
      mediaType: 'video',
      startDate: '2024-02-05',
      isActive: true,
      estimatedSpend: { lowerBound: 200000, upperBound: 500000, currency: 'INR' },
      platforms: ['facebook', 'instagram', 'audience_network'],
      landingUrl: 'https://example.com/muscleblaze',
    },
  ],
  fitness: [
    {
      adId: 'mock_ad_021',
      pageId: 'page_fit_001',
      pageName: 'CultFit India',
      adText: 'Transform your body in 12 weeks. Join 50,000+ members achieving their fitness goals. First month FREE!',
      mediaType: 'video',
      startDate: '2024-01-01',
      isActive: true,
      estimatedSpend: { lowerBound: 500000, upperBound: 1000000, currency: 'INR' },
      platforms: ['facebook', 'instagram', 'messenger', 'audience_network'],
      landingUrl: 'https://example.com/cultfit',
    },
  ],
};

/** Default mock ads for unknown categories */
const DEFAULT_MOCK_ADS: MetaAdRecord[] = [
  {
    adId: 'mock_ad_default_001',
    pageId: 'page_default_001',
    pageName: 'Sample Brand India',
    adText: 'This is a mock ad for testing purposes. Real data will be available in Sprint 2 with CamoFox integration.',
    mediaType: 'image',
    startDate: '2024-01-01',
    isActive: true,
    estimatedSpend: { lowerBound: 10000, upperBound: 50000, currency: 'INR' },
    platforms: ['facebook', 'instagram'],
  },
];

/**
 * Searches Meta Ad Library for ads (STUB - returns mock data)
 *
 * This is a placeholder implementation that returns mock data.
 * In Sprint 2, this will be replaced with CamoFox browser automation
 * to scrape the actual Meta Ad Library.
 *
 * @param config - Scraper configuration
 * @returns Mock ad records
 *
 * @example
 * ```ts
 * const result = await searchAds({
 *   category: 'skincare',
 *   country: 'IN',
 *   limit: 50,
 * });
 * console.log(result.ads);
 * ```
 */
export async function searchAds(config: MetaAdLibScraperConfig): Promise<MetaAdLibScraperResult> {
  const {
    category,
    country = 'IN',
    limit = 50,
    activeOnly = true,
    mediaType,
    pageId,
  } = config;

  // Log that we're using mock data
  console.info(`[META-ADLIB STUB] Returning mock data for category="${category}" country="${country}"`);
  console.info('[META-ADLIB STUB] Real CamoFox integration coming in Sprint 2');

  // Get mock ads for category or use default
  let ads = MOCK_ADS[category.toLowerCase()] || DEFAULT_MOCK_ADS;

  // Apply filters
  if (activeOnly) {
    ads = ads.filter((ad) => ad.isActive);
  }

  if (mediaType) {
    ads = ads.filter((ad) => ad.mediaType === mediaType);
  }

  if (pageId) {
    ads = ads.filter((ad) => ad.pageId === pageId);
  }

  // Apply limit
  ads = ads.slice(0, limit);

  // Add ad library URLs (mock)
  ads = ads.map((ad) => ({
    ...ad,
    adLibraryUrl: `https://www.facebook.com/ads/library/?id=${ad.adId}&country=${country}`,
  }));

  // Simulate async operation
  await Promise.resolve();

  return {
    ads,
    hasMore: ads.length === limit,
    totalEstimate: ads.length * 2, // Mock estimate
  };
}

/**
 * Gets ad details by ID (STUB)
 *
 * @param adId - Ad identifier
 * @param country - Country code
 * @returns Ad record or null if not found
 */
export async function getAdById(
  adId: string,
  country = 'IN'
): Promise<MetaAdRecord | null> {
  console.info(`[META-ADLIB STUB] getAdById called for adId="${adId}" country="${country}"`);

  // Search all mock ads
  for (const ads of Object.values(MOCK_ADS)) {
    const found = ads.find((ad) => ad.adId === adId);
    if (found) {
      return {
        ...found,
        adLibraryUrl: `https://www.facebook.com/ads/library/?id=${adId}&country=${country}`,
      };
    }
  }

  // Check default
  const defaultFound = DEFAULT_MOCK_ADS.find((ad) => ad.adId === adId);
  if (defaultFound) {
    return {
      ...defaultFound,
      adLibraryUrl: `https://www.facebook.com/ads/library/?id=${adId}&country=${country}`,
    };
  }

  return null;
}

/**
 * Gets ads by page ID (STUB)
 *
 * @param pageId - Page identifier
 * @param config - Additional configuration
 * @returns Ads from the specified page
 */
export async function getAdsByPage(
  pageId: string,
  config: Partial<MetaAdLibScraperConfig> = {}
): Promise<MetaAdLibScraperResult> {
  return searchAds({
    ...config,
    category: config.category || 'default',
    pageId,
  });
}

/**
 * Checks if real Meta Ad Library scraping is available
 *
 * @returns Always false in stub mode
 */
export function isRealScrapingAvailable(): boolean {
  // Will return true in Sprint 2 when CamoFox is integrated
  return false;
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
  ];
}
