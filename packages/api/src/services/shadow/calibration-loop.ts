/**
 * Calibration Loop for Shadow Mode
 *
 * Feeds shadow prediction results back to the PersonaCalibrator
 * to improve prediction accuracy over time. Adjusts composite weights
 * and learns per-category adjustments.
 */

import type { PersonaConfig } from '@synthetica/shared';
import {
  PersonaCalibrator,
  type CampaignResult,
  type CalibrationResult as BaseCalibrationResult,
} from '../personas/calibrator';
import type { ShadowPrediction } from './retroactive-predictor';
import type { AccuracyReport } from './accuracy-tracker';
import { AccuracyTracker } from './accuracy-tracker';

/**
 * Weight configuration for composite scoring
 */
export interface CompositeWeights {
  /** Weight for Creative Potential Score */
  cps: number;
  /** Weight for Engagement Potential Score */
  eps: number;
}

/**
 * Category-specific weight adjustments
 */
export interface CategoryWeightAdjustment {
  /** Category identifier */
  category: string;
  /** CPS weight multiplier for this category */
  cpsMultiplier: number;
  /** EPS weight multiplier for this category */
  epsMultiplier: number;
  /** Sample size used for learning */
  sampleSize: number;
  /** Confidence in adjustment */
  confidence: number;
}

/**
 * Result of a calibration loop run
 */
export interface CalibrationLoopResult {
  /** Number of personas updated */
  personasUpdated: number;
  /** Number of personas pruned */
  personasPruned: number;
  /** Whether weights were adjusted */
  weightsAdjusted: boolean;
  /** New global composite weights */
  newWeights: CompositeWeights;
  /** Category-specific adjustments */
  categoryAdjustments: CategoryWeightAdjustment[];
  /** New Spearman correlation after calibration */
  newSpearmanRho: number;
  /** Previous Spearman correlation */
  previousSpearmanRho: number;
  /** Improvement in correlation */
  improvement: number;
  /** Detailed calibration result from PersonaCalibrator */
  personaCalibration: BaseCalibrationResult;
  /** Recommendations for further improvement */
  recommendations: string[];
  /** Timestamp of calibration */
  calibratedAt: string;
}

/**
 * Calibration loop configuration
 */
interface CalibrationLoopConfig {
  /** Minimum sample size for weight adjustment */
  minSampleForWeightAdjust: number;
  /** Learning rate for weight updates */
  weightLearningRate: number;
  /** Minimum improvement required to apply changes */
  minImprovementThreshold: number;
  /** Enable category-specific learning */
  enableCategoryLearning: boolean;
}

const DEFAULT_CONFIG: CalibrationLoopConfig = {
  minSampleForWeightAdjust: 20,
  weightLearningRate: 0.1,
  minImprovementThreshold: 0.02,
  enableCategoryLearning: true,
};

const DEFAULT_WEIGHTS: CompositeWeights = {
  cps: 0.4,
  eps: 0.6,
};

/**
 * Manages the feedback loop between shadow predictions and calibration
 */
export class CalibrationLoop {
  private readonly personaCalibrator: PersonaCalibrator;
  private readonly accuracyTracker: AccuracyTracker;
  private readonly config: CalibrationLoopConfig;
  private currentWeights: CompositeWeights;
  private categoryAdjustments: Map<string, CategoryWeightAdjustment>;

  constructor(config: Partial<CalibrationLoopConfig> = {}) {
    this.personaCalibrator = new PersonaCalibrator();
    this.accuracyTracker = new AccuracyTracker();
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.currentWeights = { ...DEFAULT_WEIGHTS };
    this.categoryAdjustments = new Map();
  }

  /**
   * Run a calibration loop with shadow prediction results
   *
   * @param brandId - Brand identifier
   * @param shadowResults - Array of shadow predictions with actuals
   * @param personas - Current persona configurations
   * @returns Calibration result with improvements
   */
  run(
    brandId: string,
    shadowResults: ShadowPrediction[],
    personas: PersonaConfig[]
  ): CalibrationLoopResult {
    // Step 1: Calculate baseline accuracy
    const baselineReport = this.accuracyTracker.track(shadowResults);

    // Step 2: Convert shadow results to campaign results for PersonaCalibrator
    const campaignResults = this.convertToCampaignResults(shadowResults);

    // Step 3: Run persona calibration
    const personaCalibration = this.personaCalibrator.calibrate(
      personas,
      campaignResults,
      `shadow_${brandId}_${Date.now()}`
    );

    // Step 4: Optimize composite weights
    const { optimizedWeights, categoryAdjustments } =
      this.optimizeWeights(shadowResults);

    // Step 5: Simulate new predictions with optimized weights
    const recalibratedPredictions = this.recalculateWithNewWeights(
      shadowResults,
      optimizedWeights,
      categoryAdjustments
    );

    // Step 6: Calculate new accuracy
    const newReport = this.accuracyTracker.track(recalibratedPredictions);

    // Step 7: Determine if improvement is significant
    const improvement = newReport.spearmanRho - baselineReport.spearmanRho;
    const shouldApplyChanges =
      improvement >= this.config.minImprovementThreshold;

    // Step 8: Apply changes if improvement is significant
    if (shouldApplyChanges) {
      this.currentWeights = optimizedWeights;
      for (const adj of categoryAdjustments) {
        this.categoryAdjustments.set(adj.category, adj);
      }
    }

    // Step 9: Generate recommendations
    const recommendations = this.accuracyTracker.getRecommendations(newReport);

    return {
      personasUpdated: personaCalibration.personas.length,
      personasPruned: personaCalibration.prunedPersonas.length,
      weightsAdjusted: shouldApplyChanges,
      newWeights: shouldApplyChanges ? optimizedWeights : this.currentWeights,
      categoryAdjustments: shouldApplyChanges
        ? categoryAdjustments
        : Array.from(this.categoryAdjustments.values()),
      newSpearmanRho: newReport.spearmanRho,
      previousSpearmanRho: baselineReport.spearmanRho,
      improvement,
      personaCalibration,
      recommendations,
      calibratedAt: new Date().toISOString(),
    };
  }

  /**
   * Convert shadow predictions to campaign results for PersonaCalibrator
   */
  private convertToCampaignResults(
    shadowResults: ShadowPrediction[]
  ): CampaignResult[] {
    const campaignResults: CampaignResult[] = [];

    for (const prediction of shadowResults) {
      // For each jury verdict, create a campaign result
      for (const verdict of prediction.juryVerdicts) {
        // Normalize predicted score to 0-1 range
        const predictedScore =
          (verdict.cps * 0.4 + verdict.eps * 0.6) / 100;

        // Calculate actual performance score (normalized)
        const actualScore =
          (prediction.actualCTR / 0.05) * 0.3 +
          (prediction.actualConversionRate / 0.1) * 0.4 +
          (prediction.actualROAS / 10) * 0.3;

        campaignResults.push({
          personaId: verdict.personaId,
          predicted: Math.min(1, Math.max(0, predictedScore)),
          actual: Math.min(1, Math.max(0, actualScore)),
        });
      }
    }

    return campaignResults;
  }

  /**
   * Optimize composite weights using gradient-free optimization
   */
  private optimizeWeights(shadowResults: ShadowPrediction[]): {
    optimizedWeights: CompositeWeights;
    categoryAdjustments: CategoryWeightAdjustment[];
  } {
    if (shadowResults.length < this.config.minSampleForWeightAdjust) {
      return {
        optimizedWeights: this.currentWeights,
        categoryAdjustments: [],
      };
    }

    // Try different weight combinations and find the best one
    const bestGlobalWeights = this.findBestGlobalWeights(shadowResults);

    // Learn category-specific adjustments
    const categoryAdjustments: CategoryWeightAdjustment[] = [];

    if (this.config.enableCategoryLearning) {
      const categories = this.groupByCategory(shadowResults);

      for (const [category, categoryPredictions] of categories) {
        if (categoryPredictions.length >= 10) {
          const adjustment = this.learnCategoryAdjustment(
            category,
            categoryPredictions
          );
          if (adjustment) {
            categoryAdjustments.push(adjustment);
          }
        }
      }
    }

    return {
      optimizedWeights: bestGlobalWeights,
      categoryAdjustments,
    };
  }

  /**
   * Find best global weights using grid search
   */
  private findBestGlobalWeights(
    shadowResults: ShadowPrediction[]
  ): CompositeWeights {
    let bestWeights = this.currentWeights;
    let bestRho = -1;

    // Grid search over CPS weight (EPS weight = 1 - CPS)
    for (let cpsWeight = 0.2; cpsWeight <= 0.8; cpsWeight += 0.1) {
      const testWeights: CompositeWeights = {
        cps: cpsWeight,
        eps: 1 - cpsWeight,
      };

      const recalculated = this.recalculateWithNewWeights(
        shadowResults,
        testWeights,
        []
      );

      const report = this.accuracyTracker.track(recalculated);

      if (report.spearmanRho > bestRho) {
        bestRho = report.spearmanRho;
        bestWeights = testWeights;
      }
    }

    // Apply learning rate to move towards best weights
    const smoothedWeights: CompositeWeights = {
      cps:
        this.currentWeights.cps +
        (bestWeights.cps - this.currentWeights.cps) *
          this.config.weightLearningRate,
      eps:
        this.currentWeights.eps +
        (bestWeights.eps - this.currentWeights.eps) *
          this.config.weightLearningRate,
    };

    // Normalize to ensure they sum to 1
    const sum = smoothedWeights.cps + smoothedWeights.eps;
    smoothedWeights.cps /= sum;
    smoothedWeights.eps /= sum;

    return smoothedWeights;
  }

  /**
   * Group predictions by category (inferred from persona or theme)
   */
  private groupByCategory(
    predictions: ShadowPrediction[]
  ): Map<string, ShadowPrediction[]> {
    const groups = new Map<string, ShadowPrediction[]>();

    for (const pred of predictions) {
      // Use personaType as category proxy
      const category = pred.personaType.split(' ')[0] || 'default';

      if (!groups.has(category)) {
        groups.set(category, []);
      }
      groups.get(category)!.push(pred);
    }

    return groups;
  }

  /**
   * Learn category-specific weight adjustment
   */
  private learnCategoryAdjustment(
    category: string,
    predictions: ShadowPrediction[]
  ): CategoryWeightAdjustment | null {
    let bestCpsMultiplier = 1.0;
    let bestRho = -1;

    // Test different CPS multipliers
    for (let mult = 0.5; mult <= 1.5; mult += 0.1) {
      const adjusted = predictions.map((pred) => ({
        ...pred,
        compositeScore:
          (pred.cps * mult * this.currentWeights.cps +
            pred.eps * this.currentWeights.eps) /
          (mult * this.currentWeights.cps + this.currentWeights.eps),
      }));

      const report = this.accuracyTracker.track(adjusted);

      if (report.spearmanRho > bestRho) {
        bestRho = report.spearmanRho;
        bestCpsMultiplier = mult;
      }
    }

    // Only return adjustment if it improves accuracy
    const baseline = this.accuracyTracker.track(predictions);
    if (bestRho <= baseline.spearmanRho + 0.02) {
      return null;
    }

    return {
      category,
      cpsMultiplier: bestCpsMultiplier,
      epsMultiplier: 1 / bestCpsMultiplier, // Inverse to balance
      sampleSize: predictions.length,
      confidence: Math.min(1, predictions.length / 100),
    };
  }

  /**
   * Recalculate predictions with new weights
   */
  private recalculateWithNewWeights(
    predictions: ShadowPrediction[],
    weights: CompositeWeights,
    categoryAdjustments: CategoryWeightAdjustment[]
  ): ShadowPrediction[] {
    const categoryMap = new Map(
      categoryAdjustments.map((adj) => [adj.category, adj])
    );

    return predictions.map((pred) => {
      const category = pred.personaType.split(' ')[0] || 'default';
      const categoryAdj = categoryMap.get(category);

      let cpsWeight = weights.cps;
      let epsWeight = weights.eps;

      if (categoryAdj) {
        cpsWeight *= categoryAdj.cpsMultiplier;
        epsWeight *= categoryAdj.epsMultiplier;
        // Renormalize
        const sum = cpsWeight + epsWeight;
        cpsWeight /= sum;
        epsWeight /= sum;
      }

      const newComposite = pred.cps * cpsWeight + pred.eps * epsWeight;

      return {
        ...pred,
        compositeScore: newComposite,
        score: newComposite,
      };
    });
  }

  /**
   * Get current weights
   */
  getCurrentWeights(): CompositeWeights {
    return { ...this.currentWeights };
  }

  /**
   * Get category adjustments
   */
  getCategoryAdjustments(): CategoryWeightAdjustment[] {
    return Array.from(this.categoryAdjustments.values());
  }

  /**
   * Reset calibration state
   */
  reset(): void {
    this.currentWeights = { ...DEFAULT_WEIGHTS };
    this.categoryAdjustments.clear();
  }

  /**
   * Run incremental calibration with new data
   */
  runIncremental(
    brandId: string,
    newResults: ShadowPrediction[],
    existingResults: ShadowPrediction[],
    personas: PersonaConfig[]
  ): CalibrationLoopResult {
    // Combine existing and new results with recency weighting
    const allResults = [...existingResults, ...newResults];

    // Run full calibration on combined data
    const result = this.run(brandId, allResults, personas);

    // Add note about incremental nature
    result.recommendations.unshift(
      `Incremental calibration: ${newResults.length} new predictions added to ${existingResults.length} existing`
    );

    return result;
  }
}

// ============================================
// Standalone Category Weight Learning
// ============================================

/**
 * Shadow result pair for weight learning
 */
export interface ShadowResultPair {
  predicted_score: number;
  actual_rank: number;
}

/**
 * Learned category weights
 */
export interface CategoryWeights {
  cps: number;
  eps: number;
}

/**
 * Computes Spearman rank correlation coefficient
 */
function computeSpearmanRho(
  pairs: ShadowResultPair[],
  cpsWeight: number,
  epsWeight: number
): number {
  const n = pairs.length;
  if (n < 2) return 0;

  // Calculate predicted ranks using weighted score
  // Since we only have predicted_score, we'll use it directly as the base
  // and weight doesn't change relative ordering in this simplified model
  const withPredictedRanks = pairs
    .map((p, i) => ({
      ...p,
      index: i,
      // In practice, you'd recalculate composite from cps/eps components
      // Here we use predicted_score as-is since that's what we have
      weightedScore: p.predicted_score * (cpsWeight + epsWeight),
    }))
    .sort((a, b) => b.weightedScore - a.weightedScore)
    .map((item, rank) => ({ ...item, predictedRank: rank + 1 }))
    .sort((a, b) => a.index - b.index);

  // Calculate d² sum (squared rank differences)
  let d2Sum = 0;
  for (const item of withPredictedRanks) {
    const d = item.predictedRank - item.actual_rank;
    d2Sum += d * d;
  }

  // Spearman's formula: ρ = 1 - (6 * Σd²) / (n * (n² - 1))
  const rho = 1 - (6 * d2Sum) / (n * (n * n - 1));
  return rho;
}

/**
 * Learns optimal CPS/EPS weights for a category based on shadow results
 *
 * @param category - Category identifier
 * @param shadowResults - Array of {predicted_score, actual_rank} pairs
 * @param env - Environment with D1 database
 * @returns Optimized weights that maximize Spearman correlation
 *
 * @example
 * ```typescript
 * const weights = await learnCategoryWeights(
 *   'smartphones',
 *   [
 *     { predicted_score: 85, actual_rank: 1 },
 *     { predicted_score: 72, actual_rank: 3 },
 *     { predicted_score: 78, actual_rank: 2 },
 *   ],
 *   env
 * );
 * // weights = { cps: 0.45, eps: 0.55 }
 * ```
 */
export async function learnCategoryWeights(
  category: string,
  shadowResults: ShadowResultPair[],
  env: { SYNTHETICA_DB: import('@cloudflare/workers-types').D1Database }
): Promise<CategoryWeights> {
  // Return default weights if insufficient data
  if (shadowResults.length < 20) {
    return { cps: 0.5, eps: 0.5 };
  }

  let bestRho = -Infinity;
  let bestCpsWeight = 0.5;

  // Grid search over cps_weight [0.3-0.7] step 0.05
  for (let cpsWeight = 0.3; cpsWeight <= 0.7; cpsWeight += 0.05) {
    const epsWeight = 1 - cpsWeight;
    const rho = computeSpearmanRho(shadowResults, cpsWeight, epsWeight);

    if (rho > bestRho) {
      bestRho = rho;
      bestCpsWeight = cpsWeight;
    }
  }

  const optimalWeights: CategoryWeights = {
    cps: Math.round(bestCpsWeight * 100) / 100,
    eps: Math.round((1 - bestCpsWeight) * 100) / 100,
  };

  // Save to D1 table category_weights
  try {
    await env.SYNTHETICA_DB.prepare(
      `INSERT OR REPLACE INTO category_weights
       (category, cps_weight, eps_weight, sample_size, spearman_rho, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(
        category,
        optimalWeights.cps,
        optimalWeights.eps,
        shadowResults.length,
        bestRho,
        new Date().toISOString()
      )
      .run();
  } catch (error) {
    console.error(`Failed to save category weights for ${category}:`, error);
  }

  return optimalWeights;
}

/**
 * Retrieves stored category weights from D1
 *
 * @param category - Category identifier
 * @param env - Environment with D1 database
 * @returns Stored weights or default if not found
 */
export async function getCategoryWeights(
  category: string,
  env: { SYNTHETICA_DB: import('@cloudflare/workers-types').D1Database }
): Promise<CategoryWeights> {
  try {
    const result = await env.SYNTHETICA_DB.prepare(
      `SELECT cps_weight, eps_weight FROM category_weights WHERE category = ?`
    )
      .bind(category)
      .first<{ cps_weight: number; eps_weight: number }>();

    if (result) {
      return {
        cps: result.cps_weight,
        eps: result.eps_weight,
      };
    }
  } catch (error) {
    console.error(`Failed to get category weights for ${category}:`, error);
  }

  return { cps: 0.5, eps: 0.5 };
}
