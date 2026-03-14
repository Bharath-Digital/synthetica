// ============================================
// Domain-Specific Union Types
// ============================================

/**
 * Supported Indian languages for content and targeting
 */
export type Language = 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu';

/**
 * NCCS class for ad targeting (simplified 9-tier)
 * @see NCCS_CATEGORIES in constants.ts for targeting
 * @see NCCS_CLASSES in constants.ts for full 10-tier granularity
 */
export type NccsClass = 'A1' | 'A2' | 'A3' | 'B1' | 'B2' | 'C1' | 'C2' | 'D' | 'E';

/**
 * City tier classification for targeting
 */
export type TierCity = 'tier1' | 'tier2' | 'tier3';

/**
 * Supported data collection platforms
 */
export type Platform = 'amazon_in' | 'flipkart' | 'reddit' | 'youtube' | 'quora' | 'twitter' | 'sharechat' | 'meta_adlib';

/**
 * Data source types for CISE pipeline
 */
export type CiseSourceType = 'review' | 'reddit' | 'youtube' | 'quora' | 'meta_adlib' | 'ad_reception' | 'twitter' | 'sharechat';

/**
 * Prediction stage in strategy matrix
 */
export type PredictionStage = 'concept' | 'execution' | 'composite';

// ============================================
// Extraction Data Types (for CISE pipeline)
// ============================================

/**
 * Format preference extracted from ad reception analysis
 */
export interface FormatPreference {
  format: string;
  score: number;
  reason: string;
}

/**
 * Fatigue trigger extracted from ad reception analysis
 */
export interface FatigueTrigger {
  trigger: string;
  severity: 'low' | 'medium' | 'high';
  context: string;
}

/**
 * Structured product intelligence extraction data
 */
export interface ProductIntelligenceData {
  painPoints: string[];
  desires: string[];
  triggers: string[];
  objections: string[];
  priceAnchors: string[];
}

/**
 * Structured ad reception extraction data
 */
export interface AdReceptionData {
  formatPreferences: FormatPreference[];
  fatigueTriggers: FatigueTrigger[];
}

/**
 * Union type for all extraction data shapes
 */
export type ExtractionData = ProductIntelligenceData | AdReceptionData | Record<string, unknown>;

// ============================================
// API Response Types
// ============================================

/**
 * Discriminated union for API responses.
 * Use success field to narrow the type.
 *
 * @example
 * if (response.success) {
 *   console.log(response.data); // T is available
 * } else {
 *   console.log(response.error); // string is available
 * }
 */
export type ApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: string };

/**
 * Discriminated union for paginated API responses.
 */
export type PaginatedResponse<T> =
  | {
      success: true;
      data: T[];
      pagination: {
        page: number;
        pageSize: number;
        total: number;
        totalPages: number;
      };
    }
  | { success: false; error: string };

// ============================================
// Organization
// ============================================

export type PlanTier = 'intelligence' | 'operator' | 'orchestrator';

export interface Organization {
  id: string;
  name: string;
  plan: PlanTier;
  sessionCredits: number;
  metaApiToken?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrganizationInput {
  name: string;
  plan?: PlanTier;
}

// ============================================
// Brand
// ============================================

/**
 * Brand entity representing a product/service being advertised.
 * Brands belong to an organization and can have associated CISE packs.
 */
export interface Brand {
  id: string;
  orgId: string;
  name: string;
  category: string;
  /**
   * Target geographies for the brand.
   * Values should be from IndianGeo type (see constants.ts INDIAN_GEOS).
   * @see IndianGeo in constants.ts
   */
  targetGeo: string[];
  metaAdAccountId?: string;
  cisePackId?: string;
  createdAt: string;
}

export interface CreateBrandInput {
  name: string;
  category: string;
  /**
   * Target geographies. Use values from INDIAN_GEOS constant.
   */
  targetGeo?: string[];
}

// ============================================
// Strategy Session
// ============================================

export type SessionType = 'full_strategy' | 'angle_test' | 'format_test' | 'jury_only';
export type SessionStatus = 'queued' | 'building_pack' | 'generating' | 'jury_scoring' | 'completed' | 'failed';

/**
 * Strategy session representing a single strategy generation run.
 * Sessions consume credits and produce predictions in the strategy matrix.
 */
export interface StrategySession {
  id: string;
  brandId: string;
  type: SessionType;
  status: SessionStatus;
  theme?: string;
  anglesCount: number;
  formats: string[];
  personasCount: number;
  jurySize: number;
  llmCostUsd: number;
  createdAt: string;
  completedAt?: string;
}

export interface CreateSessionInput {
  brandId: string;
  type?: SessionType;
  theme?: string;
  formats?: string[];
  jurySize?: number;
}

// ============================================
// Prediction (Strategy Matrix)
// ============================================

export interface Prediction {
  id: string;
  sessionId: string;
  angle: string;
  format: string;
  personaType: string;
  /** Prediction stage: concept, execution, or composite */
  stage?: PredictionStage;
  score: number;
  compositeScore?: number;
  percentileRank?: number;
  juryConsensus?: number;
  juryDetails?: JuryDetails;
  briefCard?: BriefCard;
  actualPerformance?: ActualPerformance;
  createdAt: string;
}

export interface JuryDetails {
  votes: JuryVote[];
  consensusReason: string;
  dissent: string[];
}

export interface JuryVote {
  personaId: string;
  score: number;
  reasoning: string;
}

export interface BriefCard {
  headline: string;
  bodyCopy: string;
  cta: string;
  visualDirection: string;
  toneNotes: string;
}

export interface ActualPerformance {
  impressions: number;
  clicks: number;
  ctr: number;
  cpc: number;
  conversions: number;
  roas: number;
  recordedAt: string;
}

// ============================================
// CISE (Category Intelligence Source Engine)
// ============================================

export type SourceType = 'review' | 'forum' | 'social' | 'news' | 'survey' | 'report';
export type ExtractionType = 'pain_point' | 'desire' | 'objection' | 'trigger' | 'language_pattern' | 'competitor_mention';

/**
 * CISE source record representing a scraped/collected data source.
 * Sources are processed to extract insights for category packs.
 */
export interface CISESource {
  id: string;
  category: string;
  sourceType: SourceType;
  platform?: string;
  rawText?: string;
  url?: string;
  scrapedAt: string;
  language: string;
}

/**
 * CISE extraction representing an insight extracted from a source.
 * Extractions are aggregated into category packs.
 */
export interface CISEExtraction {
  id: string;
  sourceId: string;
  extractionType: ExtractionType;
  /** Typed extraction data. Shape depends on extractionType. */
  data: ExtractionData;
  modelUsed?: string;
  confidence?: number;
  createdAt: string;
}

export interface CISEPack {
  id: string;
  category: string;
  geo: string;
  packData: CISEPackData;
  sourcesCount: number;
  builtAt: string;
  expiresAt?: string;
}

export interface CISEPackData {
  painPoints: CISEInsight[];
  desires: CISEInsight[];
  objections: CISEInsight[];
  triggers: CISEInsight[];
  languagePatterns: LanguagePattern[];
  competitors: CompetitorMention[];
}

export interface CISEInsight {
  text: string;
  frequency: number;
  sentiment: number;
  sources: string[];
}

export interface LanguagePattern {
  pattern: string;
  examples: string[];
  context: string;
}

export interface CompetitorMention {
  name: string;
  sentiment: number;
  mentions: number;
  strengths: string[];
  weaknesses: string[];
}

export interface BuildCISEPackInput {
  category: string;
  geo: string;
  forceRefresh?: boolean;
}

// ============================================
// Demographics
// ============================================

export interface DemographicHCES {
  state: string;
  ruralUrban: 'rural' | 'urban';
  nccs: string;
  category: string;
  avgMonthlySpend: number;
  householdPct: number;
  surveyYear: string;
}

export interface DemographicTelecom {
  telecomCircle: string;
  ruralUrban: 'rural' | 'urban';
  internetSubscribers: number;
  wirelessPct: number;
  fiveGPct: number;
  avgDataGb: number;
  quarter: string;
}

export interface DemographicRBIConfidence {
  surveyRound: string;
  ruralUrban: 'rural' | 'urban';
  currentPerceptionIndex: number;
  futureExpectationIndex: number;
  spendingIntentPct: number;
  surveyDate: string;
}

// ============================================
// Persona
// ============================================

export type AccuracyTier = 'experimental' | 'validated' | 'calibrated';

/**
 * Persona configuration for jury simulation.
 * Personas are generated based on demographic data and category insights.
 */
export interface PersonaConfig {
  id: string;
  category: string;
  geo: string;
  personaJson: PersonaDefinition;
  demographicSource?: string;
  accuracyTier: AccuracyTier;
  calibrationScore?: number;
}

export interface PersonaDefinition {
  name: string;
  age: number;
  gender: string;
  location: string;
  occupation: string;
  income: string;
  nccs: string;
  psychographics: {
    values: string[];
    interests: string[];
    painPoints: string[];
    mediaConsumption: string[];
  };
  buyingBehavior: {
    triggers: string[];
    barriers: string[];
    decisionFactors: string[];
    preferredChannels: string[];
  };
}

// ============================================
// Shadow Mode (Meta Integration)
// ============================================

export interface ShadowConnection {
  brandId: string;
  adAccountId: string;
  accessToken: string;
  connectedAt: string;
  lastSyncAt?: string;
}

export interface ShadowReport {
  brandId: string;
  dateRange: {
    start: string;
    end: string;
  };
  campaigns: ShadowCampaign[];
  insights: ShadowInsight[];
  recommendations: string[];
}

/**
 * Shadow campaign data from Meta Ads integration.
 * Used for performance correlation and calibration.
 */
export interface ShadowCampaign {
  id: string;
  name: string;
  status: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  ctr: number;
  cpc: number;
  roas: number;
}

export interface ShadowInsight {
  type: 'opportunity' | 'warning' | 'trend';
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  suggestedAction: string;
}

// ============================================
// Assets
// ============================================

export interface AssetUploadResponse {
  id: string;
  url: string;
  signedUrl: string;
  expiresAt: string;
}

// ============================================
// Auth
// ============================================

export interface AuthUser {
  id: string;
  email: string;
  orgId: string;
  role: 'owner' | 'admin' | 'member';
}

export interface JWTPayload {
  sub: string;
  email: string;
  org_id: string;
  role: string;
  iat: number;
  exp: number;
}

// ============================================
// Organic Viral Scrape List Types
// ============================================

/** Status of a monitored Facebook page */
export type MonitoredPageStatus = 'active' | 'paused' | 'error' | 'limited_access';

/** Facebook post types */
export type FBPostType = 'reel' | 'video' | 'photo' | 'text' | 'link' | 'carousel';

/** Scan types */
export type ViralScanType = 'weekly' | 'on_demand' | 'initial';

/** Scan status */
export type ViralScanStatus = 'queued' | 'running' | 'completed' | 'failed';

/** Monitored Facebook page */
export interface MonitoredFBPage {
  id: string;
  orgId: string;
  pageUrl: string;
  pageName: string | null;
  pageCategory: string | null;
  followerCount: number | null;
  status: MonitoredPageStatus;
  errorCount: number;
  lastScanAt: string | null;
  lastScanPostCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Facebook organic post with engagement data */
export interface FBOrganicPost {
  id: number;
  orgId: string;
  pageId: string;
  fbPostId: string | null;
  postUrl: string;
  postType: FBPostType;
  caption: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viralScore: number;
  rawEngagement: number;
  videoDurationSec: number | null;
  thumbnailUrl: string | null;
  r2ThumbnailKey: string | null;
  mediaType: 'video' | 'image' | 'link' | 'carousel' | null;
  mediaUrl: string | null;
  r2VideoKey: string | null;
  r2OriginalKey: string | null;
  mediaWidth: number | null;
  mediaHeight: number | null;
  enrichmentStatus: 'pending' | 'enriched' | 'failed' | 'unavailable';
  enrichedAt: string | null;
  postedAt: string | null;
  scrapedAt: string;
  scanId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Organic viral scan record */
export interface OrganicViralScan {
  id: string;
  orgId: string;
  scanType: ViralScanType;
  status: ViralScanStatus;
  pagesScanned: number;
  newPostsFound: number;
  viralPostsFound: number;
  viralThreshold: number;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  createdAt: string;
}

export interface OrganicViralTimingSlot {
  day: number;
  hour: number;
  avgVelocity: number;
  postCount: number;
  isGoldenWindow: boolean;
  label: string;
}

export interface OrganicViralGoldenWindow {
  rank: number;
  day: number;
  hour: number;
  avgVelocity: number;
  postCount: number;
  label: string;
}

export interface OrganicViralTimingSnapshot {
  orgId: string;
  pageId: string | null;
  timezone: string;
  sampleSize: number;
  computedAt: string;
  heatmap: OrganicViralTimingSlot[][];
  goldenWindows: OrganicViralGoldenWindow[];
}

/** Scan queue job for Camoufox local scraper */
export interface ScanQueueJob {
  id: string;
  orgId: string;
  pageId: string;
  scanType: 'full' | 'incremental';
  status: 'pending' | 'scanning' | 'downloading_media' | 'complete' | 'failed';
  priority: number;
  postsFound: number;
  mediaDownloaded: number;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  createdAt: string;
}

/** Enrichment status for posts */
export type EnrichmentStatus = 'pending' | 'enriched' | 'failed' | 'unavailable';

/** Media type for posts */
export type PostMediaType = 'video' | 'image' | 'link' | 'carousel';

/** Input for adding a monitored page */
export interface AddMonitoredPageInput {
  pageUrl: string;
  pageName?: string;
  pageCategory?: string;
}

/** Input for ingesting individual post URLs */
export interface IngestPostsInput {
  urls: string[];
  pageId?: string;
}

/** Query options for listing posts */
export interface ListPostsOptions {
  page?: number;
  limit?: number;
  sortBy?: 'viral_score' | 'posted_at' | 'likes_count' | 'shares_count' | 'comments_count';
  sortOrder?: 'asc' | 'desc';
  postType?: FBPostType;
  pageId?: string;
  minViralScore?: number;
  enrichmentStatus?: EnrichmentStatus;
  dateFrom?: string;
  dateTo?: string;
}

/** Viral score calculation utilities */
export interface ViralScoreInput {
  likes: number;
  shares: number;
  comments: number;
  followers: number | null;
}
