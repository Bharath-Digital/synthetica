import { neon, neonConfig, NeonQueryFunction } from '@neondatabase/serverless';
import type {
  CISESource,
  CISEExtraction,
  PersonaConfig,
  Prediction,
  DemographicHCES,
  DemographicTelecom,
  DemographicRBIConfidence,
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

export type NeonClient = ReturnType<typeof createNeonClient>;
