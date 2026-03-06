/**
 * Accuracy Tracker for Shadow Mode
 *
 * Tracks prediction accuracy using statistical measures including
 * Spearman rank correlation, Mean Absolute Error, and percentile accuracy.
 *
 * Target metrics:
 * - ρ ≥ 0.35 at launch
 * - ρ ≥ 0.50 at 90 days
 */

import type { ShadowPrediction } from './retroactive-predictor';
import type { AdFormat, MediaType } from './campaign-ingester';

/**
 * Breakdown of accuracy by dimension
 */
export interface AccuracyBreakdown {
  /** Accuracy by ad format */
  byFormat: Record<string, DimensionAccuracy>;
  /** Accuracy by theme */
  byTheme: Record<string, DimensionAccuracy>;
  /** Accuracy by persona */
  byPersona: Record<string, DimensionAccuracy>;
}

/**
 * Accuracy metrics for a specific dimension
 */
export interface DimensionAccuracy {
  /** Sample size for this dimension */
  sampleSize: number;
  /** Spearman correlation for this subset */
  spearmanRho: number;
  /** Mean absolute error for this subset */
  mae: number;
  /** Percentile accuracy for this subset */
  percentileAccuracy: number;
}

/**
 * Confidence interval
 */
export interface ConfidenceInterval {
  /** Lower bound */
  lower: number;
  /** Upper bound */
  upper: number;
  /** Confidence level (e.g., 0.95 for 95%) */
  level: number;
}

/**
 * Comprehensive accuracy report
 */
export interface AccuracyReport {
  /** Spearman rank correlation coefficient (-1 to 1) */
  spearmanRho: number;
  /** Mean Absolute Error on composite score */
  mae: number;
  /** Percentile accuracy: did top 40% predicted actually outperform? */
  percentileAccuracy: number;
  /** Number of predictions in the sample */
  sampleSize: number;
  /** Confidence interval for Spearman correlation */
  confidence: ConfidenceInterval;
  /** Breakdown by various dimensions */
  breakdown: AccuracyBreakdown;
  /** Whether launch target (ρ ≥ 0.35) is met */
  meetsLaunchTarget: boolean;
  /** Whether 90-day target (ρ ≥ 0.50) is met */
  meets90DayTarget: boolean;
  /** Timestamp of report generation */
  generatedAt: string;
  /** Detailed error distribution */
  errorDistribution: ErrorDistribution;
}

/**
 * Error distribution statistics
 */
export interface ErrorDistribution {
  /** Percentage of over-predictions */
  overPredictionRate: number;
  /** Percentage of under-predictions */
  underPredictionRate: number;
  /** Percentage of accurate predictions */
  accurateRate: number;
  /** Mean error for over-predictions */
  meanOverPredictionError: number;
  /** Mean error for under-predictions */
  meanUnderPredictionError: number;
}

/** Launch target for Spearman correlation */
const LAUNCH_TARGET_RHO = 0.35;

/** 90-day target for Spearman correlation */
const DAY_90_TARGET_RHO = 0.5;

/** Percentile threshold for top performer analysis */
const TOP_PERCENTILE_THRESHOLD = 0.4; // Top 40%

/**
 * Tracks and analyzes prediction accuracy
 */
export class AccuracyTracker {
  /**
   * Generate an accuracy report from shadow predictions
   *
   * @param predictions - Array of shadow predictions with actual performance
   * @returns Comprehensive accuracy report
   */
  track(predictions: ShadowPrediction[]): AccuracyReport {
    if (predictions.length < 2) {
      return this.createEmptyReport(predictions.length);
    }

    // Calculate Spearman rank correlation
    const spearmanRho = this.calculateSpearmanCorrelation(predictions);

    // Calculate Mean Absolute Error
    const mae = this.calculateMAE(predictions);

    // Calculate percentile accuracy
    const percentileAccuracy = this.calculatePercentileAccuracy(predictions);

    // Calculate confidence interval for Spearman
    const confidence = this.calculateConfidenceInterval(
      spearmanRho,
      predictions.length
    );

    // Calculate breakdown by dimensions
    const breakdown = this.calculateBreakdown(predictions);

    // Calculate error distribution
    const errorDistribution = this.calculateErrorDistribution(predictions);

    return {
      spearmanRho,
      mae,
      percentileAccuracy,
      sampleSize: predictions.length,
      confidence,
      breakdown,
      meetsLaunchTarget: spearmanRho >= LAUNCH_TARGET_RHO,
      meets90DayTarget: spearmanRho >= DAY_90_TARGET_RHO,
      generatedAt: new Date().toISOString(),
      errorDistribution,
    };
  }

  /**
   * Calculate Spearman rank correlation coefficient
   *
   * ρ = 1 - (6 * Σd²) / (n * (n² - 1))
   *
   * where d is the difference between ranks
   */
  private calculateSpearmanCorrelation(
    predictions: ShadowPrediction[]
  ): number {
    const n = predictions.length;

    if (n < 2) return 0;

    // Get predicted ranks (by composite score)
    const predictedRanks = this.assignRanks(
      predictions.map((p) => p.compositeScore ?? p.score)
    );

    // Get actual ranks (by actual performance - using normalized score)
    const actualScores = predictions.map(
      (p) =>
        // Combine actual metrics into a single score for ranking
        p.actualCTR * 0.3 +
        p.actualConversionRate * 0.4 +
        p.actualROAS * 0.3 / 10 // Normalize ROAS
    );
    const actualRanks = this.assignRanks(actualScores);

    // Calculate sum of squared rank differences
    let sumSquaredDiff = 0;
    for (let i = 0; i < n; i++) {
      const d = (predictedRanks[i] ?? 0) - (actualRanks[i] ?? 0);
      sumSquaredDiff += d * d;
    }

    // Spearman formula
    const rho = 1 - (6 * sumSquaredDiff) / (n * (n * n - 1));

    return Math.max(-1, Math.min(1, rho));
  }

  /**
   * Assign ranks to an array of values (handles ties)
   */
  private assignRanks(values: number[]): number[] {
    const indexed = values.map((value, index) => ({ value, index }));

    // Sort by value descending
    indexed.sort((a, b) => b.value - a.value);

    const ranks: number[] = new Array(values.length);
    let currentRank = 1;

    for (let i = 0; i < indexed.length; i++) {
      // Handle ties by averaging ranks
      let j = i;
      let sumRanks = 0;
      let tieCount = 0;

      while (j < indexed.length && indexed[j]?.value === indexed[i]?.value) {
        sumRanks += currentRank + tieCount;
        tieCount++;
        j++;
      }

      const avgRank = sumRanks / tieCount;

      for (let k = i; k < j; k++) {
        const item = indexed[k];
        if (item) {
          ranks[item.index] = avgRank;
        }
      }

      currentRank += tieCount;
      i = j - 1;
    }

    return ranks;
  }

  /**
   * Calculate Mean Absolute Error
   */
  private calculateMAE(predictions: ShadowPrediction[]): number {
    if (predictions.length === 0) return 0;

    const totalError = predictions.reduce(
      (sum, p) => sum + p.predictionError.compositeError,
      0
    );

    return totalError / predictions.length;
  }

  /**
   * Calculate percentile accuracy
   *
   * Measures: did top 40% predicted actually outperform bottom 60%?
   */
  private calculatePercentileAccuracy(
    predictions: ShadowPrediction[]
  ): number {
    if (predictions.length < 5) return 0;

    const n = predictions.length;
    const topN = Math.ceil(n * TOP_PERCENTILE_THRESHOLD);

    // Sort by predicted score (descending)
    const sortedByPredicted = [...predictions].sort(
      (a, b) => (b.compositeScore ?? b.score) - (a.compositeScore ?? a.score)
    );

    // Get top predicted
    const topPredicted = sortedByPredicted.slice(0, topN);
    const bottomPredicted = sortedByPredicted.slice(topN);

    // Calculate actual performance average for each group
    const getActualScore = (p: ShadowPrediction): number =>
      p.actualCTR * 0.3 +
      p.actualConversionRate * 0.4 +
      p.actualROAS * 0.3 / 10;

    const topActualAvg =
      topPredicted.reduce((sum, p) => sum + getActualScore(p), 0) / topN;

    const bottomActualAvg =
      bottomPredicted.reduce((sum, p) => sum + getActualScore(p), 0) /
      bottomPredicted.length;

    // Count how many top-predicted actually outperformed the bottom average
    const topPerformers = topPredicted.filter(
      (p) => getActualScore(p) > bottomActualAvg
    ).length;

    return topPerformers / topN;
  }

  /**
   * Calculate confidence interval for Spearman correlation
   *
   * Uses Fisher transformation for approximation
   */
  private calculateConfidenceInterval(
    rho: number,
    n: number
  ): ConfidenceInterval {
    // Fisher z-transformation
    const z = 0.5 * Math.log((1 + rho) / (1 - rho + 0.0001));

    // Standard error
    const se = 1 / Math.sqrt(n - 3);

    // 95% confidence interval (z = 1.96)
    const zCritical = 1.96;
    const zLower = z - zCritical * se;
    const zUpper = z + zCritical * se;

    // Transform back
    const lower = (Math.exp(2 * zLower) - 1) / (Math.exp(2 * zLower) + 1);
    const upper = (Math.exp(2 * zUpper) - 1) / (Math.exp(2 * zUpper) + 1);

    return {
      lower: Math.max(-1, lower),
      upper: Math.min(1, upper),
      level: 0.95,
    };
  }

  /**
   * Calculate accuracy breakdown by dimensions
   */
  private calculateBreakdown(
    predictions: ShadowPrediction[]
  ): AccuracyBreakdown {
    const byFormat: Record<string, ShadowPrediction[]> = {};
    const byTheme: Record<string, ShadowPrediction[]> = {};
    const byPersona: Record<string, ShadowPrediction[]> = {};

    // Group predictions
    for (const pred of predictions) {
      // By format
      const format = pred.format;
      if (!byFormat[format]) byFormat[format] = [];
      byFormat[format].push(pred);

      // By theme (extracted from angle)
      const theme = this.extractTheme(pred.angle);
      if (!byTheme[theme]) byTheme[theme] = [];
      byTheme[theme].push(pred);

      // By persona type
      const persona = pred.personaType;
      if (!byPersona[persona]) byPersona[persona] = [];
      byPersona[persona].push(pred);
    }

    return {
      byFormat: this.calculateDimensionAccuracies(byFormat),
      byTheme: this.calculateDimensionAccuracies(byTheme),
      byPersona: this.calculateDimensionAccuracies(byPersona),
    };
  }

  /**
   * Calculate accuracy for each dimension value
   */
  private calculateDimensionAccuracies(
    groups: Record<string, ShadowPrediction[]>
  ): Record<string, DimensionAccuracy> {
    const result: Record<string, DimensionAccuracy> = {};

    for (const [key, preds] of Object.entries(groups)) {
      if (preds.length < 2) {
        result[key] = {
          sampleSize: preds.length,
          spearmanRho: 0,
          mae: this.calculateMAE(preds),
          percentileAccuracy: 0,
        };
      } else {
        result[key] = {
          sampleSize: preds.length,
          spearmanRho: this.calculateSpearmanCorrelation(preds),
          mae: this.calculateMAE(preds),
          percentileAccuracy: this.calculatePercentileAccuracy(preds),
        };
      }
    }

    return result;
  }

  /**
   * Calculate error distribution statistics
   */
  private calculateErrorDistribution(
    predictions: ShadowPrediction[]
  ): ErrorDistribution {
    if (predictions.length === 0) {
      return {
        overPredictionRate: 0,
        underPredictionRate: 0,
        accurateRate: 0,
        meanOverPredictionError: 0,
        meanUnderPredictionError: 0,
      };
    }

    const overPredictions = predictions.filter(
      (p) => p.predictionError.direction === 'over'
    );
    const underPredictions = predictions.filter(
      (p) => p.predictionError.direction === 'under'
    );
    const accurate = predictions.filter(
      (p) => p.predictionError.direction === 'accurate'
    );

    const n = predictions.length;

    const meanOverError =
      overPredictions.length > 0
        ? overPredictions.reduce(
            (sum, p) => sum + p.predictionError.compositeError,
            0
          ) / overPredictions.length
        : 0;

    const meanUnderError =
      underPredictions.length > 0
        ? underPredictions.reduce(
            (sum, p) => sum + p.predictionError.compositeError,
            0
          ) / underPredictions.length
        : 0;

    return {
      overPredictionRate: overPredictions.length / n,
      underPredictionRate: underPredictions.length / n,
      accurateRate: accurate.length / n,
      meanOverPredictionError: meanOverError,
      meanUnderPredictionError: meanUnderError,
    };
  }

  /**
   * Extract theme from angle (simplified)
   */
  private extractTheme(angle: string): string {
    // Simple extraction - first few words
    const words = angle.split(/\s+/).slice(0, 3).join(' ');
    return words || 'unknown';
  }

  /**
   * Create empty report for insufficient data
   */
  private createEmptyReport(sampleSize: number): AccuracyReport {
    return {
      spearmanRho: 0,
      mae: 0,
      percentileAccuracy: 0,
      sampleSize,
      confidence: { lower: 0, upper: 0, level: 0.95 },
      breakdown: {
        byFormat: {},
        byTheme: {},
        byPersona: {},
      },
      meetsLaunchTarget: false,
      meets90DayTarget: false,
      generatedAt: new Date().toISOString(),
      errorDistribution: {
        overPredictionRate: 0,
        underPredictionRate: 0,
        accurateRate: 0,
        meanOverPredictionError: 0,
        meanUnderPredictionError: 0,
      },
    };
  }

  /**
   * Compare two accuracy reports to track improvement
   */
  compareReports(
    previous: AccuracyReport,
    current: AccuracyReport
  ): {
    rhoImprovement: number;
    maeImprovement: number;
    percentileImprovement: number;
    improved: boolean;
  } {
    const rhoImprovement = current.spearmanRho - previous.spearmanRho;
    const maeImprovement = previous.mae - current.mae; // Lower is better
    const percentileImprovement =
      current.percentileAccuracy - previous.percentileAccuracy;

    return {
      rhoImprovement,
      maeImprovement,
      percentileImprovement,
      improved: rhoImprovement > 0 && maeImprovement > 0,
    };
  }

  /**
   * Get recommendations based on accuracy report
   */
  getRecommendations(report: AccuracyReport): string[] {
    const recommendations: string[] = [];

    if (report.sampleSize < 50) {
      recommendations.push(
        `Increase sample size from ${report.sampleSize} to at least 50 for reliable statistics`
      );
    }

    if (!report.meetsLaunchTarget) {
      recommendations.push(
        `Spearman correlation (${report.spearmanRho.toFixed(3)}) below launch target (${LAUNCH_TARGET_RHO}). Consider persona calibration.`
      );
    }

    if (report.errorDistribution.overPredictionRate > 0.6) {
      recommendations.push(
        'Model tends to over-predict. Consider lowering composite score weights.'
      );
    }

    if (report.errorDistribution.underPredictionRate > 0.6) {
      recommendations.push(
        'Model tends to under-predict. Consider raising composite score weights.'
      );
    }

    // Check for weak dimensions
    for (const [format, accuracy] of Object.entries(report.breakdown.byFormat)) {
      if (accuracy.sampleSize >= 10 && accuracy.spearmanRho < 0.2) {
        recommendations.push(
          `Poor prediction accuracy for format "${format}". Consider format-specific calibration.`
        );
      }
    }

    for (const [persona, accuracy] of Object.entries(
      report.breakdown.byPersona
    )) {
      if (accuracy.sampleSize >= 10 && accuracy.spearmanRho < 0.2) {
        recommendations.push(
          `Poor prediction accuracy for persona "${persona}". Consider persona recalibration.`
        );
      }
    }

    return recommendations;
  }
}
