/**
 * DemographicETL - ETL orchestration for demographic data
 * Handles loading HCES, TRAI, and RBI data into Neon
 */

import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type { DemographicHCES, DemographicTelecom, DemographicRBIConfidence } from '@synthetica/shared';
import { parseHCES, type HCESParseResult } from './hces-parser';
import { parseTRAI, type TRAIParseResult } from './trai-parser';
import { parseRBI, type RBIParseResult } from './rbi-parser';

/** Progress callback for tracking ETL operations */
export type ProgressCallback = (progress: ETLProgress) => void;

/** ETL progress information */
export interface ETLProgress {
  stage: 'parsing' | 'validating' | 'inserting' | 'complete' | 'error';
  source: 'hces' | 'trai' | 'rbi' | 'all';
  current: number;
  total: number;
  message: string;
}

/** ETL result for a single data source */
export interface ETLResult {
  success: boolean;
  source: 'hces' | 'trai' | 'rbi';
  recordsInserted: number;
  recordsSkipped: number;
  errors: string[];
  duration: number;
}

/** ETL result for refresh all operation */
export interface RefreshAllResult {
  hces: ETLResult | null;
  trai: ETLResult | null;
  rbi: ETLResult | null;
  totalDuration: number;
  overallSuccess: boolean;
}

/**
 * Configuration for DemographicETL
 */
export interface ETLConfig {
  /** Neon database connection string */
  connectionString: string;
  /** Batch size for inserts (default: 100) */
  batchSize?: number;
  /** Whether to use upsert (default: true) */
  upsert?: boolean;
}

/**
 * DemographicETL class for loading demographic data into Neon
 */
export class DemographicETL {
  private readonly sql: NeonQueryFunction<false, false>;
  private readonly batchSize: number;
  private readonly upsert: boolean;

  constructor(config: ETLConfig) {
    this.sql = neon(config.connectionString);
    this.batchSize = config.batchSize ?? 100;
    this.upsert = config.upsert ?? true;
  }

  /**
   * Load HCES data from CSV text
   * @param csvText - Raw CSV or fixed-width text
   * @param surveyYear - Survey year (e.g., '2023-24')
   * @param format - Input format
   * @param onProgress - Optional progress callback
   * @returns ETL result
   */
  async loadHCES(
    csvText: string,
    surveyYear: string,
    format: 'csv' | 'fixed-width' = 'csv',
    onProgress?: ProgressCallback
  ): Promise<ETLResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    let recordsInserted = 0;
    let recordsSkipped = 0;

    try {
      // Parse
      this.reportProgress(onProgress, {
        stage: 'parsing',
        source: 'hces',
        current: 0,
        total: 1,
        message: 'Parsing HCES data...',
      });

      const parseResult: HCESParseResult = parseHCES(csvText, surveyYear, format);
      errors.push(...parseResult.errors);

      if (parseResult.data.length === 0) {
        return {
          success: false,
          source: 'hces',
          recordsInserted: 0,
          recordsSkipped: 0,
          errors: errors.length > 0 ? errors : ['No data to insert'],
          duration: Date.now() - startTime,
        };
      }

      // Validate
      this.reportProgress(onProgress, {
        stage: 'validating',
        source: 'hces',
        current: 0,
        total: parseResult.data.length,
        message: `Validating ${parseResult.data.length} records...`,
      });

      const validRecords = this.validateHCESRecords(parseResult.data);
      recordsSkipped = parseResult.data.length - validRecords.length;

      // Insert in batches
      const batches = this.batchArray(validRecords, this.batchSize);

      for (let i = 0; i < batches.length; i++) {
        this.reportProgress(onProgress, {
          stage: 'inserting',
          source: 'hces',
          current: i * this.batchSize,
          total: validRecords.length,
          message: `Inserting batch ${i + 1} of ${batches.length}...`,
        });

        const inserted = await this.insertHCESBatch(batches[i]!);
        recordsInserted += inserted;
      }

      this.reportProgress(onProgress, {
        stage: 'complete',
        source: 'hces',
        current: recordsInserted,
        total: recordsInserted,
        message: `Completed: ${recordsInserted} records inserted`,
      });

      return {
        success: true,
        source: 'hces',
        recordsInserted,
        recordsSkipped,
        errors,
        duration: Date.now() - startTime,
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      errors.push(message);

      this.reportProgress(onProgress, {
        stage: 'error',
        source: 'hces',
        current: 0,
        total: 0,
        message: `Error: ${message}`,
      });

      return {
        success: false,
        source: 'hces',
        recordsInserted,
        recordsSkipped,
        errors,
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * Load TRAI data from PDF text extraction
   * @param pdfText - Extracted text from TRAI PDF
   * @param quarter - Quarter identifier (e.g., '2025-Q4')
   * @param onProgress - Optional progress callback
   * @returns ETL result
   */
  async loadTRAI(
    pdfText: string,
    quarter: string,
    onProgress?: ProgressCallback
  ): Promise<ETLResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    let recordsInserted = 0;
    let recordsSkipped = 0;

    try {
      // Parse
      this.reportProgress(onProgress, {
        stage: 'parsing',
        source: 'trai',
        current: 0,
        total: 1,
        message: 'Parsing TRAI data...',
      });

      const parseResult: TRAIParseResult = parseTRAI(pdfText, quarter);
      errors.push(...parseResult.errors);

      if (parseResult.data.length === 0) {
        return {
          success: false,
          source: 'trai',
          recordsInserted: 0,
          recordsSkipped: 0,
          errors: errors.length > 0 ? errors : ['No data to insert'],
          duration: Date.now() - startTime,
        };
      }

      // Validate
      this.reportProgress(onProgress, {
        stage: 'validating',
        source: 'trai',
        current: 0,
        total: parseResult.data.length,
        message: `Validating ${parseResult.data.length} records...`,
      });

      const validRecords = this.validateTRAIRecords(parseResult.data);
      recordsSkipped = parseResult.data.length - validRecords.length;

      // Insert in batches
      const batches = this.batchArray(validRecords, this.batchSize);

      for (let i = 0; i < batches.length; i++) {
        this.reportProgress(onProgress, {
          stage: 'inserting',
          source: 'trai',
          current: i * this.batchSize,
          total: validRecords.length,
          message: `Inserting batch ${i + 1} of ${batches.length}...`,
        });

        const inserted = await this.insertTRAIBatch(batches[i]!);
        recordsInserted += inserted;
      }

      this.reportProgress(onProgress, {
        stage: 'complete',
        source: 'trai',
        current: recordsInserted,
        total: recordsInserted,
        message: `Completed: ${recordsInserted} records inserted`,
      });

      return {
        success: true,
        source: 'trai',
        recordsInserted,
        recordsSkipped,
        errors,
        duration: Date.now() - startTime,
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      errors.push(message);

      this.reportProgress(onProgress, {
        stage: 'error',
        source: 'trai',
        current: 0,
        total: 0,
        message: `Error: ${message}`,
      });

      return {
        success: false,
        source: 'trai',
        recordsInserted,
        recordsSkipped,
        errors,
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * Load RBI Consumer Confidence data
   * @param csvText - CSV or extracted table text
   * @param onProgress - Optional progress callback
   * @returns ETL result
   */
  async loadRBI(csvText: string, onProgress?: ProgressCallback): Promise<ETLResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    let recordsInserted = 0;
    let recordsSkipped = 0;

    try {
      // Parse
      this.reportProgress(onProgress, {
        stage: 'parsing',
        source: 'rbi',
        current: 0,
        total: 1,
        message: 'Parsing RBI data...',
      });

      const parseResult: RBIParseResult = parseRBI(csvText);
      errors.push(...parseResult.errors);

      if (parseResult.data.length === 0) {
        return {
          success: false,
          source: 'rbi',
          recordsInserted: 0,
          recordsSkipped: 0,
          errors: errors.length > 0 ? errors : ['No data to insert'],
          duration: Date.now() - startTime,
        };
      }

      // Validate
      this.reportProgress(onProgress, {
        stage: 'validating',
        source: 'rbi',
        current: 0,
        total: parseResult.data.length,
        message: `Validating ${parseResult.data.length} records...`,
      });

      const validRecords = this.validateRBIRecords(parseResult.data);
      recordsSkipped = parseResult.data.length - validRecords.length;

      // Insert in batches
      const batches = this.batchArray(validRecords, this.batchSize);

      for (let i = 0; i < batches.length; i++) {
        this.reportProgress(onProgress, {
          stage: 'inserting',
          source: 'rbi',
          current: i * this.batchSize,
          total: validRecords.length,
          message: `Inserting batch ${i + 1} of ${batches.length}...`,
        });

        const inserted = await this.insertRBIBatch(batches[i]!);
        recordsInserted += inserted;
      }

      this.reportProgress(onProgress, {
        stage: 'complete',
        source: 'rbi',
        current: recordsInserted,
        total: recordsInserted,
        message: `Completed: ${recordsInserted} records inserted`,
      });

      return {
        success: true,
        source: 'rbi',
        recordsInserted,
        recordsSkipped,
        errors,
        duration: Date.now() - startTime,
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      errors.push(message);

      this.reportProgress(onProgress, {
        stage: 'error',
        source: 'rbi',
        current: 0,
        total: 0,
        message: `Error: ${message}`,
      });

      return {
        success: false,
        source: 'rbi',
        recordsInserted,
        recordsSkipped,
        errors,
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * Refresh all demographic data sources
   * @param data - Data for each source
   * @param onProgress - Optional progress callback
   * @returns Combined result
   */
  async refreshAll(
    data: {
      hces?: { csvText: string; surveyYear: string; format?: 'csv' | 'fixed-width' };
      trai?: { pdfText: string; quarter: string };
      rbi?: { csvText: string };
    },
    onProgress?: ProgressCallback
  ): Promise<RefreshAllResult> {
    const startTime = Date.now();
    const results: RefreshAllResult = {
      hces: null,
      trai: null,
      rbi: null,
      totalDuration: 0,
      overallSuccess: true,
    };

    // Load HCES
    if (data.hces) {
      this.reportProgress(onProgress, {
        stage: 'parsing',
        source: 'all',
        current: 1,
        total: 3,
        message: 'Loading HCES data...',
      });

      results.hces = await this.loadHCES(
        data.hces.csvText,
        data.hces.surveyYear,
        data.hces.format
      );

      if (!results.hces.success) {
        results.overallSuccess = false;
      }
    }

    // Load TRAI
    if (data.trai) {
      this.reportProgress(onProgress, {
        stage: 'parsing',
        source: 'all',
        current: 2,
        total: 3,
        message: 'Loading TRAI data...',
      });

      results.trai = await this.loadTRAI(data.trai.pdfText, data.trai.quarter);

      if (!results.trai.success) {
        results.overallSuccess = false;
      }
    }

    // Load RBI
    if (data.rbi) {
      this.reportProgress(onProgress, {
        stage: 'parsing',
        source: 'all',
        current: 3,
        total: 3,
        message: 'Loading RBI data...',
      });

      results.rbi = await this.loadRBI(data.rbi.csvText);

      if (!results.rbi.success) {
        results.overallSuccess = false;
      }
    }

    results.totalDuration = Date.now() - startTime;

    this.reportProgress(onProgress, {
      stage: 'complete',
      source: 'all',
      current: 3,
      total: 3,
      message: `Refresh complete in ${results.totalDuration}ms`,
    });

    return results;
  }

  // --- Private helper methods ---

  private reportProgress(callback: ProgressCallback | undefined, progress: ETLProgress): void {
    if (callback) {
      callback(progress);
    }
  }

  private batchArray<T>(arr: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < arr.length; i += batchSize) {
      batches.push(arr.slice(i, i + batchSize));
    }
    return batches;
  }

  private validateHCESRecords(records: DemographicHCES[]): DemographicHCES[] {
    return records.filter((r) => {
      return (
        r.state &&
        r.state.length > 0 &&
        (r.ruralUrban === 'rural' || r.ruralUrban === 'urban') &&
        r.category &&
        r.category.length > 0 &&
        r.avgMonthlySpend >= 0 &&
        r.householdPct >= 0 &&
        r.householdPct <= 100
      );
    });
  }

  private validateTRAIRecords(records: DemographicTelecom[]): DemographicTelecom[] {
    return records.filter((r) => {
      return (
        r.telecomCircle &&
        r.telecomCircle.length > 0 &&
        (r.ruralUrban === 'rural' || r.ruralUrban === 'urban') &&
        r.internetSubscribers >= 0 &&
        r.wirelessPct >= 0 &&
        r.wirelessPct <= 100 &&
        r.fiveGPct >= 0 &&
        r.fiveGPct <= 100 &&
        r.avgDataGb >= 0
      );
    });
  }

  private validateRBIRecords(records: DemographicRBIConfidence[]): DemographicRBIConfidence[] {
    return records.filter((r) => {
      return (
        r.surveyRound &&
        r.surveyRound.length > 0 &&
        (r.ruralUrban === 'rural' || r.ruralUrban === 'urban') &&
        r.currentPerceptionIndex >= 0 &&
        r.currentPerceptionIndex <= 200 &&
        r.futureExpectationIndex >= 0 &&
        r.futureExpectationIndex <= 200 &&
        r.spendingIntentPct >= 0 &&
        r.spendingIntentPct <= 100
      );
    });
  }

  private async insertHCESBatch(records: DemographicHCES[]): Promise<number> {
    if (records.length === 0) return 0;

    const values = records.map((r) => ({
      state: r.state,
      rural_urban: r.ruralUrban,
      nccs: r.nccs,
      category: r.category,
      avg_monthly_spend: r.avgMonthlySpend,
      household_pct: r.householdPct,
      survey_year: r.surveyYear,
    }));

    const sql = this.upsert
      ? `INSERT INTO demographic_hces (state, rural_urban, nccs, category, avg_monthly_spend, household_pct, survey_year)
         VALUES ${values.map((_, i) => `($${i * 7 + 1}, $${i * 7 + 2}, $${i * 7 + 3}, $${i * 7 + 4}, $${i * 7 + 5}, $${i * 7 + 6}, $${i * 7 + 7})`).join(', ')}
         ON CONFLICT (state, rural_urban, nccs, category) DO UPDATE SET
           avg_monthly_spend = EXCLUDED.avg_monthly_spend,
           household_pct = EXCLUDED.household_pct,
           survey_year = EXCLUDED.survey_year`
      : `INSERT INTO demographic_hces (state, rural_urban, nccs, category, avg_monthly_spend, household_pct, survey_year)
         VALUES ${values.map((_, i) => `($${i * 7 + 1}, $${i * 7 + 2}, $${i * 7 + 3}, $${i * 7 + 4}, $${i * 7 + 5}, $${i * 7 + 6}, $${i * 7 + 7})`).join(', ')}
         ON CONFLICT DO NOTHING`;

    const params = values.flatMap((v) => [
      v.state,
      v.rural_urban,
      v.nccs,
      v.category,
      v.avg_monthly_spend,
      v.household_pct,
      v.survey_year,
    ]);

    await this.sql(sql, params);
    return records.length;
  }

  private async insertTRAIBatch(records: DemographicTelecom[]): Promise<number> {
    if (records.length === 0) return 0;

    const values = records.map((r) => ({
      telecom_circle: r.telecomCircle,
      rural_urban: r.ruralUrban,
      internet_subscribers: r.internetSubscribers,
      wireless_pct: r.wirelessPct,
      five_g_pct: r.fiveGPct,
      avg_data_gb: r.avgDataGb,
      quarter: r.quarter,
    }));

    const sql = this.upsert
      ? `INSERT INTO demographic_telecom (telecom_circle, rural_urban, internet_subscribers, wireless_pct, five_g_pct, avg_data_gb, quarter)
         VALUES ${values.map((_, i) => `($${i * 7 + 1}, $${i * 7 + 2}, $${i * 7 + 3}, $${i * 7 + 4}, $${i * 7 + 5}, $${i * 7 + 6}, $${i * 7 + 7})`).join(', ')}
         ON CONFLICT (telecom_circle, rural_urban, quarter) DO UPDATE SET
           internet_subscribers = EXCLUDED.internet_subscribers,
           wireless_pct = EXCLUDED.wireless_pct,
           five_g_pct = EXCLUDED.five_g_pct,
           avg_data_gb = EXCLUDED.avg_data_gb`
      : `INSERT INTO demographic_telecom (telecom_circle, rural_urban, internet_subscribers, wireless_pct, five_g_pct, avg_data_gb, quarter)
         VALUES ${values.map((_, i) => `($${i * 7 + 1}, $${i * 7 + 2}, $${i * 7 + 3}, $${i * 7 + 4}, $${i * 7 + 5}, $${i * 7 + 6}, $${i * 7 + 7})`).join(', ')}
         ON CONFLICT DO NOTHING`;

    const params = values.flatMap((v) => [
      v.telecom_circle,
      v.rural_urban,
      v.internet_subscribers,
      v.wireless_pct,
      v.five_g_pct,
      v.avg_data_gb,
      v.quarter,
    ]);

    await this.sql(sql, params);
    return records.length;
  }

  private async insertRBIBatch(records: DemographicRBIConfidence[]): Promise<number> {
    if (records.length === 0) return 0;

    const values = records.map((r) => ({
      survey_round: r.surveyRound,
      rural_urban: r.ruralUrban,
      current_perception_index: r.currentPerceptionIndex,
      future_expectation_index: r.futureExpectationIndex,
      spending_intent_pct: r.spendingIntentPct,
      survey_date: r.surveyDate,
    }));

    const sql = this.upsert
      ? `INSERT INTO demographic_rbi_confidence (survey_round, rural_urban, current_perception_index, future_expectation_index, spending_intent_pct, survey_date)
         VALUES ${values.map((_, i) => `($${i * 6 + 1}, $${i * 6 + 2}, $${i * 6 + 3}, $${i * 6 + 4}, $${i * 6 + 5}, $${i * 6 + 6})`).join(', ')}
         ON CONFLICT (survey_round, rural_urban) DO UPDATE SET
           current_perception_index = EXCLUDED.current_perception_index,
           future_expectation_index = EXCLUDED.future_expectation_index,
           spending_intent_pct = EXCLUDED.spending_intent_pct,
           survey_date = EXCLUDED.survey_date`
      : `INSERT INTO demographic_rbi_confidence (survey_round, rural_urban, current_perception_index, future_expectation_index, spending_intent_pct, survey_date)
         VALUES ${values.map((_, i) => `($${i * 6 + 1}, $${i * 6 + 2}, $${i * 6 + 3}, $${i * 6 + 4}, $${i * 6 + 5}, $${i * 6 + 6})`).join(', ')}
         ON CONFLICT DO NOTHING`;

    const params = values.flatMap((v) => [
      v.survey_round,
      v.rural_urban,
      v.current_perception_index,
      v.future_expectation_index,
      v.spending_intent_pct,
      v.survey_date,
    ]);

    await this.sql(sql, params);
    return records.length;
  }
}

/**
 * Create a DemographicETL instance
 * @param connectionString - Neon database connection string
 * @param options - Optional configuration
 * @returns DemographicETL instance
 */
export function createDemographicETL(
  connectionString: string,
  options?: Partial<Omit<ETLConfig, 'connectionString'>>
): DemographicETL {
  return new DemographicETL({
    connectionString,
    ...options,
  });
}
