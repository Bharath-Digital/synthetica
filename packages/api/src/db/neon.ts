import { neon, neonConfig, NeonQueryFunction } from '@neondatabase/serverless';
import type {
  CISESource,
  CISEExtraction,
  PersonaConfig,
  Prediction,
  DemographicHCES,
  DemographicTelecom,
  DemographicRBIConfidence,
  FBOrganicPost as SharedFBOrganicPost,
  OrganicViralGoldenWindow,
  OrganicViralTimingSlot,
  OrganicViralTimingSnapshot,
} from '@synthetica/shared';

// Configure Neon for Cloudflare Workers
neonConfig.fetchConnectionCache = true;

// ============================================================================
// New Schema Types
// ============================================================================

export interface DemographicHCESRecord {
  id: number;
  state: string;
  ruralUrban: 'rural' | 'urban';
  nccsClass: string | null;
  category: string;
  avgMonthlySpend: number | null;
  householdCount: number | null;
  incomeDecile: number | null;
  createdAt: string;
}

export interface CISEPackRecord {
  id: string;
  brandId: string;
  category: string;
  status: string;
  sourceCounts: Record<string, number>;
  packData: Record<string, unknown>;
  createdAt: string;
  completedAt: string | null;
}

export interface CISEExtractionRecord {
  id: string;
  packId: string;
  sourceType: string;
  sourceUrl: string | null;
  rawContent: string | null;
  extractedData: Record<string, unknown>;
  sentimentScores: Record<string, number>;
  createdAt: string;
}

export interface PredictionResultRecord {
  id: string;
  sessionId: string;
  conceptScores: Record<string, number>;
  executionScores: Record<string, number>;
  juryVotes: Array<{ personaId: string; vote: string; reasoning: string }>;
  finalScore: number | null;
  confidence: number | null;
  createdAt: string;
}

export interface ApifyWebhookStagingRecord {
  id: string;
  orgId: string;
  runId: string;
  datasetId: string;
  actorId: string | null;
  payload: Record<string, unknown>;
  status: string;
  processedAt: string | null;
  error: string | null;
  createdAt: string;
}

// Schema SQL (embedded for runtime execution)
const SCHEMA_SQL = `
-- Demographics tables
CREATE TABLE IF NOT EXISTS demographic_hces (
  id SERIAL PRIMARY KEY,
  state TEXT NOT NULL,
  rural_urban TEXT NOT NULL CHECK (rural_urban IN ('rural', 'urban')),
  nccs_class TEXT,
  category TEXT NOT NULL,
  avg_monthly_spend NUMERIC(10,2),
  household_count INTEGER,
  income_decile INTEGER CHECK (income_decile BETWEEN 1 AND 10),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hces_cat ON demographic_hces(category);
CREATE INDEX IF NOT EXISTS idx_hces_state ON demographic_hces(state);

CREATE TABLE IF NOT EXISTS demographic_tgi (
  id SERIAL PRIMARY KEY,
  age_group TEXT NOT NULL,
  gender TEXT NOT NULL,
  nccs_class TEXT,
  geography TEXT NOT NULL,
  platform TEXT NOT NULL,
  time_spent_min NUMERIC(6,1),
  content_preference TEXT,
  ad_receptivity_score NUMERIC(5,2),
  brand_data JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tgi_platform ON demographic_tgi(platform);

CREATE TABLE IF NOT EXISTS demographic_telecom (
  id SERIAL PRIMARY KEY,
  telecom_circle TEXT NOT NULL,
  urban_tele_density NUMERIC(6,2),
  rural_tele_density NUMERIC(6,2),
  wireless_subscribers BIGINT,
  avg_data_usage_gb NUMERIC(6,2),
  device_tier TEXT,
  fiveg_penetration NUMERIC(5,2),
  quarter TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- CISE tables
CREATE TABLE IF NOT EXISTS cise_packs (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT DEFAULT 'building',
  source_counts JSONB DEFAULT '{}',
  pack_data JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_cise_brand ON cise_packs(brand_id);

CREATE TABLE IF NOT EXISTS cise_extractions (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES cise_packs(id),
  source_type TEXT NOT NULL,
  source_url TEXT,
  raw_content TEXT,
  extracted_data JSONB DEFAULT '{}',
  sentiment_scores JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_extract_pack ON cise_extractions(pack_id);

-- Ad reception tables
CREATE TABLE IF NOT EXISTS ad_reception_format_prefs (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  format_type TEXT NOT NULL,
  sentiment_score NUMERIC(6,2),
  trust_level TEXT CHECK (trust_level IN ('high', 'medium', 'low')),
  platform TEXT,
  demographic_skew JSONB DEFAULT '{}',
  quotes JSONB DEFAULT '[]',
  source_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ad_reception_fatigue (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  fatigue_trigger TEXT NOT NULL,
  severity TEXT CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  platform TEXT,
  frequency INTEGER DEFAULT 0,
  trending TEXT DEFAULT 'stable' CHECK (trending IN ('increasing', 'stable', 'decreasing')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ad_reception_cultural (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  sensitivity TEXT NOT NULL,
  severity TEXT CHECK (severity IN ('major', 'minor')),
  regional_skew JSONB DEFAULT '{}',
  recommendation TEXT CHECK (recommendation IN ('avoid', 'handle_with_care', 'leverage')),
  quotes JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Persona & prediction tables
CREATE TABLE IF NOT EXISTS persona_panels (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  personas JSONB DEFAULT '[]',
  weights JSONB DEFAULT '{}',
  demographic_calibration JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prediction_results (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  concept_scores JSONB DEFAULT '{}',
  execution_scores JSONB DEFAULT '{}',
  jury_votes JSONB DEFAULT '[]',
  final_score NUMERIC(5,2),
  confidence NUMERIC(5,4),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pred_session ON prediction_results(session_id);

/* Apify webhook staging (raw results before processing) */
CREATE TABLE IF NOT EXISTS apify_webhook_staging (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  dataset_id TEXT NOT NULL,
  actor_id TEXT,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  processed_at TIMESTAMPTZ,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

/* Apify cost tracking */
CREATE TABLE IF NOT EXISTS apify_cost_tracker (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  cost_usd NUMERIC(10,4) NOT NULL DEFAULT 0,
  items_scraped INTEGER NOT NULL DEFAULT 0,
  pages_in_run INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'running',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

/* Add unique constraint for post deduplication */
CREATE UNIQUE INDEX IF NOT EXISTS idx_fb_posts_page_fbpostid ON fb_organic_posts (page_id, fb_post_id) WHERE fb_post_id IS NOT NULL;
`;

/**
 * Initialize the Neon database schema
 * Executes CREATE TABLE IF NOT EXISTS statements for all tables
 */
export async function initializeNeonSchema(connectionString: string): Promise<void> {
  const sql = neon(connectionString);

  // Split by statement and execute each (Neon doesn't support multi-statement)
  const statements = SCHEMA_SQL
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));

  for (const statement of statements) {
    await sql(statement);
  }
}

// ============================================================================
// Standalone CRUD Helper Functions
// ============================================================================

/**
 * Insert multiple HCES demographic records
 */
export async function insertDemographicHCES(
  sql: NeonQueryFunction<false, false>,
  data: Array<Omit<DemographicHCESRecord, 'id' | 'createdAt'>>
): Promise<number[]> {
  const ids: number[] = [];

  for (const record of data) {
    const result = await sql`
      INSERT INTO demographic_hces (state, rural_urban, nccs_class, category, avg_monthly_spend, household_count, income_decile)
      VALUES (${record.state}, ${record.ruralUrban}, ${record.nccsClass}, ${record.category}, ${record.avgMonthlySpend}, ${record.householdCount}, ${record.incomeDecile})
      RETURNING id
    `;
    if (result[0]?.id) {
      ids.push(Number(result[0].id));
    }
  }

  return ids;
}

/**
 * Get demographic HCES records by category
 */
export async function getDemographicsByCategory(
  sql: NeonQueryFunction<false, false>,
  category: string
): Promise<DemographicHCESRecord[]> {
  const rows = await sql`
    SELECT * FROM demographic_hces WHERE category = ${category} ORDER BY state, rural_urban
  `;

  return rows.map((row) => ({
    id: Number(row['id']),
    state: String(row['state']),
    ruralUrban: row['rural_urban'] as 'rural' | 'urban',
    nccsClass: row['nccs_class'] as string | null,
    category: String(row['category']),
    avgMonthlySpend: row['avg_monthly_spend'] ? Number(row['avg_monthly_spend']) : null,
    householdCount: row['household_count'] ? Number(row['household_count']) : null,
    incomeDecile: row['income_decile'] ? Number(row['income_decile']) : null,
    createdAt: String(row['created_at']),
  }));
}

/**
 * Insert a CISE pack record
 */
export async function insertCISEPack(
  sql: NeonQueryFunction<false, false>,
  pack: Omit<CISEPackRecord, 'createdAt' | 'completedAt'>
): Promise<string> {
  await sql`
    INSERT INTO cise_packs (id, brand_id, category, status, source_counts, pack_data)
    VALUES (${pack.id}, ${pack.brandId}, ${pack.category}, ${pack.status}, ${JSON.stringify(pack.sourceCounts)}, ${JSON.stringify(pack.packData)})
    ON CONFLICT (id) DO UPDATE SET
      status = EXCLUDED.status,
      source_counts = EXCLUDED.source_counts,
      pack_data = EXCLUDED.pack_data
  `;
  return pack.id;
}

/**
 * Get CISE pack by brand ID
 */
export async function getCISEPackByBrandId(
  sql: NeonQueryFunction<false, false>,
  brandId: string
): Promise<CISEPackRecord | null> {
  const rows = await sql`
    SELECT * FROM cise_packs WHERE brand_id = ${brandId} ORDER BY created_at DESC LIMIT 1
  `;

  const row = rows[0];
  if (!row) return null;

  return {
    id: String(row['id']),
    brandId: String(row['brand_id']),
    category: String(row['category']),
    status: String(row['status']),
    sourceCounts: (row['source_counts'] as Record<string, number>) ?? {},
    packData: (row['pack_data'] as Record<string, unknown>) ?? {},
    createdAt: String(row['created_at']),
    completedAt: row['completed_at'] ? String(row['completed_at']) : null,
  };
}

/**
 * Insert a prediction result record
 */
export async function insertPredictionResult(
  sql: NeonQueryFunction<false, false>,
  result: Omit<PredictionResultRecord, 'createdAt'>
): Promise<string> {
  await sql`
    INSERT INTO prediction_results (id, session_id, concept_scores, execution_scores, jury_votes, final_score, confidence)
    VALUES (${result.id}, ${result.sessionId}, ${JSON.stringify(result.conceptScores)}, ${JSON.stringify(result.executionScores)}, ${JSON.stringify(result.juryVotes)}, ${result.finalScore}, ${result.confidence})
  `;
  return result.id;
}

/**
 * Get prediction results by session ID
 */
export async function getPredictionsBySessionId(
  sql: NeonQueryFunction<false, false>,
  sessionId: string
): Promise<PredictionResultRecord[]> {
  const rows = await sql`
    SELECT * FROM prediction_results WHERE session_id = ${sessionId} ORDER BY final_score DESC NULLS LAST
  `;

  return rows.map((row) => ({
    id: String(row['id']),
    sessionId: String(row['session_id']),
    conceptScores: (row['concept_scores'] as Record<string, number>) ?? {},
    executionScores: (row['execution_scores'] as Record<string, number>) ?? {},
    juryVotes: (row['jury_votes'] as Array<{ personaId: string; vote: string; reasoning: string }>) ?? [],
    finalScore: row['final_score'] ? Number(row['final_score']) : null,
    confidence: row['confidence'] ? Number(row['confidence']) : null,
    createdAt: String(row['created_at']),
  }));
}

export function createNeonClient(connectionString: string) {
  const sql = neon(connectionString);

  return {
    // ============================================
    // CISE Sources
    // ============================================

    async getCISESourcesByCategory(
      category: string,
      sourceType?: string
    ): Promise<CISESource[]> {
      const query = sourceType
        ? `SELECT * FROM cise_sources WHERE category = $1 AND source_type = $2 ORDER BY scraped_at DESC`
        : `SELECT * FROM cise_sources WHERE category = $1 ORDER BY scraped_at DESC`;

      const params = sourceType ? [category, sourceType] : [category];
      const rows = await sql(query, params);

      return rows.map((row) => ({
        id: String(row['id']),
        category: String(row['category']),
        sourceType: row['source_type'] as CISESource['sourceType'],
        platform: (row['platform'] as string | null) ?? undefined,
        rawText: (row['raw_text'] as string | null) ?? undefined,
        url: (row['url'] as string | null) ?? undefined,
        scrapedAt: String(row['scraped_at']),
        language: String(row['language'] || 'en'),
      }));
    },

    async insertCISESource(source: Omit<CISESource, 'id'>): Promise<string> {
      const result = await sql`
        INSERT INTO cise_sources (category, source_type, platform, raw_text, url, language)
        VALUES (${source.category}, ${source.sourceType}, ${source.platform}, ${source.rawText}, ${source.url}, ${source.language})
        RETURNING id
      `;
      return String(result[0]?.['id']);
    },

    // ============================================
    // CISE Extractions
    // ============================================

    async getCISEExtractionsBySourceId(sourceId: string): Promise<CISEExtraction[]> {
      const rows = await sql`
        SELECT * FROM cise_extractions WHERE source_id = ${sourceId} ORDER BY created_at DESC
      `;

      return rows.map((row) => ({
        id: String(row['id']),
        sourceId: String(row['source_id']),
        extractionType: row['extraction_type'] as CISEExtraction['extractionType'],
        data: row['data'] as Record<string, unknown>,
        modelUsed: (row['model_used'] as string | null) ?? undefined,
        confidence: (row['confidence'] as number | null) ?? undefined,
        createdAt: String(row['created_at']),
      }));
    },

    async insertCISEExtraction(extraction: Omit<CISEExtraction, 'id'>): Promise<string> {
      const result = await sql`
        INSERT INTO cise_extractions (source_id, extraction_type, data, model_used, confidence)
        VALUES (${extraction.sourceId}, ${extraction.extractionType}, ${JSON.stringify(extraction.data)}, ${extraction.modelUsed}, ${extraction.confidence})
        RETURNING id
      `;
      return String(result[0]?.['id']);
    },

    // ============================================
    // Demographics: HCES
    // ============================================

    async getHCESData(
      state?: string,
      category?: string
    ): Promise<DemographicHCES[]> {
      let query = 'SELECT * FROM demographic_hces WHERE 1=1';
      const params: string[] = [];

      if (state) {
        params.push(state);
        query += ` AND state = $${params.length}`;
      }
      if (category) {
        params.push(category);
        query += ` AND category = $${params.length}`;
      }

      const rows = await sql(query, params);

      return rows.map((row) => ({
        state: String(row['state']),
        ruralUrban: row['rural_urban'] as 'rural' | 'urban',
        nccs: String(row['nccs']),
        category: String(row['category']),
        avgMonthlySpend: Number(row['avg_monthly_spend']),
        householdPct: Number(row['household_pct']),
        surveyYear: String(row['survey_year']),
      }));
    },

    // ============================================
    // Demographics: Telecom
    // ============================================

    async getTelecomData(telecomCircle?: string): Promise<DemographicTelecom[]> {
      const query = telecomCircle
        ? `SELECT * FROM demographic_telecom WHERE telecom_circle = $1`
        : `SELECT * FROM demographic_telecom`;

      const rows = await sql(query, telecomCircle ? [telecomCircle] : []);

      return rows.map((row) => ({
        telecomCircle: String(row['telecom_circle']),
        ruralUrban: row['rural_urban'] as 'rural' | 'urban',
        internetSubscribers: Number(row['internet_subscribers']),
        wirelessPct: Number(row['wireless_pct']),
        fiveGPct: Number(row['five_g_pct']),
        avgDataGb: Number(row['avg_data_gb']),
        quarter: String(row['quarter']),
      }));
    },

    // ============================================
    // Demographics: RBI Confidence
    // ============================================

    async getRBIConfidenceData(): Promise<DemographicRBIConfidence[]> {
      const rows = await sql`
        SELECT * FROM demographic_rbi_confidence ORDER BY survey_date DESC
      `;

      return rows.map((row) => ({
        surveyRound: String(row['survey_round']),
        ruralUrban: row['rural_urban'] as 'rural' | 'urban',
        currentPerceptionIndex: Number(row['current_perception_index']),
        futureExpectationIndex: Number(row['future_expectation_index']),
        spendingIntentPct: Number(row['spending_intent_pct']),
        surveyDate: String(row['survey_date']),
      }));
    },

    // ============================================
    // Persona Configs
    // ============================================

    async getPersonaConfigs(
      category: string,
      geo: string
    ): Promise<PersonaConfig[]> {
      const rows = await sql`
        SELECT * FROM persona_configs
        WHERE category = ${category} AND geo = ${geo}
        ORDER BY calibration_score DESC NULLS LAST
      `;

      return rows.map((row) => ({
        id: String(row['id']),
        category: String(row['category']),
        geo: String(row['geo']),
        personaJson: row['persona_json'] as PersonaConfig['personaJson'],
        demographicSource: (row['demographic_source'] as string | null) ?? undefined,
        accuracyTier: row['accuracy_tier'] as PersonaConfig['accuracyTier'],
        calibrationScore: (row['calibration_score'] as number | null) ?? undefined,
      }));
    },

    async insertPersonaConfig(config: Omit<PersonaConfig, 'id'>): Promise<string> {
      const result = await sql`
        INSERT INTO persona_configs (category, geo, persona_json, demographic_source, accuracy_tier, calibration_score)
        VALUES (${config.category}, ${config.geo}, ${JSON.stringify(config.personaJson)}, ${config.demographicSource}, ${config.accuracyTier}, ${config.calibrationScore})
        RETURNING id
      `;
      return String(result[0]?.['id']);
    },

    // ============================================
    // Predictions
    // ============================================

    async getPredictionsBySessionId(sessionId: string): Promise<Prediction[]> {
      const rows = await sql`
        SELECT * FROM predictions WHERE session_id = ${sessionId} ORDER BY composite_score DESC NULLS LAST
      `;

      return rows.map((row) => ({
        id: String(row['id']),
        sessionId: String(row['session_id']),
        angle: String(row['angle']),
        format: String(row['format']),
        personaType: String(row['persona_type']),
        stage: (row['stage'] as Prediction['stage']) ?? undefined,
        score: Number(row['score']),
        compositeScore: (row['composite_score'] as number | null) ?? undefined,
        percentileRank: (row['percentile_rank'] as number | null) ?? undefined,
        juryConsensus: (row['jury_consensus'] as number | null) ?? undefined,
        juryDetails: row['jury_details'] as Prediction['juryDetails'],
        briefCard: row['brief_card'] as Prediction['briefCard'],
        actualPerformance: row['actual_performance'] as Prediction['actualPerformance'],
        createdAt: String(row['created_at']),
      }));
    },

    async insertPrediction(prediction: Omit<Prediction, 'id'>): Promise<string> {
      const result = await sql`
        INSERT INTO predictions (
          session_id, angle, format, persona_type, stage, score,
          composite_score, percentile_rank, jury_consensus, jury_details,
          brief_card, actual_performance
        )
        VALUES (
          ${prediction.sessionId}, ${prediction.angle}, ${prediction.format},
          ${prediction.personaType}, ${prediction.stage}, ${prediction.score},
          ${prediction.compositeScore}, ${prediction.percentileRank},
          ${prediction.juryConsensus}, ${prediction.juryDetails ? JSON.stringify(prediction.juryDetails) : null},
          ${prediction.briefCard ? JSON.stringify(prediction.briefCard) : null},
          ${prediction.actualPerformance ? JSON.stringify(prediction.actualPerformance) : null}
        )
        RETURNING id
      `;
      return String(result[0]?.['id']);
    },

    async updatePredictionPerformance(
      predictionId: string,
      performance: Prediction['actualPerformance']
    ): Promise<void> {
      await sql`
        UPDATE predictions
        SET actual_performance = ${JSON.stringify(performance)}
        WHERE id = ${predictionId}
      `;
    },

    // ============================================
    // Focus Group Packs
    // ============================================

    async getFocusGroupPack(category: string, geo: string) {
      const rows = await sql`
        SELECT * FROM focus_group_packs
        WHERE category = ${category} AND geo = ${geo}
        AND (expires_at IS NULL OR expires_at > NOW())
        ORDER BY built_at DESC
        LIMIT 1
      `;

      if (rows.length === 0) return null;

      const row = rows[0];
      return {
        id: String(row?.['id']),
        category: String(row?.['category']),
        geo: String(row?.['geo']),
        packData: row?.['pack_data'] as Record<string, unknown>,
        sourcesCount: Number(row?.['sources_count']),
        builtAt: String(row?.['built_at']),
        expiresAt: row?.['expires_at'] as string | null,
      };
    },
  };
}

type NeonParam = string | number | boolean | null;

export interface MonitoredFBPage {
  id: string;
  orgId: string;
  pageUrl: string;
  pageName: string | null;
  pageCategory: string | null;
  followerCount: number | null;
  status: string;
  errorCount: number;
  lastScanAt: string | null;
  lastScanPostCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonitoredFBPageInput {
  id: string;
  orgId: string;
  pageUrl: string;
  pageName?: string | null;
  pageCategory?: string | null;
  followerCount?: number | null;
  status?: string;
  errorCount?: number;
  lastScanAt?: string | null;
  lastScanPostCount?: number;
}

export interface UpdateMonitoredFBPageInput {
  orgId?: string;
  pageUrl?: string;
  pageName?: string | null;
  pageCategory?: string | null;
  followerCount?: number | null;
  status?: string;
  errorCount?: number;
  lastScanAt?: string | null;
  lastScanPostCount?: number;
}

export type FBOrganicPost = SharedFBOrganicPost & {
  filterOutcome: string | null;
  filterReason: string | null;
  needsReview: boolean;
};

export interface CreateFBOrganicPostInput {
  orgId: string;
  pageId: string;
  fbPostId?: string | null;
  postUrl: string;
  postType: string;
  caption?: string | null;
  likesCount?: number;
  viewsCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  viralScore?: number;
  rawEngagement?: number;
  videoDurationSec?: number | null;
  thumbnailUrl?: string | null;
  r2ThumbnailKey?: string | null;
  perceptualHash?: string | null;
  filterOutcome?: string | null;
  filterReason?: string | null;
  needsReview?: boolean;
  postedAt?: string | null;
  scrapedAt?: string;
  scanId?: string | null;
}

export interface OrganicViralScan {
  id: string;
  orgId: string;
  scanType: string;
  status: string;
  pagesScanned: number;
  newPostsFound: number;
  viralPostsFound: number;
  viralThreshold: number;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  createdAt: string;
}

export interface CreateOrganicViralScanInput {
  id: string;
  orgId: string;
  scanType: string;
  status?: string;
  pagesScanned?: number;
  newPostsFound?: number;
  viralPostsFound?: number;
  viralThreshold?: number;
  startedAt?: string | null;
  completedAt?: string | null;
  error?: string | null;
}

export interface UpdateOrganicViralScanInput {
  status?: string;
  pagesScanned?: number;
  newPostsFound?: number;
  viralPostsFound?: number;
  viralThreshold?: number;
  startedAt?: string | null;
  completedAt?: string | null;
  error?: string | null;
}

export interface FBPostQueryOptions {
  page?: number;
  pageSize?: number;
  postType?: string;
  minViralScore?: number;
  scanId?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'postedAt' | 'scrapedAt' | 'viralScore' | 'rawEngagement' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedFBPosts {
  posts: FBOrganicPost[];
  total: number;
}

interface TimingSlotAggregate {
  day: number;
  hour: number;
  avgVelocity: number;
  postCount: number;
}

const FB_POST_SORT_COLUMNS = {
  postedAt: 'posted_at',
  scrapedAt: 'scraped_at',
  viralScore: 'viral_score',
  rawEngagement: 'raw_engagement',
  likesCount: 'likes_count',
  commentsCount: 'comments_count',
  sharesCount: 'shares_count',
  createdAt: 'created_at',
} as const;

const TIMING_TIMEZONE = 'UTC';
const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

function formatTimingLabel(day: number, hour: number): string {
  const dayLabel = DAYS_OF_WEEK[day] ?? `Day ${day}`;
  const hour12 = hour % 12 || 12;
  const period = hour >= 12 ? 'PM' : 'AM';
  return `${dayLabel} ${hour12} ${period} UTC`;
}

function buildTimingHeatmap(rows: TimingSlotAggregate[]): {
  heatmap: OrganicViralTimingSlot[][];
  goldenWindows: OrganicViralGoldenWindow[];
} {
  const slotMap = new Map<string, TimingSlotAggregate>();

  for (const row of rows) {
    slotMap.set(`${row.day}:${row.hour}`, row);
  }

  const ranked = rows
    .filter((row) => row.postCount > 0)
    .slice()
    .sort((left: TimingSlotAggregate, right: TimingSlotAggregate) => {
      if (right.avgVelocity !== left.avgVelocity) {
        return right.avgVelocity - left.avgVelocity;
      }

      if (right.postCount !== left.postCount) {
        return right.postCount - left.postCount;
      }

      if (left.day !== right.day) {
        return left.day - right.day;
      }

      return left.hour - right.hour;
    })
    .slice(0, 3);

  const goldenKeySet = new Set(ranked.map((row: TimingSlotAggregate) => `${row.day}:${row.hour}`));
  const goldenWindows: OrganicViralGoldenWindow[] = ranked.map((row: TimingSlotAggregate, index: number) => ({
    rank: index + 1,
    day: row.day,
    hour: row.hour,
    avgVelocity: row.avgVelocity,
    postCount: row.postCount,
    label: formatTimingLabel(row.day, row.hour),
  }));

  const heatmap = Array.from({ length: 7 }, (_, day) =>
    Array.from({ length: 24 }, (_, hour) => {
      const slot = slotMap.get(`${day}:${hour}`);
      return {
        day,
        hour,
        avgVelocity: slot?.avgVelocity ?? 0,
        postCount: slot?.postCount ?? 0,
        isGoldenWindow: goldenKeySet.has(`${day}:${hour}`),
        label: formatTimingLabel(day, hour),
      };
    })
  );

  return { heatmap, goldenWindows };
}

function parseTimingJson<T>(value: unknown, fallback: T): T {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }

  if (value !== null && value !== undefined) {
    return value as T;
  }

  return fallback;
}

function mapTimingSnapshot(row: Record<string, unknown>): OrganicViralTimingSnapshot {
  return {
    orgId: String(row['org_id']),
    pageId: toNullableString(row['page_id']),
    timezone: String(row['timezone'] ?? TIMING_TIMEZONE),
    sampleSize: toNumber(row['sample_size']),
    computedAt: String(row['computed_at']),
    heatmap: parseTimingJson<OrganicViralTimingSlot[][]>(row['heatmap'], []),
    goldenWindows: parseTimingJson<OrganicViralGoldenWindow[]>(row['golden_windows'], []),
  };
}

function toNullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function toNullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function toNumber(value: unknown): number {
  return Number(value ?? 0);
}

function mapMonitoredFBPage(row: Record<string, unknown>): MonitoredFBPage {
  return {
    id: String(row['id']),
    orgId: String(row['org_id']),
    pageUrl: String(row['page_url']),
    pageName: toNullableString(row['page_name']),
    pageCategory: toNullableString(row['page_category']),
    followerCount: toNullableNumber(row['follower_count']),
    status: String(row['status'] ?? 'active'),
    errorCount: toNumber(row['error_count']),
    lastScanAt: toNullableString(row['last_scan_at']),
    lastScanPostCount: toNumber(row['last_scan_post_count']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

function mapApifyWebhookStaging(row: Record<string, unknown>): ApifyWebhookStagingRecord {
  return {
    id: String(row['id']),
    orgId: String(row['org_id']),
    runId: String(row['run_id']),
    datasetId: String(row['dataset_id']),
    actorId: toNullableString(row['actor_id']),
    payload: (row['payload'] as Record<string, unknown>) ?? {},
    status: String(row['status'] ?? 'pending'),
    processedAt: toNullableString(row['processed_at']),
    error: toNullableString(row['error']),
    createdAt: String(row['created_at']),
  };
}

/**
 * Convert an R2 key like "organic-viral/orgId/pageId/postId/video.mp4"
 * into the serving URL "/api/v1/organic-viral/media/orgId/pageId/postId/video.mp4"
 */
const API_ORIGIN = 'https://synthetica-api.ashwinsokke.workers.dev';

function toAbsoluteApiUrl(relativeUrl: string | null): string | null {
  if (!relativeUrl) return null;
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) return relativeUrl;
  if (relativeUrl.startsWith('/api/')) return `${API_ORIGIN}${relativeUrl}`;
  return relativeUrl;
}

export function r2KeyToMediaUrl(r2Key: string | null): string | null {
  if (!r2Key) return null;
  const prefix = 'organic-viral/';
  const normalizedKey = r2Key.trim();
  if (!normalizedKey.startsWith(prefix)) return null;
  const path = normalizedKey.slice(prefix.length);
  const segments = path.split('/');
  if (segments.length !== 4 || segments.some((segment) => segment.length === 0)) {
    return null;
  }
  return `${API_ORIGIN}/api/v1/organic-viral/media/${path}`;
}

export function mapFBOrganicPost(row: Record<string, unknown>): FBOrganicPost & { r2VideoUrl?: string | null } {
  const r2VideoKey = toNullableString(row['r2_video_key']);
  return {
    id: toNumber(row['id']),
    orgId: String(row['org_id']),
    pageId: String(row['page_id']),
    fbPostId: toNullableString(row['fb_post_id']),
    postUrl: String(row['post_url']),
    postType: String(row['post_type']) as FBOrganicPost['postType'],
    caption: toNullableString(row['caption']),
    likesCount: toNumber(row['likes_count']),
    viewsCount: toNumber(row['views_count']),
    commentsCount: toNumber(row['comments_count']),
    sharesCount: toNumber(row['shares_count']),
    viralScore: Number(row['viral_score'] ?? 0),
    rawEngagement: toNumber(row['raw_engagement']),
    videoDurationSec: toNullableNumber(row['video_duration_sec']),
    thumbnailUrl: toAbsoluteApiUrl(toNullableString(row['thumbnail_url'])),
    r2ThumbnailKey: toNullableString(row['r2_thumbnail_key']),
    perceptualHash: toNullableString(row['perceptual_hash']),
    filterOutcome: row['filter_outcome'] as string | null,
    filterReason: row['filter_reason'] as string | null,
    needsReview: row['needs_review'] as boolean,
    mediaType: (row['media_type'] as FBOrganicPost['mediaType']) ?? null,
    mediaUrl: toNullableString(row['media_url']),
    r2VideoKey,
    r2VideoUrl: r2KeyToMediaUrl(r2VideoKey),
    r2OriginalKey: toNullableString(row['r2_original_key']),
    mediaWidth: toNullableNumber(row['media_width']),
    mediaHeight: toNullableNumber(row['media_height']),
    enrichmentStatus: (String(row['enrichment_status'] ?? 'pending')) as FBOrganicPost['enrichmentStatus'],
    enrichedAt: toNullableString(row['enriched_at']),
    postedAt: toNullableString(row['posted_at']),
    scrapedAt: String(row['scraped_at']),
    scanId: toNullableString(row['scan_id']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

function mapOrganicViralScan(row: Record<string, unknown>): OrganicViralScan {
  return {
    id: String(row['id']),
    orgId: String(row['org_id']),
    scanType: String(row['scan_type']),
    status: String(row['status'] ?? 'queued'),
    pagesScanned: toNumber(row['pages_scanned']),
    newPostsFound: toNumber(row['new_posts_found']),
    viralPostsFound: toNumber(row['viral_posts_found']),
    viralThreshold: Number(row['viral_threshold'] ?? 0),
    startedAt: toNullableString(row['started_at']),
    completedAt: toNullableString(row['completed_at']),
    error: toNullableString(row['error']),
    createdAt: String(row['created_at']),
  };
}

function buildFBPostQueryParts(
  baseColumn: 'org_id' | 'page_id',
  baseValue: string,
  options?: FBPostQueryOptions
): {
  whereClause: string;
  values: NeonParam[];
  page: number;
  pageSize: number;
  orderBy: string;
} {
  const conditions: string[] = [`${baseColumn} = $1`];
  const values: NeonParam[] = [baseValue];

  if (options?.postType) {
    values.push(options.postType);
    conditions.push(`post_type = $${values.length}`);
  }

  if (options?.minViralScore !== undefined) {
    values.push(options.minViralScore);
    conditions.push(`viral_score >= $${values.length}`);
  }

  if (options?.scanId) {
    values.push(options.scanId);
    conditions.push(`scan_id = $${values.length}`);
  }

  if (options?.dateFrom) {
    values.push(options.dateFrom);
    conditions.push(`posted_at >= $${values.length}`);
  }

  if (options?.dateTo) {
    values.push(options.dateTo);
    conditions.push(`posted_at <= $${values.length}`);
  }

  if (options?.search) {
    values.push(`%${options.search}%`);
    conditions.push(`caption ILIKE $${values.length}`);
  }

  const sortBy = options?.sortBy ?? 'postedAt';
  const sortColumn = FB_POST_SORT_COLUMNS[sortBy] ?? FB_POST_SORT_COLUMNS.postedAt;
  const sortOrder = options?.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, options?.pageSize ?? 20));

  return {
    whereClause: conditions.join(' AND '),
    values,
    page,
    pageSize,
    orderBy: `${sortColumn} ${sortOrder} NULLS LAST, id DESC`,
  };
}

export async function createMonitoredPage(
  sql: NeonQueryFunction<false, false>,
  page: CreateMonitoredFBPageInput
): Promise<MonitoredFBPage> {
  const rows = await sql`
    INSERT INTO monitored_fb_pages (
      id, org_id, page_url, page_name, page_category, follower_count,
      status, error_count, last_scan_at, last_scan_post_count
    )
    VALUES (
      ${page.id}, ${page.orgId}, ${page.pageUrl}, ${page.pageName ?? null},
      ${page.pageCategory ?? null}, ${page.followerCount ?? null},
      ${page.status ?? 'active'}, ${page.errorCount ?? 0},
      ${page.lastScanAt ?? null}, ${page.lastScanPostCount ?? 0}
    )
    RETURNING *
  `;

  return mapMonitoredFBPage(rows[0] as Record<string, unknown>);
}

export async function getMonitoredPagesByOrg(
  sql: NeonQueryFunction<false, false>,
  orgId: string
): Promise<MonitoredFBPage[]> {
  const rows = await sql`
    SELECT * FROM monitored_fb_pages
    WHERE org_id = ${orgId}
    ORDER BY created_at DESC
  `;

  return rows.map((row) => mapMonitoredFBPage(row as Record<string, unknown>));
}

export async function getActivePagesByOrg(
  sql: NeonQueryFunction<false, false>,
  orgId: string
): Promise<MonitoredFBPage[]> {
  const rows = await sql`
    SELECT * FROM monitored_fb_pages
    WHERE org_id = ${orgId}
      AND status = 'active'
    ORDER BY created_at DESC
  `;

  return rows.map((row) => mapMonitoredFBPage(row as Record<string, unknown>));
}

export async function getMonitoredPageById(
  sql: NeonQueryFunction<false, false>,
  id: string
): Promise<MonitoredFBPage | null> {
  const rows = await sql`
    SELECT * FROM monitored_fb_pages
    WHERE id = ${id}
    LIMIT 1
  `;

  const row = rows[0];
  return row ? mapMonitoredFBPage(row as Record<string, unknown>) : null;
}

export async function deleteMonitoredPage(
  sql: NeonQueryFunction<false, false>,
  id: string
): Promise<void> {
  await sql`
    DELETE FROM monitored_fb_pages
    WHERE id = ${id}
  `;
}

export async function updateMonitoredPage(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
  updates: UpdateMonitoredFBPageInput
): Promise<MonitoredFBPage | null> {
  const setClauses: string[] = ['updated_at = NOW()'];
  const values: NeonParam[] = [];

  if (updates.orgId !== undefined) {
    values.push(updates.orgId);
    setClauses.push(`org_id = $${values.length}`);
  }
  if (updates.pageUrl !== undefined) {
    values.push(updates.pageUrl);
    setClauses.push(`page_url = $${values.length}`);
  }
  if (updates.pageName !== undefined) {
    values.push(updates.pageName);
    setClauses.push(`page_name = $${values.length}`);
  }
  if (updates.pageCategory !== undefined) {
    values.push(updates.pageCategory);
    setClauses.push(`page_category = $${values.length}`);
  }
  if (updates.followerCount !== undefined) {
    values.push(updates.followerCount);
    setClauses.push(`follower_count = $${values.length}`);
  }
  if (updates.status !== undefined) {
    values.push(updates.status);
    setClauses.push(`status = $${values.length}`);
  }
  if (updates.errorCount !== undefined) {
    values.push(updates.errorCount);
    setClauses.push(`error_count = $${values.length}`);
  }
  if (updates.lastScanAt !== undefined) {
    values.push(updates.lastScanAt);
    setClauses.push(`last_scan_at = $${values.length}`);
  }
  if (updates.lastScanPostCount !== undefined) {
    values.push(updates.lastScanPostCount);
    setClauses.push(`last_scan_post_count = $${values.length}`);
  }

  if (values.length === 0) {
    return getMonitoredPageById(sql, pageId);
  }

  values.push(pageId);
  const rows = await sql(
    `UPDATE monitored_fb_pages
     SET ${setClauses.join(', ')}
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );

  const row = rows[0];
  return row ? mapMonitoredFBPage(row as Record<string, unknown>) : null;
}

export async function upsertWebhookStaging(
  sql: NeonQueryFunction<false, false>,
  data: {
    id: string;
    orgId: string;
    runId: string;
    datasetId: string;
    actorId?: string | null;
    payload: Record<string, unknown>;
  }
): Promise<ApifyWebhookStagingRecord> {
  const rows = await sql(
    `INSERT INTO apify_webhook_staging (
       id, org_id, run_id, dataset_id, actor_id, payload
     )
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       org_id = EXCLUDED.org_id,
       run_id = EXCLUDED.run_id,
       dataset_id = EXCLUDED.dataset_id,
       actor_id = EXCLUDED.actor_id,
       payload = EXCLUDED.payload,
       status = 'pending',
       processed_at = NULL,
       error = NULL
     RETURNING *`,
    [
      data.id,
      data.orgId,
      data.runId,
      data.datasetId,
      data.actorId ?? null,
      JSON.stringify(data.payload),
    ]
  );

  return mapApifyWebhookStaging(rows[0] as Record<string, unknown>);
}

export async function getPendingWebhookStaging(
  sql: NeonQueryFunction<false, false>,
  limit: number = 100
): Promise<ApifyWebhookStagingRecord[]> {
  const safeLimit = Math.max(1, Math.min(1000, limit));
  const rows = await sql`
    SELECT * FROM apify_webhook_staging
    WHERE status = 'pending'
    ORDER BY created_at ASC
    LIMIT ${safeLimit}
  `;

  return rows.map((row) => mapApifyWebhookStaging(row as Record<string, unknown>));
}

export async function markWebhookStagingProcessed(
  sql: NeonQueryFunction<false, false>,
  id: string,
  error?: string
): Promise<ApifyWebhookStagingRecord | null> {
  const rows = await sql`
    UPDATE apify_webhook_staging
    SET status = ${error ? 'failed' : 'processed'},
        processed_at = NOW(),
        error = ${error ?? null}
    WHERE id = ${id}
    RETURNING *
  `;

  const row = rows[0];
  return row ? mapApifyWebhookStaging(row as Record<string, unknown>) : null;
}

export async function createFBPost(
  sql: NeonQueryFunction<false, false>,
  post: CreateFBOrganicPostInput
): Promise<FBOrganicPost> {
  const rows = await sql`
    INSERT INTO fb_organic_posts (
      org_id, page_id, fb_post_id, post_url, post_type, caption,
      likes_count, views_count, comments_count, shares_count, viral_score, raw_engagement,
      video_duration_sec, thumbnail_url, r2_thumbnail_key, perceptual_hash, posted_at, scraped_at, scan_id
    )
    VALUES (
      ${post.orgId}, ${post.pageId}, ${post.fbPostId ?? null}, ${post.postUrl}, ${post.postType},
      ${post.caption ?? null}, ${post.likesCount ?? 0}, ${post.viewsCount ?? 0}, ${post.commentsCount ?? 0},
      ${post.sharesCount ?? 0}, ${post.viralScore ?? 0}, ${post.rawEngagement ?? 0},
      ${post.videoDurationSec ?? null}, ${post.thumbnailUrl ?? null}, ${post.r2ThumbnailKey ?? null}, ${post.perceptualHash ?? null},
      ${post.postedAt ?? null}, ${post.scrapedAt ?? new Date().toISOString()}, ${post.scanId ?? null}
    )
    RETURNING *
  `;

  return mapFBOrganicPost(rows[0] as Record<string, unknown>);
}

export async function upsertFBPost(
  sql: NeonQueryFunction<false, false>,
  post: CreateFBOrganicPostInput
): Promise<FBOrganicPost> {
  const rows = await sql`
    INSERT INTO fb_organic_posts (
      org_id, page_id, fb_post_id, post_url, post_type, caption,
      likes_count, views_count, comments_count, shares_count, viral_score, raw_engagement,
      video_duration_sec, thumbnail_url, r2_thumbnail_key, perceptual_hash, filter_outcome, filter_reason, needs_review, posted_at, scraped_at, scan_id
    )
    VALUES (
      ${post.orgId}, ${post.pageId}, ${post.fbPostId ?? null}, ${post.postUrl}, ${post.postType},
      ${post.caption ?? null}, ${post.likesCount ?? 0}, ${post.viewsCount ?? 0}, ${post.commentsCount ?? 0},
      ${post.sharesCount ?? 0}, ${post.viralScore ?? 0}, ${post.rawEngagement ?? 0},
      ${post.videoDurationSec ?? null}, ${post.thumbnailUrl ?? null}, ${post.r2ThumbnailKey ?? null}, ${post.perceptualHash ?? null},
      ${post.filterOutcome ?? null}, ${post.filterReason ?? null}, ${post.needsReview ?? false},
      ${post.postedAt ?? null}, ${post.scrapedAt ?? new Date().toISOString()}, ${post.scanId ?? null}
    )
    ON CONFLICT (org_id, post_url) DO UPDATE SET
      likes_count = EXCLUDED.likes_count,
      views_count = EXCLUDED.views_count,
      comments_count = EXCLUDED.comments_count,
      shares_count = EXCLUDED.shares_count,
      viral_score = EXCLUDED.viral_score,
      raw_engagement = EXCLUDED.raw_engagement,
      perceptual_hash = COALESCE(EXCLUDED.perceptual_hash, fb_organic_posts.perceptual_hash),
      filter_outcome = COALESCE(EXCLUDED.filter_outcome, fb_organic_posts.filter_outcome),
      filter_reason = COALESCE(EXCLUDED.filter_reason, fb_organic_posts.filter_reason),
      needs_review = EXCLUDED.needs_review,
      scraped_at = EXCLUDED.scraped_at,
      updated_at = NOW()
    RETURNING *
  `;

  return mapFBOrganicPost(rows[0] as Record<string, unknown>);
}

export async function getFBPostsByOrg(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  options?: FBPostQueryOptions
): Promise<PaginatedFBPosts> {
  const { whereClause, values, page, pageSize, orderBy } = buildFBPostQueryParts('org_id', orgId, options);
  const offset = (page - 1) * pageSize;

  const countRows = await sql(
    `SELECT COUNT(*) as count
     FROM fb_organic_posts
     WHERE ${whereClause}`,
    values
  );

  const rows = await sql(
    `SELECT *
     FROM fb_organic_posts
     WHERE ${whereClause}
     ORDER BY ${orderBy}
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, pageSize, offset]
  );

  return {
    posts: rows.map((row) => mapFBOrganicPost(row as Record<string, unknown>)),
    total: toNumber(countRows[0]?.['count']),
  };
}

export async function getFBPostById(
  sql: NeonQueryFunction<false, false>,
  postId: string | number
): Promise<FBOrganicPost | null> {
  const rows = await sql`
    SELECT *
    FROM fb_organic_posts
    WHERE id = ${postId}
    LIMIT 1
  `;

  const row = rows[0];
  return row ? mapFBOrganicPost(row as Record<string, unknown>) : null;
}

export async function getFBPostsByPage(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
  options?: FBPostQueryOptions
): Promise<PaginatedFBPosts> {
  const { whereClause, values, page, pageSize, orderBy } = buildFBPostQueryParts('page_id', pageId, options);
  const offset = (page - 1) * pageSize;

  const countRows = await sql(
    `SELECT COUNT(*) as count
     FROM fb_organic_posts
     WHERE ${whereClause}`,
    values
  );

  const rows = await sql(
    `SELECT *
     FROM fb_organic_posts
     WHERE ${whereClause}
     ORDER BY ${orderBy}
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, pageSize, offset]
  );

  return {
    posts: rows.map((row) => mapFBOrganicPost(row as Record<string, unknown>)),
    total: toNumber(countRows[0]?.['count']),
  };
}

export async function getViralHighlights(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  limit: number = 10
): Promise<FBOrganicPost[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const rows = await sql`
    SELECT *
    FROM fb_organic_posts
    WHERE org_id = ${orgId}
      AND posted_at >= NOW() - INTERVAL '7 days'
    ORDER BY viral_score DESC NULLS LAST, posted_at DESC
    LIMIT ${safeLimit}
  `;

  return rows.map((row) => mapFBOrganicPost(row as Record<string, unknown>));
}

export async function getOptimalTimingSnapshot(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  pageId?: string
): Promise<OrganicViralTimingSnapshot> {
  const values: NeonParam[] = [orgId];
  const conditions = ['org_id = $1', 'posted_at IS NOT NULL'];

  if (pageId) {
    values.push(pageId);
    conditions.push(`page_id = $${values.length}`);
  }

  const rows = await sql(
    `SELECT
       EXTRACT(DOW FROM posted_at AT TIME ZONE '${TIMING_TIMEZONE}')::int AS day_of_week,
       EXTRACT(HOUR FROM posted_at AT TIME ZONE '${TIMING_TIMEZONE}')::int AS hour_of_day,
       AVG(
         COALESCE(
           viral_score / GREATEST(
             EXTRACT(
               EPOCH FROM (
                 GREATEST(COALESCE(scraped_at, created_at), posted_at) - posted_at
               )
             ) / 3600.0,
             1
           ),
           0
         )
       ) AS avg_velocity,
       COUNT(*)::int AS post_count
     FROM fb_organic_posts
     WHERE ${conditions.join(' AND ')}
     GROUP BY day_of_week, hour_of_day`,
    values
  );

  const sampleRows = await sql(
    `SELECT COUNT(*)::int AS count
     FROM fb_organic_posts
     WHERE ${conditions.join(' AND ')}`,
    values
  );

  const aggregates = rows.map((row) => ({
    day: toNumber(row['day_of_week']),
    hour: toNumber(row['hour_of_day']),
    avgVelocity: Number(row['avg_velocity'] ?? 0),
    postCount: toNumber(row['post_count']),
  }));
  const { heatmap, goldenWindows } = buildTimingHeatmap(aggregates);

  return upsertOptimalTimingSnapshot(sql, {
    orgId,
    pageId: pageId ?? null,
    timezone: TIMING_TIMEZONE,
    sampleSize: toNumber(sampleRows[0]?.['count']),
    heatmap,
    goldenWindows,
  });
}

export async function upsertOptimalTimingSnapshot(
  sql: NeonQueryFunction<false, false>,
  snapshot: Omit<OrganicViralTimingSnapshot, 'computedAt'>
): Promise<OrganicViralTimingSnapshot> {
  const heatmap = JSON.stringify(snapshot.heatmap);
  const goldenWindows = JSON.stringify(snapshot.goldenWindows);

  if (snapshot.pageId) {
    const rows = await sql(
      `INSERT INTO algo_timing (
         org_id, page_id, timezone, sample_size, heatmap, golden_windows, computed_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, NOW(), NOW())
       ON CONFLICT (org_id, page_id) WHERE page_id IS NOT NULL
       DO UPDATE SET
         timezone = EXCLUDED.timezone,
         sample_size = EXCLUDED.sample_size,
         heatmap = EXCLUDED.heatmap,
         golden_windows = EXCLUDED.golden_windows,
         computed_at = NOW(),
         updated_at = NOW()
       RETURNING *`,
      [snapshot.orgId, snapshot.pageId, snapshot.timezone, snapshot.sampleSize, heatmap, goldenWindows]
    );

    return mapTimingSnapshot(rows[0] as Record<string, unknown>);
  }

  const rows = await sql(
    `INSERT INTO algo_timing (
       org_id, page_id, timezone, sample_size, heatmap, golden_windows, computed_at, updated_at
     )
     VALUES ($1, NULL, $2, $3, $4::jsonb, $5::jsonb, NOW(), NOW())
     ON CONFLICT (org_id) WHERE page_id IS NULL
     DO UPDATE SET
       timezone = EXCLUDED.timezone,
       sample_size = EXCLUDED.sample_size,
       heatmap = EXCLUDED.heatmap,
       golden_windows = EXCLUDED.golden_windows,
       computed_at = NOW(),
       updated_at = NOW()
     RETURNING *`,
    [snapshot.orgId, snapshot.timezone, snapshot.sampleSize, heatmap, goldenWindows]
  );

  return mapTimingSnapshot(rows[0] as Record<string, unknown>);
}

export async function createScan(
  sql: NeonQueryFunction<false, false>,
  scan: CreateOrganicViralScanInput
): Promise<OrganicViralScan> {
  const rows = await sql`
    INSERT INTO organic_viral_scans (
      id, org_id, scan_type, status, pages_scanned, new_posts_found,
      viral_posts_found, viral_threshold, started_at, completed_at, error
    )
    VALUES (
      ${scan.id}, ${scan.orgId}, ${scan.scanType}, ${scan.status ?? 'queued'},
      ${scan.pagesScanned ?? 0}, ${scan.newPostsFound ?? 0}, ${scan.viralPostsFound ?? 0},
      ${scan.viralThreshold ?? 0.05}, ${scan.startedAt ?? null}, ${scan.completedAt ?? null},
      ${scan.error ?? null}
    )
    RETURNING *
  `;

  return mapOrganicViralScan(rows[0] as Record<string, unknown>);
}

export async function updateScan(
  sql: NeonQueryFunction<false, false>,
  id: string,
  updates: UpdateOrganicViralScanInput
): Promise<OrganicViralScan | null> {
  const setClauses: string[] = [];
  const values: NeonParam[] = [];

  if (updates.status !== undefined) {
    values.push(updates.status);
    setClauses.push(`status = $${values.length}`);
  }
  if (updates.pagesScanned !== undefined) {
    values.push(updates.pagesScanned);
    setClauses.push(`pages_scanned = $${values.length}`);
  }
  if (updates.newPostsFound !== undefined) {
    values.push(updates.newPostsFound);
    setClauses.push(`new_posts_found = $${values.length}`);
  }
  if (updates.viralPostsFound !== undefined) {
    values.push(updates.viralPostsFound);
    setClauses.push(`viral_posts_found = $${values.length}`);
  }
  if (updates.viralThreshold !== undefined) {
    values.push(updates.viralThreshold);
    setClauses.push(`viral_threshold = $${values.length}`);
  }
  if (updates.startedAt !== undefined) {
    values.push(updates.startedAt);
    setClauses.push(`started_at = $${values.length}`);
  }
  if (updates.completedAt !== undefined) {
    values.push(updates.completedAt);
    setClauses.push(`completed_at = $${values.length}`);
  }
  if (updates.error !== undefined) {
    values.push(updates.error);
    setClauses.push(`error = $${values.length}`);
  }

  if (setClauses.length === 0) {
    const rows = await sql`
      SELECT * FROM organic_viral_scans
      WHERE id = ${id}
      LIMIT 1
    `;
    const row = rows[0];
    return row ? mapOrganicViralScan(row as Record<string, unknown>) : null;
  }

  values.push(id);
  const rows = await sql(
    `UPDATE organic_viral_scans
     SET ${setClauses.join(', ')}
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );

  const row = rows[0];
  return row ? mapOrganicViralScan(row as Record<string, unknown>) : null;
}

export async function getScansByOrg(
  sql: NeonQueryFunction<false, false>,
  orgId: string
): Promise<OrganicViralScan[]> {
  const rows = await sql`
    SELECT * FROM organic_viral_scans
    WHERE org_id = ${orgId}
    ORDER BY created_at DESC
  `;

  return rows.map((row) => mapOrganicViralScan(row as Record<string, unknown>));
}

export type FBPostMediaType = 'video' | 'image' | 'link' | 'carousel';
export type FBPostEnrichmentStatus = 'pending' | 'enriched' | 'failed' | 'unavailable';

export interface EnrichedFBOrganicPost extends FBOrganicPost {
  mediaType: FBPostMediaType | null;
  mediaUrl: string | null;
  r2VideoKey: string | null;
  r2OriginalKey: string | null;
  mediaWidth: number | null;
  mediaHeight: number | null;
  enrichmentStatus: FBPostEnrichmentStatus;
  enrichedAt: string | null;
}

export interface UpdatePostMediaInput {
  mediaType?: FBPostMediaType | null;
  mediaUrl?: string | null;
  r2VideoKey?: string | null;
  r2OriginalKey?: string | null;
  mediaWidth?: number | null;
  mediaHeight?: number | null;
  enrichmentStatus?: FBPostEnrichmentStatus;
  enrichedAt?: string | null;
}

export interface UpdatePostEnrichmentInput {
  caption?: string | null;
  likesCount?: number;
  viewsCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  viralScore?: number;
  rawEngagement?: number;
  perceptualHash?: string | null;
  postedAt?: string | null;
  enrichmentStatus?: FBPostEnrichmentStatus;
  enrichedAt?: string | null;
}

export interface PagePostsQueryOptions {
  page?: number;
  pageSize?: number;
  postType?: string;
  mediaType?: FBPostMediaType;
  enrichmentStatus?: FBPostEnrichmentStatus;
  minViralScore?: number;
  scanId?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'postedAt' | 'scrapedAt' | 'viralScore' | 'rawEngagement' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedPagePosts {
  posts: EnrichedFBOrganicPost[];
  total: number;
}

function mapEnrichedFBOrganicPost(row: Record<string, unknown>): EnrichedFBOrganicPost {
  return {
    ...mapFBOrganicPost(row),
    mediaType: (row['media_type'] as FBPostMediaType | null) ?? null,
    mediaUrl: toNullableString(row['media_url']),
    r2VideoKey: toNullableString(row['r2_video_key']),
    r2OriginalKey: toNullableString(row['r2_original_key']),
    mediaWidth: toNullableNumber(row['media_width']),
    mediaHeight: toNullableNumber(row['media_height']),
    enrichmentStatus: String(row['enrichment_status'] ?? 'pending') as FBPostEnrichmentStatus,
    enrichedAt: toNullableString(row['enriched_at']),
  };
}

export async function updatePostMedia(
  sql: NeonQueryFunction<false, false>,
  postId: string | number,
  mediaData: UpdatePostMediaInput
): Promise<EnrichedFBOrganicPost | null> {
  const setClauses: string[] = [];
  const values: NeonParam[] = [];

  if (mediaData.mediaType !== undefined) {
    values.push(mediaData.mediaType);
    setClauses.push(`media_type = $${values.length}`);
  }
  if (mediaData.mediaUrl !== undefined) {
    values.push(mediaData.mediaUrl);
    setClauses.push(`media_url = $${values.length}`);
  }
  if (mediaData.r2VideoKey !== undefined) {
    values.push(mediaData.r2VideoKey);
    setClauses.push(`r2_video_key = $${values.length}`);
  }
  if (mediaData.r2OriginalKey !== undefined) {
    values.push(mediaData.r2OriginalKey);
    setClauses.push(`r2_original_key = $${values.length}`);
  }
  if (mediaData.mediaWidth !== undefined) {
    values.push(mediaData.mediaWidth);
    setClauses.push(`media_width = $${values.length}`);
  }
  if (mediaData.mediaHeight !== undefined) {
    values.push(mediaData.mediaHeight);
    setClauses.push(`media_height = $${values.length}`);
  }
  if (mediaData.enrichmentStatus !== undefined) {
    values.push(mediaData.enrichmentStatus);
    setClauses.push(`enrichment_status = $${values.length}`);
  }
  if (mediaData.enrichedAt !== undefined) {
    values.push(mediaData.enrichedAt);
    setClauses.push(`enriched_at = $${values.length}`);
  }

  if (setClauses.length === 0) {
    const rows = await sql`
      SELECT *
      FROM fb_organic_posts
      WHERE id = ${postId}
      LIMIT 1
    `;
    const row = rows[0];
    return row ? mapEnrichedFBOrganicPost(row as Record<string, unknown>) : null;
  }

  values.push(postId);
  const rows = await sql(
    `UPDATE fb_organic_posts
     SET ${setClauses.join(', ')}, updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );

  const row = rows[0];
  return row ? mapEnrichedFBOrganicPost(row as Record<string, unknown>) : null;
}

export async function getPostsNeedingEnrichment(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  limit: number = 50
): Promise<EnrichedFBOrganicPost[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const rows = await sql`
    SELECT *
    FROM fb_organic_posts
    WHERE org_id = ${orgId}
      AND enrichment_status = 'pending'
    ORDER BY created_at ASC
    LIMIT ${safeLimit}
  `;

  return rows.map((row) => mapEnrichedFBOrganicPost(row as Record<string, unknown>));
}

export async function updatePostEnrichment(
  sql: NeonQueryFunction<false, false>,
  postId: string | number,
  enrichmentData: UpdatePostEnrichmentInput
): Promise<EnrichedFBOrganicPost | null> {
  const setClauses: string[] = [];
  const values: NeonParam[] = [];

  if (enrichmentData.caption !== undefined) {
    values.push(enrichmentData.caption);
    setClauses.push(`caption = $${values.length}`);
  }
  if (enrichmentData.likesCount !== undefined) {
    values.push(enrichmentData.likesCount);
    setClauses.push(`likes_count = $${values.length}`);
  }
  if (enrichmentData.viewsCount !== undefined) {
    values.push(enrichmentData.viewsCount);
    setClauses.push(`views_count = $${values.length}`);
  }
  if (enrichmentData.commentsCount !== undefined) {
    values.push(enrichmentData.commentsCount);
    setClauses.push(`comments_count = $${values.length}`);
  }
  if (enrichmentData.sharesCount !== undefined) {
    values.push(enrichmentData.sharesCount);
    setClauses.push(`shares_count = $${values.length}`);
  }
  if (enrichmentData.viralScore !== undefined) {
    values.push(enrichmentData.viralScore);
    setClauses.push(`viral_score = $${values.length}`);
  }
  if (enrichmentData.rawEngagement !== undefined) {
    values.push(enrichmentData.rawEngagement);
    setClauses.push(`raw_engagement = $${values.length}`);
  }
  if (enrichmentData.perceptualHash !== undefined) {
    values.push(enrichmentData.perceptualHash);
    setClauses.push(`perceptual_hash = $${values.length}`);
  }
  if (enrichmentData.postedAt !== undefined) {
    values.push(enrichmentData.postedAt);
    setClauses.push(`posted_at = $${values.length}`);
  }
  if (enrichmentData.enrichmentStatus !== undefined) {
    values.push(enrichmentData.enrichmentStatus);
    setClauses.push(`enrichment_status = $${values.length}`);
  }
  if (enrichmentData.enrichedAt !== undefined) {
    values.push(enrichmentData.enrichedAt);
    setClauses.push(`enriched_at = $${values.length}`);
  }

  if (setClauses.length === 0) {
    const rows = await sql`
      SELECT *
      FROM fb_organic_posts
      WHERE id = ${postId}
      LIMIT 1
    `;
    const row = rows[0];
    return row ? mapEnrichedFBOrganicPost(row as Record<string, unknown>) : null;
  }

  values.push(postId);
  const rows = await sql(
    `UPDATE fb_organic_posts
     SET ${setClauses.join(', ')}, updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );

  const row = rows[0];
  return row ? mapEnrichedFBOrganicPost(row as Record<string, unknown>) : null;
}

export async function getPagePosts(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
  options?: PagePostsQueryOptions
): Promise<PaginatedPagePosts> {
  const conditions: string[] = ['page_id = $1'];
  const values: NeonParam[] = [pageId];

  if (options?.postType) {
    values.push(options.postType);
    conditions.push(`post_type = $${values.length}`);
  }

  if (options?.mediaType) {
    values.push(options.mediaType);
    conditions.push(`media_type = $${values.length}`);
  }

  if (options?.enrichmentStatus) {
    values.push(options.enrichmentStatus);
    conditions.push(`enrichment_status = $${values.length}`);
  }

  if (options?.minViralScore !== undefined) {
    values.push(options.minViralScore);
    conditions.push(`viral_score >= $${values.length}`);
  }

  if (options?.scanId) {
    values.push(options.scanId);
    conditions.push(`scan_id = $${values.length}`);
  }

  if (options?.search) {
    values.push(`%${options.search}%`);
    conditions.push(`(caption ILIKE $${values.length} OR post_url ILIKE $${values.length})`);
  }

  if (options?.dateFrom) {
    values.push(options.dateFrom);
    conditions.push(`COALESCE(posted_at, created_at) >= $${values.length}`);
  }

  if (options?.dateTo) {
    values.push(options.dateTo);
    conditions.push(`COALESCE(posted_at, created_at) <= $${values.length}`);
  }

  const whereClause = conditions.join(' AND ');
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, options?.pageSize ?? 20));
  const offset = (page - 1) * pageSize;
  const sortColumns: Record<NonNullable<PagePostsQueryOptions['sortBy']>, string> = {
    postedAt: 'posted_at',
    scrapedAt: 'scraped_at',
    viralScore: 'viral_score',
    rawEngagement: 'raw_engagement',
    likesCount: 'likes_count',
    commentsCount: 'comments_count',
    sharesCount: 'shares_count',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  };
  const sortBy = options?.sortBy ?? 'postedAt';
  const sortColumn = sortColumns[sortBy] ?? 'posted_at';
  const sortOrder = options?.sortOrder === 'asc' ? 'ASC' : 'DESC';

  const countRows = await sql(
    `SELECT COUNT(*) as count
     FROM fb_organic_posts
     WHERE ${whereClause}`,
    values
  );

  const rows = await sql(
    `SELECT *
     FROM fb_organic_posts
     WHERE ${whereClause}
     ORDER BY ${sortColumn} ${sortOrder} NULLS LAST, created_at DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, pageSize, offset]
  );

  return {
    posts: rows.map((row) => mapEnrichedFBOrganicPost(row as Record<string, unknown>)),
    total: toNumber(countRows[0]?.['count']),
  };
}

export type NeonClient = ReturnType<typeof createNeonClient>;
