import { neon, neonConfig } from '@neondatabase/serverless';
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
