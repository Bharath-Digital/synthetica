import type { PlanTier, SessionType, SourceType, ExtractionType } from './types.js';

// ============================================
// Plan Tiers & Credits
// ============================================

export const PLAN_TIERS: Record<PlanTier, {
  name: string;
  priceInr: number;
  sessionCredits: number;
  features: string[];
}> = {
  intelligence: {
    name: 'Intelligence',
    priceInr: 0,
    sessionCredits: 10,
    features: [
      'CISE category packs',
      'Basic strategy sessions',
      'Up to 2 brands',
    ],
  },
  operator: {
    name: 'Operator',
    priceInr: 15000,
    sessionCredits: 50,
    features: [
      'Everything in Intelligence',
      'Full strategy matrix',
      'Jury consensus scoring',
      'Up to 10 brands',
      'Shadow mode (read-only)',
    ],
  },
  orchestrator: {
    name: 'Orchestrator',
    priceInr: 50000,
    sessionCredits: 200,
    features: [
      'Everything in Operator',
      'Unlimited brands',
      'Shadow mode (full access)',
      'Brief card generation',
      'Performance calibration',
      'API access',
    ],
  },
};

export const SESSION_CREDIT_COSTS: Record<SessionType, number> = {
  full_strategy: 5,
  angle_test: 2,
  format_test: 2,
  jury_only: 1,
};

// ============================================
// Supported Categories
// ============================================

export const SUPPORTED_CATEGORIES = [
  'automotive',
  'beauty',
  'consumer_electronics',
  'education',
  'fashion',
  'finance',
  'fitness',
  'food_beverage',
  'gaming',
  'health',
  'home_decor',
  'insurance',
  'jewelry',
  'kitchen_appliances',
  'luggage',
  'mobile_apps',
  'personal_care',
  'real_estate',
  'retail',
  'saas',
  'sports',
  'telecom',
  'travel',
] as const;

export type SupportedCategory = typeof SUPPORTED_CATEGORIES[number];

// ============================================
// Supported Ad Formats
// ============================================

export const SUPPORTED_FORMATS = [
  'static_image',
  'carousel',
  'video_15s',
  'video_30s',
  'video_60s',
  'story',
  'reel',
  'collection',
  'lead_form',
  'instant_experience',
] as const;

export type SupportedFormat = typeof SUPPORTED_FORMATS[number];

export const FORMAT_LABELS: Record<typeof SUPPORTED_FORMATS[number], string> = {
  static_image: 'Static Image',
  carousel: 'Carousel',
  video_15s: 'Video (15s)',
  video_30s: 'Video (30s)',
  video_60s: 'Video (60s)',
  story: 'Story',
  reel: 'Reel',
  collection: 'Collection',
  lead_form: 'Lead Form',
  instant_experience: 'Instant Experience',
};

// ============================================
// Indian Geos
// ============================================

/**
 * Indian States (28 states)
 * Note: 'delhi' is the canonical form for NCT of Delhi (National Capital Territory)
 */
export const INDIAN_STATES = [
  'andhra_pradesh',
  'arunachal_pradesh',
  'assam',
  'bihar',
  'chhattisgarh',
  'goa',
  'gujarat',
  'haryana',
  'himachal_pradesh',
  'jharkhand',
  'karnataka',
  'kerala',
  'madhya_pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'odisha',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil_nadu',
  'telangana',
  'tripura',
  'uttar_pradesh',
  'uttarakhand',
  'west_bengal',
] as const;

export const METRO_CITIES = [
  'mumbai',
  'delhi',
  'bangalore',
  'hyderabad',
  'chennai',
  'kolkata',
  'pune',
  'ahmedabad',
] as const;

export const TIER2_CITIES = [
  'jaipur',
  'lucknow',
  'kanpur',
  'nagpur',
  'indore',
  'bhopal',
  'patna',
  'vadodara',
  'coimbatore',
  'kochi',
  'visakhapatnam',
  'chandigarh',
] as const;

/**
 * Union Territories (8 UTs)
 * Canonical forms: 'delhi' and 'chandigarh' (without _ut suffix)
 */
export const UNION_TERRITORIES = [
  'andaman_nicobar',
  'chandigarh',
  'dadra_nagar_haveli_daman_diu',
  'jammu_kashmir',
  'ladakh',
  'lakshadweep',
  'delhi',
  'puducherry',
] as const;

/**
 * Aliases for Delhi - use for input normalization/lookup
 * Canonical form is 'delhi'
 */
export const DELHI_ALIASES = ['delhi', 'delhi_ut', 'nct_delhi', 'new_delhi'] as const;

/**
 * Aliases for Chandigarh - use for input normalization/lookup
 * Canonical form is 'chandigarh'
 */
export const CHANDIGARH_ALIASES = ['chandigarh', 'chandigarh_ut'] as const;

/**
 * Combined Indian Geos: 28 states + 8 UTs = 36
 * Canonical forms used: 'delhi' and 'chandigarh' (simple, no _ut suffix)
 */
export const INDIAN_GEOS = [
  // 28 States
  'andhra_pradesh',
  'arunachal_pradesh',
  'assam',
  'bihar',
  'chhattisgarh',
  'goa',
  'gujarat',
  'haryana',
  'himachal_pradesh',
  'jharkhand',
  'karnataka',
  'kerala',
  'madhya_pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'odisha',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil_nadu',
  'telangana',
  'tripura',
  'uttar_pradesh',
  'uttarakhand',
  'west_bengal',
  // 8 Union Territories (canonical forms)
  'andaman_nicobar',
  'chandigarh',
  'dadra_nagar_haveli_daman_diu',
  'delhi',
  'jammu_kashmir',
  'ladakh',
  'lakshadweep',
  'puducherry',
] as const;

export type IndianGeo = typeof INDIAN_GEOS[number];

// ============================================
// CISE Source Types
// ============================================

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  review: 'Product Review',
  forum: 'Forum Discussion',
  social: 'Social Media',
  news: 'News Article',
  survey: 'Survey Response',
  report: 'Industry Report',
};

export const EXTRACTION_TYPE_LABELS: Record<ExtractionType, string> = {
  pain_point: 'Pain Point',
  desire: 'Desire',
  objection: 'Objection',
  trigger: 'Purchase Trigger',
  language_pattern: 'Language Pattern',
  competitor_mention: 'Competitor Mention',
};

// ============================================
// NCCS Classes (India)
// ============================================

/**
 * NCCS_CLASSES: Full 10-tier New Consumer Classification System
 * Used for granular demographic segmentation and persona generation.
 * Based on education level of chief earner + household durables ownership.
 *
 * - A1-A3: Upper socioeconomic strata (graduate+, high durables)
 * - B1-B2: Middle socioeconomic strata (some college/SSC, moderate durables)
 * - C1-C2: Lower-middle strata (primary/some high school, basic durables)
 * - D: Lower strata (illiterate/below primary, minimal durables)
 * - E1-E2: Rural variants (E1=rural upper, E2=rural mass)
 */
export const NCCS_CLASSES = ['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2', 'D', 'E1', 'E2'] as const;
export type NCCSClass = typeof NCCS_CLASSES[number];

export const NCCS_DESCRIPTIONS: Record<NCCSClass, string> = {
  A1: 'Urban Elite (Top 1%)',
  A2: 'Upper Middle (Top 5%)',
  A3: 'Middle Upper (Top 10%)',
  B1: 'Middle (15-20%)',
  B2: 'Lower Middle (20-30%)',
  C1: 'Aspirational Urban',
  C2: 'Mass Urban',
  D: 'Urban Lower',
  E1: 'Rural Upper',
  E2: 'Rural Mass',
};

/**
 * NCCS_CATEGORIES: Simplified 9-tier system for ad targeting
 * Used when platforms/APIs don't support the full 10-tier granularity.
 * E1 and E2 are merged into single 'E' category for targeting simplicity.
 *
 * Use NCCS_CLASSES (10 tiers) for: persona generation, demographic analysis
 * Use NCCS_CATEGORIES (9 tiers) for: ad platform targeting, simplified segmentation
 */
export const NCCS_CATEGORIES = ['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2', 'D', 'E'] as const;
export type NCCSCategory = typeof NCCS_CATEGORIES[number];

// ============================================
// API Configuration
// ============================================

export const API_VERSION = 'v1';
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const RATE_LIMITS = {
  default: { requests: 100, windowMs: 60000 },
  auth: { requests: 10, windowMs: 60000 },
  cise: { requests: 5, windowMs: 60000 },
  strategy: { requests: 10, windowMs: 60000 },
} as const;

// ============================================
// Jury Configuration
// ============================================

export const JURY_SIZES = [25, 50, 100, 200, 500] as const;
export const DEFAULT_JURY_SIZE = 100;
export const MIN_CONSENSUS_THRESHOLD = 0.6;

// ============================================
// Session Defaults
// ============================================

export const DEFAULT_ANGLES_COUNT = 5;
export const DEFAULT_FORMATS: typeof SUPPORTED_FORMATS[number][] = ['static_image', 'carousel', 'video_15s'];
export const DEFAULT_PERSONAS_COUNT = 10;

// ============================================
// LLM Token Costs (USD per 1M tokens)
// Updated: 2026-03-06. Review quarterly.
// ============================================

export const LLM_TOKEN_COSTS: Record<string, { input: number; output: number }> = {
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'claude-sonnet-4-20250514': { input: 3, output: 15 },
  'claude-haiku-3-5-20241022': { input: 0.8, output: 4 },
  'gemini-1.5-pro': { input: 1.25, output: 5 },
  'gemini-1.5-flash': { input: 0.075, output: 0.3 },
};

/** Viral score formula weights */
export const VIRAL_SCORE_WEIGHTS = {
  likes: 1,
  shares: 3,
  comments: 2,
} as const;

/** Default viral score threshold for "viral" classification */
export const VIRAL_THRESHOLD_DEFAULT = 0.05;

/** Maximum posts to store per monitored page */
export const MAX_POSTS_PER_PAGE = 200;

/** Maximum on-demand scans per org per day */
export const MAX_ON_DEMAND_SCANS_PER_DAY = 5;
