// @ts-nocheck
/**
 * Session Orchestrator
 *
 * Orchestrates the full strategy session pipeline:
 * load pack -> extract themes -> generate angles -> recommend formats ->
 * build matrix -> predict -> gate -> generate briefs
 */

import type {
  CISEPack,
  CISEPackData,
  PersonaConfig,
  StrategySession,
} from '@synthetica/shared';

import { ThemeExtractor, type Theme } from '../strategy/theme-extractor.js';
import { AngleGenerator, type Angle } from '../strategy/angle-generator.js';
import { FormatRecommender, type FormatRecommendation } from '../strategy/format-recommender.js';
import { StrategyMatrixBuilder, type TAFPCell } from '../strategy/matrix-builder.js';
import { LLMJury, type JuryEvaluation } from '../strategy/llm-jury.js';
import { ConceptPredictor, type ConceptPrediction } from './concept-predictor.js';
import { PercentileGate, type GatedResult } from './percentile-gate.js';
import { BriefCardGenerator, type BriefCard } from './brief-generator.js';
import { AdReceptionAnalyzer, type AdReceptionProfile } from '../cise/ad-reception/analyzer.js';

/** Progress callback for session updates */
export type ProgressCallback = (stage: SessionStage, progress: number, message: string) => void;

/** Session execution stages */
export type SessionStage =
  | 'initializing'
  | 'loading_pack'
  | 'extracting_themes'
  | 'generating_angles'
  | 'recommending_formats'
  | 'building_matrix'
  | 'predicting'
  | 'gating'
  | 'generating_briefs'
  | 'completed'
  | 'failed';

/** Session execution result */
export interface SessionResult {
  /** Extracted themes */
  themes: Theme[];
  /** Generated angles */
  angles: Angle[];
  /** Format recommendations */
  formats: FormatRecommendation[];
  /** TAFP matrix cells */
  matrix: TAFPCell[];
  /** Concept predictions */
  predictions: ConceptPrediction[];
  /** Gated results */
  gatedResults: GatedResult;
  /** Generated brief cards */
  briefCards: BriefCard[];
  /** Total LLM cost in USD */
  totalCost: number;
  /** Total duration in milliseconds */
  duration: number;
  /** Session ID */
  sessionId: string;
  /** Execution stages with timing */
  stageTiming: Record<SessionStage, number>;
}

/** Configuration for session orchestrator */
export interface SessionOrchestratorConfig {
  /** OpenAI API key */
  openaiApiKey?: string;
  /** Anthropic API key */
  anthropicApiKey?: string;
  /** Google API key */
  googleApiKey?: string;
  /** Maximum concurrent LLM calls */
  maxConcurrency?: number;
  /** Percentile threshold for produce recommendation */
  producePercentile?: number;
  /** Percentile threshold for revise recommendation */
  revisePercentile?: number;
  /** Credit cost per session */
  creditCost?: number;
}

const DEFAULT_CONFIG: SessionOrchestratorConfig = {
  maxConcurrency: 5,
  producePercentile: 60,
  revisePercentile: 30,
  creditCost: 1,
};

/** Placeholder for credit deduction service */
interface CreditService {
  deduct(orgId: string, amount: number): Promise<boolean>;
  getBalance(orgId: string): Promise<number>;
}

/**
 * Session Orchestrator
 *
 * Manages the full execution of a strategy session.
 *
 * @example
 * ```ts
 * const orchestrator = new SessionOrchestrator({
 *   openaiApiKey: process.env.OPENAI_API_KEY,
 *   anthropicApiKey: process.env.ANTHROPIC_API_KEY,
 * });
 *
 * const result = await orchestrator.run(
 *   'session_123',
 *   'smartphones',
 *   'IN',
 *   packData,
 *   personas,
 *   adReception,
 *   (stage, progress, message) => console.log(`${stage}: ${progress}% - ${message}`)
 * );
 *
 * console.log(result.briefCards.length); // Number of brief cards generated
 * console.log(result.totalCost); // Total LLM cost
 * ```
 */
export class SessionOrchestrator {
  private config: SessionOrchestratorConfig;
  private totalCost = 0;
  private stageTiming: Record<SessionStage, number> = {
    initializing: 0,
    loading_pack: 0,
    extracting_themes: 0,
    generating_angles: 0,
    recommending_formats: 0,
    building_matrix: 0,
    predicting: 0,
    gating: 0,
    generating_briefs: 0,
    completed: 0,
    failed: 0,
  };

  constructor(config: Partial<SessionOrchestratorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Runs a full strategy session
   *
   * @param sessionId - Session identifier
   * @param category - Product category
   * @param geo - Geographic target
   * @param packData - CISE pack data (pre-loaded)
   * @param personas - Target personas
   * @param adReception - Ad reception profile
   * @param onProgress - Optional progress callback
   * @returns Session execution result
   */
  async run(
    sessionId: string,
    category: string,
    geo: string,
    packData: CISEPackData,
    personas: PersonaConfig[],
    adReception: AdReceptionProfile,
    onProgress?: ProgressCallback
  ): Promise<SessionResult> {
    const startTime = Date.now();
    this.totalCost = 0;

    const notify = (stage: SessionStage, progress: number, message: string): void => {
      if (onProgress) {
        onProgress(stage, progress, message);
      }
    };

    try {
      // Stage 1: Initialize
      const initStart = Date.now();
      notify('initializing', 0, 'Starting strategy session...');
      this.stageTiming.initializing = Date.now() - initStart;

      // Stage 2: Extract themes
      const themesStart = Date.now();
      notify('extracting_themes', 10, 'Extracting themes from CISE data...');
      const themeExtractor = new ThemeExtractor();
      const themes = await themeExtractor.extract(packData);
      this.stageTiming.extracting_themes = Date.now() - themesStart;
      notify('extracting_themes', 20, `Extracted ${themes.length} themes`);

      // Stage 3: Generate angles
      const anglesStart = Date.now();
      notify('generating_angles', 25, 'Generating creative angles...');
      const angleGenerator = new AngleGenerator();
      const angles = await angleGenerator.generate(themes, personas, adReception, packData);
      this.stageTiming.generating_angles = Date.now() - anglesStart;
      notify('generating_angles', 35, `Generated ${angles.length} angles`);

      // Stage 4: Recommend formats
      const formatsStart = Date.now();
      notify('recommending_formats', 40, 'Recommending ad formats...');
      const formatRecommender = new FormatRecommender();
      const formats = formatRecommender.recommend(angles, adReception);
      this.stageTiming.recommending_formats = Date.now() - formatsStart;
      notify('recommending_formats', 45, `Recommended ${formats.length} format combinations`);

      // Stage 5: Build matrix
      const matrixStart = Date.now();
      notify('building_matrix', 50, 'Building strategy matrix...');
      const matrixBuilder = new StrategyMatrixBuilder();
      const session: StrategySession = {
        id: sessionId,
        brandId: '',
        type: 'full_strategy',
        status: 'generating',
        theme: undefined,
        anglesCount: angles.length,
        formats: [...new Set(formats.map((f) => f.format))],
        personasCount: personas.length,
        jurySize: personas.length,
        llmCostUsd: 0,
        createdAt: new Date().toISOString(),
        completedAt: undefined,
      };
      const matrix = matrixBuilder.build(session, themes, angles, formats, personas);
      const gatedCells = matrixBuilder.getGatedCells(matrix);
      this.stageTiming.building_matrix = Date.now() - matrixStart;
      notify('building_matrix', 55, `Built matrix with ${matrix.length} cells, ${gatedCells.length} passed gating`);

      // Stage 6: Predict
      const predictStart = Date.now();
      notify('predicting', 60, 'Running concept predictions...');
      const predictor = new ConceptPredictor({
        openaiApiKey: this.config.openaiApiKey,
        anthropicApiKey: this.config.anthropicApiKey,
        maxConcurrency: this.config.maxConcurrency,
      });

      const predictions: ConceptPrediction[] = [];
      const totalCells = gatedCells.length;
      let processed = 0;

      for (const cell of gatedCells) {
        // Convert TAFPCell to concept-predictor format
        const conceptCell = {
          id: cell.id,
          theme: cell.theme.name,
          angle: cell.angle.name,
          format: cell.format.type,
          personaType: cell.persona.nccs,
        };

        const persona = personas.find((p) => p.id === cell.persona.id);
        if (!persona) continue;

        const prediction = await predictor.predict(conceptCell, [persona], packData);
        predictions.push(prediction);

        processed++;
        const progress = 60 + Math.floor((processed / totalCells) * 20);
        notify('predicting', progress, `Predicted ${processed}/${totalCells} concepts`);
      }
      this.stageTiming.predicting = Date.now() - predictStart;

      // Stage 7: Gate
      const gateStart = Date.now();
      notify('gating', 85, 'Applying percentile gating...');
      const gate = new PercentileGate({
        producePercentile: this.config.producePercentile,
        revisePercentile: this.config.revisePercentile,
      });
      const gatedResults = gate.gate(predictions);
      this.stageTiming.gating = Date.now() - gateStart;
      notify('gating', 88, `Gated: ${gatedResults.produce.length} produce, ${gatedResults.revise.length} revise, ${gatedResults.kill.length} kill`);

      // Stage 8: Generate briefs
      const briefsStart = Date.now();
      notify('generating_briefs', 90, 'Generating creative briefs...');
      const briefGenerator = new BriefCardGenerator();
      const predictionMap = new Map<string, ConceptPrediction>();
      for (const pred of gatedResults.produce) {
        predictionMap.set(pred.cellId, pred);
      }

      // Get cells that passed gating for brief generation
      const briefCells = gatedCells.filter((c) => predictionMap.has(c.id));
      const briefCards = await briefGenerator.generateBatch(briefCells, predictionMap, packData);
      this.stageTiming.generating_briefs = Date.now() - briefsStart;
      notify('generating_briefs', 95, `Generated ${briefCards.length} creative briefs`);

      // Complete
      const duration = Date.now() - startTime;
      this.stageTiming.completed = Date.now();
      notify('completed', 100, `Session completed in ${(duration / 1000).toFixed(1)}s`);

      return {
        themes,
        angles,
        formats,
        matrix,
        predictions,
        gatedResults,
        briefCards,
        totalCost: this.totalCost,
        duration,
        sessionId,
        stageTiming: { ...this.stageTiming },
      };
    } catch (error) {
      this.stageTiming.failed = Date.now();
      notify('failed', 0, `Session failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw error;
    }
  }

  /**
   * Runs a lightweight session for angle testing only
   */
  async runAngleTest(
    sessionId: string,
    packData: CISEPackData,
    personas: PersonaConfig[],
    adReception: AdReceptionProfile,
    existingTheme?: Theme,
    onProgress?: ProgressCallback
  ): Promise<Pick<SessionResult, 'angles' | 'predictions' | 'gatedResults' | 'duration'>> {
    const startTime = Date.now();

    const notify = (stage: SessionStage, progress: number, message: string): void => {
      if (onProgress) {
        onProgress(stage, progress, message);
      }
    };

    // Extract themes if not provided
    let themes: Theme[];
    if (existingTheme) {
      themes = [existingTheme];
    } else {
      const themeExtractor = new ThemeExtractor({ maxThemes: 3 });
      themes = await themeExtractor.extract(packData);
    }

    // Generate angles
    notify('generating_angles', 20, 'Generating angles...');
    const angleGenerator = new AngleGenerator({ anglesPerTheme: 6 });
    const angles = await angleGenerator.generate(themes, personas, adReception, packData);

    // Quick prediction using first persona
    notify('predicting', 50, 'Running predictions...');
    const predictions: ConceptPrediction[] = [];
    const predictor = new ConceptPredictor({
      openaiApiKey: this.config.openaiApiKey,
      anthropicApiKey: this.config.anthropicApiKey,
    });

    for (const angle of angles) {
      const conceptCell = {
        id: `angle_test_${angle.id}`,
        theme: themes[0]?.name ?? 'Test Theme',
        angle: angle.name,
        format: 'short_video_15s',
        personaType: personas[0]?.personaJson.nccs ?? 'A2',
      };

      const prediction = await predictor.predict(conceptCell, personas.slice(0, 3), packData);
      predictions.push(prediction);
    }

    // Gate
    notify('gating', 80, 'Gating results...');
    const gate = new PercentileGate();
    const gatedResults = gate.gate(predictions);

    const duration = Date.now() - startTime;
    notify('completed', 100, 'Angle test completed');

    return {
      angles,
      predictions,
      gatedResults,
      duration,
    };
  }

  /**
   * Deducts credits for session execution
   */
  async deductCredits(
    creditService: CreditService,
    orgId: string
  ): Promise<boolean> {
    const cost = this.config.creditCost ?? 1;
    return creditService.deduct(orgId, cost);
  }

  /**
   * Gets current total cost
   */
  getTotalCost(): number {
    return this.totalCost;
  }

  /**
   * Updates configuration
   */
  configure(config: Partial<SessionOrchestratorConfig>): this {
    this.config = { ...this.config, ...config };
    return this;
  }
}

/**
 * Creates a session orchestrator with default configuration
 */
export function createOrchestrator(
  config?: Partial<SessionOrchestratorConfig>
): SessionOrchestrator {
  return new SessionOrchestrator(config);
}

/**
 * Quick session execution with defaults
 */
export async function runSession(
  sessionId: string,
  category: string,
  geo: string,
  packData: CISEPackData,
  personas: PersonaConfig[],
  adReception: AdReceptionProfile,
  config?: Partial<SessionOrchestratorConfig>,
  onProgress?: ProgressCallback
): Promise<SessionResult> {
  const orchestrator = new SessionOrchestrator(config);
  return orchestrator.run(sessionId, category, geo, packData, personas, adReception, onProgress);
}
