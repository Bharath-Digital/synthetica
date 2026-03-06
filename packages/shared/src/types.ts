// ============================================
// API Response Types
// ============================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data?: T[];
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  error?: string;
}

// ============================================
// Organization
// ============================================

export type PlanTier = 'intelligence' | 'operator' | 'orchestrator';

export interface Organization {
  id: string;
  name: string;
  plan: PlanTier;
  sessionCredits: number;
  metaApiToken: string | null;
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

export interface Brand {
  id: string;
  orgId: string;
  name: string;
  category: string;
  targetGeo: string[];
  metaAdAccountId: string | null;
  cisePackId: string | null;
  createdAt: string;
}

export interface CreateBrandInput {
  name: string;
  category: string;
  targetGeo?: string[];
}

// ============================================
// Strategy Session
// ============================================

export type SessionType = 'full_strategy' | 'angle_test' | 'format_test' | 'jury_only';
export type SessionStatus = 'queued' | 'building_pack' | 'generating' | 'jury_scoring' | 'completed' | 'failed';

export interface StrategySession {
  id: string;
  brandId: string;
  type: SessionType;
  status: SessionStatus;
  theme: string | null;
  anglesCount: number;
  formats: string[];
  personasCount: number;
  jurySize: number;
  llmCostUsd: number;
  createdAt: string;
  completedAt: string | null;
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
  stage: string | null;
  score: number;
  compositeScore: number | null;
  percentileRank: number | null;
  juryConsensus: number | null;
  juryDetails: JuryDetails | null;
  briefCard: BriefCard | null;
  actualPerformance: ActualPerformance | null;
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

export interface CISESource {
  id: string;
  category: string;
  sourceType: SourceType;
  platform: string | null;
  rawText: string | null;
  url: string | null;
  scrapedAt: string;
  language: string;
}

export interface CISEExtraction {
  id: string;
  sourceId: string;
  extractionType: ExtractionType;
  data: Record<string, unknown>;
  modelUsed: string | null;
  confidence: number | null;
  createdAt: string;
}

export interface CISEPack {
  id: string;
  category: string;
  geo: string;
  packData: CISEPackData;
  sourcesCount: number;
  builtAt: string;
  expiresAt: string | null;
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

export interface PersonaConfig {
  id: string;
  category: string;
  geo: string;
  personaJson: PersonaDefinition;
  demographicSource: string | null;
  accuracyTier: AccuracyTier;
  calibrationScore: number | null;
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
  lastSyncAt: string | null;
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
