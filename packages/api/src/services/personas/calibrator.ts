/**
 * Persona Calibrator
 *
 * Calibrates persona accuracy based on campaign performance feedback.
 * Adjusts calibration scores for personas based on prediction accuracy,
 * prunes poorly performing personas, and maintains calibration history.
 */

import type { PersonaConfig } from '@synthetica/shared';

/**
 * Campaign result for calibration feedback
 */
export interface CampaignResult {
  /** Persona ID that made the prediction */
  personaId: string;
  /** Predicted performance score (0-1) */
  predicted: number;
  /** Actual performance score (0-1) */
  actual: number;
}

/**
 * Single calibration history entry
 */
export interface CalibrationHistoryEntry {
  /** Timestamp of calibration */
  timestamp: string;
  /** Prediction accuracy for this calibration (0-1) */
  accuracy: number;
  /** Calibration score after this adjustment */
  calibrationScoreAfter: number;
  /** Campaign or session ID that triggered this calibration */
  sourceId: string;
}

/**
 * Extended persona config with calibration history
 */
export interface CalibratedPersonaConfig extends PersonaConfig {
  /** History of calibration adjustments */
  calibrationHistory: CalibrationHistoryEntry[];
  /** Total number of predictions made */
  totalPredictions: number;
}

/**
 * Calibration statistics for a single persona
 */
export interface CalibrationStats {
  /** Persona ID */
  personaId: string;
  /** Average accuracy across all predictions */
  averageAccuracy: number;
  /** Current calibration score */
  calibrationScore: number;
  /** Total predictions made */
  totalPredictions: number;
  /** Whether persona was pruned */
  pruned: boolean;
  /** Reason for pruning if applicable */
  pruneReason: string | null;
}

/**
 * Calibration result summary
 */
export interface CalibrationResult {
  /** Updated personas (excluding pruned) */
  personas: CalibratedPersonaConfig[];
  /** Personas that were pruned */
  prunedPersonas: CalibratedPersonaConfig[];
  /** Statistics for each persona */
  stats: CalibrationStats[];
  /** Overall calibration summary */
  summary: {
    /** Total personas processed */
    totalProcessed: number;
    /** Number of personas pruned */
    prunedCount: number;
    /** Average accuracy across all personas */
    averageAccuracy: number;
    /** Timestamp of calibration */
    calibratedAt: string;
  };
}

/** Minimum calibration score before pruning */
const PRUNE_THRESHOLD = 0.2;

/** Minimum predictions required before pruning is considered */
const MIN_PREDICTIONS_FOR_PRUNE = 5;

/** Score adjustment factor for good predictions */
const POSITIVE_ADJUSTMENT_FACTOR = 0.05;

/** Score adjustment factor for poor predictions */
const NEGATIVE_ADJUSTMENT_FACTOR = 0.08;

/** Maximum calibration score */
const MAX_CALIBRATION_SCORE = 1.0;

/** Default initial calibration score */
const DEFAULT_INITIAL_SCORE = 0.5;

/**
 * PersonaCalibrator adjusts persona calibration scores based on prediction accuracy.
 *
 * @example
 * ```ts
 * const calibrator = new PersonaCalibrator();
 *
 * const results = calibrator.calibrate(personas, [
 *   { personaId: 'p1', predicted: 0.8, actual: 0.75 },
 *   { personaId: 'p2', predicted: 0.6, actual: 0.3 },
 * ]);
 *
 * console.log(results.summary.averageAccuracy);
 * console.log(results.prunedPersonas.length);
 * ```
 */
export class PersonaCalibrator {
  private readonly pruneThreshold: number;
  private readonly minPredictionsForPrune: number;

  /**
   * Creates a new PersonaCalibrator
   *
   * @param options - Configuration options
   */
  constructor(options?: {
    pruneThreshold?: number;
    minPredictionsForPrune?: number;
  }) {
    this.pruneThreshold = options?.pruneThreshold ?? PRUNE_THRESHOLD;
    this.minPredictionsForPrune = options?.minPredictionsForPrune ?? MIN_PREDICTIONS_FOR_PRUNE;
  }

  /**
   * Calibrates personas based on campaign results.
   *
   * - Calculates accuracy for each persona: |predicted - actual|
   * - Adjusts calibration scores: good predictors go up, bad go down
   * - Prunes personas with calibration_score < 0.2 after 5+ predictions
   * - Maintains calibration history for each persona
   *
   * @param personas - Array of persona configurations to calibrate
   * @param campaignResults - Array of campaign results with predictions and actuals
   * @param sourceId - Optional source identifier for history tracking
   * @returns CalibrationResult with updated personas and statistics
   */
  calibrate(
    personas: PersonaConfig[],
    campaignResults: CampaignResult[],
    sourceId?: string
  ): CalibrationResult {
    const timestamp = new Date().toISOString();
    const effectiveSourceId = sourceId ?? `calibration_${Date.now()}`;

    // Convert to calibrated config with history
    const calibratedPersonas: CalibratedPersonaConfig[] = personas.map((p) =>
      this.ensureCalibratedConfig(p)
    );

    // Group results by persona
    const resultsByPersona = this.groupResultsByPersona(campaignResults);

    // Calculate stats and update each persona
    const stats: CalibrationStats[] = [];
    const updatedPersonas: CalibratedPersonaConfig[] = [];
    const prunedPersonas: CalibratedPersonaConfig[] = [];

    for (const persona of calibratedPersonas) {
      const personaResults = resultsByPersona.get(persona.id) ?? [];

      if (personaResults.length === 0) {
        // No results for this persona, keep as-is
        updatedPersonas.push(persona);
        stats.push({
          personaId: persona.id,
          averageAccuracy: 0,
          calibrationScore: persona.calibrationScore ?? DEFAULT_INITIAL_SCORE,
          totalPredictions: persona.totalPredictions,
          pruned: false,
          pruneReason: null,
        });
        continue;
      }

      // Calculate accuracy for this batch
      const accuracies = personaResults.map((r) => this.calculateAccuracy(r.predicted, r.actual));
      const batchAccuracy = accuracies.reduce((sum, a) => sum + a, 0) / accuracies.length;

      // Update calibration score
      const currentScore = persona.calibrationScore ?? DEFAULT_INITIAL_SCORE;
      const newScore = this.adjustCalibrationScore(currentScore, batchAccuracy);

      // Update persona
      const updatedPersona: CalibratedPersonaConfig = {
        ...persona,
        calibrationScore: newScore,
        totalPredictions: persona.totalPredictions + personaResults.length,
        calibrationHistory: [
          ...persona.calibrationHistory,
          {
            timestamp,
            accuracy: batchAccuracy,
            calibrationScoreAfter: newScore,
            sourceId: effectiveSourceId,
          },
        ],
      };

      // Check for pruning
      const shouldPrune = this.shouldPrune(updatedPersona);

      if (shouldPrune) {
        prunedPersonas.push(updatedPersona);
        stats.push({
          personaId: persona.id,
          averageAccuracy: batchAccuracy,
          calibrationScore: newScore,
          totalPredictions: updatedPersona.totalPredictions,
          pruned: true,
          pruneReason: `Calibration score ${newScore.toFixed(3)} below threshold ${this.pruneThreshold} after ${updatedPersona.totalPredictions} predictions`,
        });
      } else {
        updatedPersonas.push(updatedPersona);
        stats.push({
          personaId: persona.id,
          averageAccuracy: batchAccuracy,
          calibrationScore: newScore,
          totalPredictions: updatedPersona.totalPredictions,
          pruned: false,
          pruneReason: null,
        });
      }
    }

    // Calculate overall summary
    const processedStats = stats.filter((s) => s.averageAccuracy > 0);
    const overallAccuracy =
      processedStats.length > 0
        ? processedStats.reduce((sum, s) => sum + s.averageAccuracy, 0) / processedStats.length
        : 0;

    return {
      personas: updatedPersonas,
      prunedPersonas,
      stats,
      summary: {
        totalProcessed: personas.length,
        prunedCount: prunedPersonas.length,
        averageAccuracy: Math.round(overallAccuracy * 1000) / 1000,
        calibratedAt: timestamp,
      },
    };
  }

  /**
   * Calculates prediction accuracy (1 - error)
   * Perfect prediction = 1.0, worst prediction = 0.0
   */
  private calculateAccuracy(predicted: number, actual: number): number {
    const error = Math.abs(predicted - actual);
    // Clamp error to [0, 1] range for accuracy calculation
    const clampedError = Math.min(Math.max(error, 0), 1);
    return 1 - clampedError;
  }

  /**
   * Adjusts calibration score based on prediction accuracy
   */
  private adjustCalibrationScore(currentScore: number, accuracy: number): number {
    // Accuracy > 0.7 is considered good, increases score
    // Accuracy < 0.5 is considered poor, decreases score
    // In between is neutral with slight adjustment

    let adjustment: number;

    if (accuracy >= 0.7) {
      // Good predictor - increase score
      adjustment = (accuracy - 0.7) * POSITIVE_ADJUSTMENT_FACTOR * 3 + POSITIVE_ADJUSTMENT_FACTOR;
    } else if (accuracy >= 0.5) {
      // Neutral - slight positive adjustment
      adjustment = (accuracy - 0.5) * POSITIVE_ADJUSTMENT_FACTOR;
    } else {
      // Poor predictor - decrease score
      adjustment = -(0.5 - accuracy) * NEGATIVE_ADJUSTMENT_FACTOR * 2;
    }

    const newScore = currentScore + adjustment;

    // Clamp to valid range
    return Math.max(0, Math.min(MAX_CALIBRATION_SCORE, newScore));
  }

  /**
   * Determines if a persona should be pruned
   */
  private shouldPrune(persona: CalibratedPersonaConfig): boolean {
    const score = persona.calibrationScore ?? DEFAULT_INITIAL_SCORE;
    const predictions = persona.totalPredictions;

    // Only prune if below threshold AND has enough predictions
    return score < this.pruneThreshold && predictions >= this.minPredictionsForPrune;
  }

  /**
   * Ensures persona has calibration tracking fields
   */
  private ensureCalibratedConfig(persona: PersonaConfig): CalibratedPersonaConfig {
    const calibrated = persona as Partial<CalibratedPersonaConfig>;

    return {
      ...persona,
      calibrationHistory: calibrated.calibrationHistory ?? [],
      totalPredictions: calibrated.totalPredictions ?? 0,
      calibrationScore: persona.calibrationScore ?? DEFAULT_INITIAL_SCORE,
    };
  }

  /**
   * Groups campaign results by persona ID
   */
  private groupResultsByPersona(results: CampaignResult[]): Map<string, CampaignResult[]> {
    const grouped = new Map<string, CampaignResult[]>();

    for (const result of results) {
      const existing = grouped.get(result.personaId) ?? [];
      existing.push(result);
      grouped.set(result.personaId, existing);
    }

    return grouped;
  }

  /**
   * Calculates overall accuracy for a persona across all calibration history
   */
  getOverallAccuracy(persona: CalibratedPersonaConfig): number {
    if (persona.calibrationHistory.length === 0) {
      return 0;
    }

    const totalAccuracy = persona.calibrationHistory.reduce(
      (sum, entry) => sum + entry.accuracy,
      0
    );

    return totalAccuracy / persona.calibrationHistory.length;
  }

  /**
   * Gets personas sorted by calibration score (highest first)
   */
  sortByCalibrationScore(personas: PersonaConfig[]): PersonaConfig[] {
    return [...personas].sort((a, b) => {
      const scoreA = a.calibrationScore ?? DEFAULT_INITIAL_SCORE;
      const scoreB = b.calibrationScore ?? DEFAULT_INITIAL_SCORE;
      return scoreB - scoreA;
    });
  }

  /**
   * Filters personas by minimum calibration score
   */
  filterByMinScore(personas: PersonaConfig[], minScore: number): PersonaConfig[] {
    return personas.filter((p) => (p.calibrationScore ?? DEFAULT_INITIAL_SCORE) >= minScore);
  }
}

/**
 * Creates a calibration-ready persona from base config
 *
 * @param persona - Base persona configuration
 * @returns Calibrated persona with history tracking
 */
export function createCalibratedPersona(persona: PersonaConfig): CalibratedPersonaConfig {
  return {
    ...persona,
    calibrationScore: persona.calibrationScore ?? DEFAULT_INITIAL_SCORE,
    calibrationHistory: [],
    totalPredictions: 0,
  };
}

/**
 * Calculates accuracy for a single prediction
 *
 * @param predicted - Predicted score (0-1)
 * @param actual - Actual score (0-1)
 * @returns Accuracy value (0-1), where 1 is perfect
 */
export function calculatePredictionAccuracy(predicted: number, actual: number): number {
  const error = Math.abs(predicted - actual);
  return Math.max(0, 1 - error);
}
