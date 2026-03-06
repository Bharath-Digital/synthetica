/**
 * Percentile Gate
 *
 * Applies percentile-based gating to concept predictions:
 * - Top 40% (>= 60th percentile) -> produce
 * - Middle 30% (30th-60th percentile) -> revise
 * - Bottom 30% (< 30th percentile) -> kill
 *
 * Also provides statistics for the prediction distribution.
 */

import type { ConceptPrediction } from './concept-predictor.js';

/**
 * Percentile threshold configuration
 */
export interface PercentileThresholds {
  /** Percentile above which concepts are marked for production (default: 60) */
  producePercentile: number;
  /** Percentile above which concepts are marked for revision (default: 30) */
  revisePercentile: number;
}

/**
 * Gated result with categorized predictions
 */
export interface GatedResult {
  /** Concepts ready for production (top tier) */
  produce: ConceptPrediction[];
  /** Concepts that need revision (middle tier) */
  revise: ConceptPrediction[];
  /** Concepts to kill (bottom tier) */
  kill: ConceptPrediction[];
  /** Statistics about the prediction distribution */
  statistics: PredictionStatistics;
}

/**
 * Statistics about the prediction distribution
 */
export interface PredictionStatistics {
  /** Total number of predictions */
  count: number;
  /** Mean composite score */
  mean: number;
  /** Median composite score */
  median: number;
  /** Standard deviation of composite scores */
  stdDev: number;
  /** Minimum composite score */
  min: number;
  /** Maximum composite score */
  max: number;
  /** Score at produce threshold percentile */
  produceThresholdScore: number;
  /** Score at revise threshold percentile */
  reviseThresholdScore: number;
  /** Distribution histogram (10 buckets of 10 points each) */
  histogram: HistogramBucket[];
  /** Percentage of predictions in each category */
  categoryDistribution: {
    produce: number;
    revise: number;
    kill: number;
  };
}

/**
 * Histogram bucket for score distribution
 */
export interface HistogramBucket {
  /** Lower bound of bucket (inclusive) */
  min: number;
  /** Upper bound of bucket (exclusive, except for last bucket) */
  max: number;
  /** Number of predictions in this bucket */
  count: number;
  /** Percentage of total predictions */
  percentage: number;
}

/** Default percentile thresholds */
const DEFAULT_THRESHOLDS: PercentileThresholds = {
  producePercentile: 60,
  revisePercentile: 30,
};

/**
 * PercentileGate categorizes predictions based on percentile ranking.
 *
 * @example
 * ```ts
 * const gate = new PercentileGate();
 *
 * const result = gate.gate(predictions);
 * console.log(result.produce.length); // Top 40%
 * console.log(result.revise.length); // Middle 30%
 * console.log(result.kill.length); // Bottom 30%
 * ```
 */
export class PercentileGate {
  private readonly thresholds: PercentileThresholds;

  constructor(thresholds?: Partial<PercentileThresholds>) {
    this.thresholds = {
      ...DEFAULT_THRESHOLDS,
      ...thresholds,
    };

    // Validate thresholds
    if (this.thresholds.producePercentile <= this.thresholds.revisePercentile) {
      throw new Error('producePercentile must be greater than revisePercentile');
    }
    if (this.thresholds.revisePercentile < 0 || this.thresholds.producePercentile > 100) {
      throw new Error('Percentile thresholds must be between 0 and 100');
    }
  }

  /**
   * Gates predictions into produce/revise/kill categories.
   *
   * @param predictions - Array of concept predictions to gate
   * @returns GatedResult with categorized predictions and statistics
   */
  gate(predictions: ConceptPrediction[]): GatedResult {
    if (predictions.length === 0) {
      return {
        produce: [],
        revise: [],
        kill: [],
        statistics: this.createEmptyStatistics(),
      };
    }

    // Sort by composite score descending
    const sorted = [...predictions].sort((a, b) => b.compositeScore - a.compositeScore);

    // Calculate percentile ranks
    const withRanks = this.assignPercentileRanks(sorted);

    // Calculate threshold scores
    const produceThresholdScore = this.getPercentileScore(sorted, this.thresholds.producePercentile);
    const reviseThresholdScore = this.getPercentileScore(sorted, this.thresholds.revisePercentile);

    // Categorize predictions
    const produce: ConceptPrediction[] = [];
    const revise: ConceptPrediction[] = [];
    const kill: ConceptPrediction[] = [];

    for (const prediction of withRanks) {
      if (prediction.percentileRank >= this.thresholds.producePercentile) {
        produce.push({ ...prediction, recommendation: 'produce' });
      } else if (prediction.percentileRank >= this.thresholds.revisePercentile) {
        revise.push({ ...prediction, recommendation: 'revise' });
      } else {
        kill.push({ ...prediction, recommendation: 'kill' });
      }
    }

    // Calculate statistics
    const statistics = this.calculateStatistics(
      withRanks,
      produceThresholdScore,
      reviseThresholdScore,
      produce.length,
      revise.length,
      kill.length
    );

    return {
      produce,
      revise,
      kill,
      statistics,
    };
  }

  /**
   * Assigns percentile ranks to sorted predictions.
   */
  private assignPercentileRanks(sortedPredictions: ConceptPrediction[]): ConceptPrediction[] {
    const n = sortedPredictions.length;

    return sortedPredictions.map((prediction, index) => {
      // Percentile rank: percentage of values below this one
      // Using: (n - rank) / n * 100 where rank is 1-based
      const rank = index + 1;
      const percentileRank = ((n - rank + 0.5) / n) * 100;

      return {
        ...prediction,
        percentileRank: Math.round(percentileRank * 10) / 10,
      };
    });
  }

  /**
   * Gets the score at a given percentile.
   */
  private getPercentileScore(sortedPredictions: ConceptPrediction[], percentile: number): number {
    if (sortedPredictions.length === 0) return 0;

    // Index for percentile (0-indexed)
    // For 60th percentile, we want the top 40%, so index = n * (1 - 0.6) = n * 0.4
    const index = Math.floor(sortedPredictions.length * (1 - percentile / 100));
    const clampedIndex = Math.min(index, sortedPredictions.length - 1);

    return sortedPredictions[clampedIndex]?.compositeScore ?? 0;
  }

  /**
   * Calculates distribution statistics.
   */
  private calculateStatistics(
    predictions: ConceptPrediction[],
    produceThresholdScore: number,
    reviseThresholdScore: number,
    produceCount: number,
    reviseCount: number,
    killCount: number
  ): PredictionStatistics {
    const scores = predictions.map((p) => p.compositeScore);
    const n = scores.length;

    if (n === 0) {
      return this.createEmptyStatistics();
    }

    // Mean
    const sum = scores.reduce((a, b) => a + b, 0);
    const mean = sum / n;

    // Median
    const sortedScores = [...scores].sort((a, b) => a - b);
    const median =
      n % 2 === 0
        ? ((sortedScores[n / 2 - 1] ?? 0) + (sortedScores[n / 2] ?? 0)) / 2
        : sortedScores[Math.floor(n / 2)] ?? 0;

    // Standard deviation
    const squaredDiffs = scores.map((s) => Math.pow(s - mean, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / (n > 1 ? n - 1 : 1);
    const stdDev = Math.sqrt(variance);

    // Min/Max
    const min = Math.min(...scores);
    const max = Math.max(...scores);

    // Histogram (10 buckets: 0-10, 10-20, ..., 90-100)
    const histogram = this.buildHistogram(scores);

    // Category distribution
    const categoryDistribution = {
      produce: Math.round((produceCount / n) * 100 * 10) / 10,
      revise: Math.round((reviseCount / n) * 100 * 10) / 10,
      kill: Math.round((killCount / n) * 100 * 10) / 10,
    };

    return {
      count: n,
      mean: Math.round(mean * 10) / 10,
      median: Math.round(median * 10) / 10,
      stdDev: Math.round(stdDev * 10) / 10,
      min: Math.round(min * 10) / 10,
      max: Math.round(max * 10) / 10,
      produceThresholdScore: Math.round(produceThresholdScore * 10) / 10,
      reviseThresholdScore: Math.round(reviseThresholdScore * 10) / 10,
      histogram,
      categoryDistribution,
    };
  }

  /**
   * Builds histogram of score distribution.
   */
  private buildHistogram(scores: number[]): HistogramBucket[] {
    const n = scores.length;
    const buckets: HistogramBucket[] = [];

    for (let i = 0; i < 10; i++) {
      const min = i * 10;
      const max = (i + 1) * 10;

      const count = scores.filter((s) => {
        if (i === 9) {
          // Last bucket includes 100
          return s >= min && s <= max;
        }
        return s >= min && s < max;
      }).length;

      buckets.push({
        min,
        max,
        count,
        percentage: n > 0 ? Math.round((count / n) * 100 * 10) / 10 : 0,
      });
    }

    return buckets;
  }

  /**
   * Creates empty statistics for no predictions.
   */
  private createEmptyStatistics(): PredictionStatistics {
    return {
      count: 0,
      mean: 0,
      median: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      produceThresholdScore: 0,
      reviseThresholdScore: 0,
      histogram: Array.from({ length: 10 }, (_, i) => ({
        min: i * 10,
        max: (i + 1) * 10,
        count: 0,
        percentage: 0,
      })),
      categoryDistribution: {
        produce: 0,
        revise: 0,
        kill: 0,
      },
    };
  }

  /**
   * Gets current threshold configuration.
   */
  getThresholds(): PercentileThresholds {
    return { ...this.thresholds };
  }
}

/**
 * Quick gating with default thresholds.
 */
export function gateByPercentile(
  predictions: ConceptPrediction[],
  thresholds?: Partial<PercentileThresholds>
): GatedResult {
  const gate = new PercentileGate(thresholds);
  return gate.gate(predictions);
}

/**
 * Calculates statistics for a set of predictions without gating.
 */
export function calculatePredictionStatistics(predictions: ConceptPrediction[]): PredictionStatistics {
  const gate = new PercentileGate();
  const result = gate.gate(predictions);
  return result.statistics;
}
