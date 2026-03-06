/**
 * Format Recommender
 *
 * Recommends optimal ad formats for angles based on trust hierarchy,
 * fatigue data, and optional budget constraints.
 */

import type { Angle } from './angle-generator.js';
import type { AdReceptionProfile, FormatPreference } from '../cise/ad-reception/analyzer.js';

/** Supported ad format types */
export type AdFormat =
  | 'short_video_15s'
  | 'short_video_30s'
  | 'long_video_60s'
  | 'static_single'
  | 'carousel'
  | 'ugc_style'
  | 'influencer_collab'
  | 'meme_format';

/** Format recommendation for an angle */
export interface FormatRecommendation {
  /** Associated angle ID */
  angleId: string;
  /** Recommended format */
  format: AdFormat;
  /** Rationale for this recommendation */
  rationale: string;
  /** Estimated CPM in INR */
  estimatedCPM: number;
  /** Trust score: 0-1 */
  trustScore: number;
  /** Fatigue risk: 0-1 */
  fatigueRisk: number;
  /** Budget efficiency score: 0-1 */
  budgetEfficiency: number;
}

/** Configuration for format recommendation */
export interface FormatRecommenderConfig {
  /** Maximum recommendations per angle */
  maxRecommendationsPerAngle: number;
  /** Minimum trust score threshold */
  minTrustScore: number;
  /** Maximum fatigue risk threshold */
  maxFatigueRisk: number;
}

const DEFAULT_CONFIG: FormatRecommenderConfig = {
  maxRecommendationsPerAngle: 3,
  minTrustScore: 0.3,
  maxFatigueRisk: 0.8,
};

/** Base CPM estimates by format (INR) */
const BASE_CPM: Record<AdFormat, number> = {
  short_video_15s: 45,
  short_video_30s: 65,
  long_video_60s: 95,
  static_single: 25,
  carousel: 35,
  ugc_style: 40,
  influencer_collab: 150,
  meme_format: 30,
};

/** Format to ad reception format mapping */
const FORMAT_MAPPING: Record<AdFormat, string[]> = {
  short_video_15s: ['video_short', 'reel', 'story'],
  short_video_30s: ['video_short', 'video_long'],
  long_video_60s: ['video_long', 'commercial'],
  static_single: ['static', 'image', 'display'],
  carousel: ['carousel', 'swipe', 'multiple'],
  ugc_style: ['ugc', 'testimonial', 'real people'],
  influencer_collab: ['influencer', 'creator', 'collab'],
  meme_format: ['meme', 'humor', 'relatable'],
};

/** Format suitability by tone */
const TONE_FORMAT_AFFINITY: Record<string, AdFormat[]> = {
  aspirational: ['long_video_60s', 'short_video_30s', 'influencer_collab'],
  empathetic: ['ugc_style', 'short_video_30s', 'carousel'],
  humorous: ['meme_format', 'short_video_15s', 'ugc_style'],
  educational: ['carousel', 'long_video_60s', 'short_video_30s'],
  urgent: ['short_video_15s', 'static_single', 'carousel'],
  nostalgic: ['long_video_60s', 'carousel', 'static_single'],
  rebellious: ['meme_format', 'short_video_15s', 'ugc_style'],
  premium: ['long_video_60s', 'short_video_30s', 'carousel'],
  value_focused: ['static_single', 'carousel', 'short_video_15s'],
  family_oriented: ['short_video_30s', 'carousel', 'ugc_style'],
  youth_centric: ['short_video_15s', 'meme_format', 'ugc_style'],
};

/**
 * Gets trust score for a format from ad reception data
 */
function getFormatTrustScore(
  format: AdFormat,
  formatPreferences: FormatPreference[]
): number {
  const mappedFormats = FORMAT_MAPPING[format];
  let totalTrust = 0;
  let matchCount = 0;

  for (const pref of formatPreferences) {
    if (mappedFormats.some((f) => pref.format.includes(f))) {
      totalTrust += pref.trustScore;
      matchCount++;
    }
  }

  return matchCount > 0 ? totalTrust / matchCount : 0.5;
}

/**
 * Gets fatigue risk for a format from ad reception data
 */
function getFormatFatigueRisk(
  format: AdFormat,
  formatPreferences: FormatPreference[]
): number {
  const mappedFormats = FORMAT_MAPPING[format];
  let totalFatigue = 0;
  let matchCount = 0;

  for (const pref of formatPreferences) {
    if (mappedFormats.some((f) => pref.format.includes(f))) {
      totalFatigue += pref.fatigueScore;
      matchCount++;
    }
  }

  return matchCount > 0 ? totalFatigue / matchCount : 0.3;
}

/**
 * Calculates budget efficiency score
 */
function calculateBudgetEfficiency(
  format: AdFormat,
  trustScore: number,
  budget?: number
): number {
  const cpm = BASE_CPM[format];

  // Base efficiency from trust per cost
  const trustPerCost = trustScore / (cpm / 100);

  // Normalize to 0-1
  let efficiency = Math.min(trustPerCost / 2, 1);

  // Apply budget constraint if provided
  if (budget !== undefined) {
    // Penalize expensive formats for small budgets
    const budgetRatio = budget / (cpm * 1000);
    if (budgetRatio < 1) {
      efficiency *= budgetRatio;
    }
  }

  return Math.round(efficiency * 100) / 100;
}

/**
 * Generates rationale for a format recommendation
 */
function generateRationale(
  format: AdFormat,
  angle: Angle,
  trustScore: number,
  fatigueRisk: number
): string {
  const formatLabels: Record<AdFormat, string> = {
    short_video_15s: '15-second video',
    short_video_30s: '30-second video',
    long_video_60s: '60-second video',
    static_single: 'static image',
    carousel: 'carousel',
    ugc_style: 'UGC-style',
    influencer_collab: 'influencer collaboration',
    meme_format: 'meme format',
  };

  const toneMatch = TONE_FORMAT_AFFINITY[angle.tone]?.includes(format)
    ? `aligns well with the ${angle.tone} tone`
    : 'can work with diverse tones';

  const trustLevel =
    trustScore > 0.7 ? 'high trust' : trustScore > 0.4 ? 'moderate trust' : 'emerging trust';

  const fatigueLevel =
    fatigueRisk > 0.6 ? 'some fatigue risk' : fatigueRisk > 0.3 ? 'low fatigue' : 'minimal fatigue';

  return `${formatLabels[format]} ${toneMatch}, with ${trustLevel} and ${fatigueLevel} in target audience.`;
}

/**
 * Format Recommender
 *
 * Recommends optimal ad formats based on angle tone,
 * trust hierarchy, and fatigue signals.
 *
 * @example
 * ```ts
 * const recommender = new FormatRecommender();
 * const recommendations = recommender.recommend(angles, adReception, 50000);
 *
 * // Group by angle
 * const byAngle = Map.groupBy(recommendations, r => r.angleId);
 * ```
 */
export class FormatRecommender {
  private config: FormatRecommenderConfig;

  /**
   * Creates a new FormatRecommender instance
   *
   * @param config - Configuration options
   */
  constructor(config: Partial<FormatRecommenderConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Recommends formats for angles
   *
   * @param angles - Angles to recommend formats for
   * @param adReception - Ad reception profile
   * @param budget - Optional budget constraint in INR
   * @returns Array of format recommendations
   */
  recommend(
    angles: Angle[],
    adReception: AdReceptionProfile,
    budget?: number
  ): FormatRecommendation[] {
    const recommendations: FormatRecommendation[] = [];

    for (const angle of angles) {
      const angleRecommendations = this.recommendForAngle(angle, adReception, budget);
      recommendations.push(...angleRecommendations);
    }

    // Sort by composite score (trust - fatigue + efficiency)
    recommendations.sort((a, b) => {
      const scoreA = a.trustScore - a.fatigueRisk + a.budgetEfficiency;
      const scoreB = b.trustScore - b.fatigueRisk + b.budgetEfficiency;
      return scoreB - scoreA;
    });

    return recommendations;
  }

  /**
   * Recommends formats for a single angle
   */
  private recommendForAngle(
    angle: Angle,
    adReception: AdReceptionProfile,
    budget?: number
  ): FormatRecommendation[] {
    const recommendations: FormatRecommendation[] = [];

    // Get formats with affinity for this tone
    const affinityFormats = TONE_FORMAT_AFFINITY[angle.tone] ?? [
      'short_video_15s',
      'carousel',
      'static_single',
    ];

    // Score all formats
    const allFormats: AdFormat[] = [
      'short_video_15s',
      'short_video_30s',
      'long_video_60s',
      'static_single',
      'carousel',
      'ugc_style',
      'influencer_collab',
      'meme_format',
    ];

    const scoredFormats: Array<{
      format: AdFormat;
      trustScore: number;
      fatigueRisk: number;
      budgetEfficiency: number;
      affinityBonus: number;
    }> = [];

    for (const format of allFormats) {
      const trustScore = getFormatTrustScore(format, adReception.formatPreferences);
      const fatigueRisk = getFormatFatigueRisk(format, adReception.formatPreferences);

      // Skip if below trust threshold or above fatigue threshold
      if (trustScore < this.config.minTrustScore) continue;
      if (fatigueRisk > this.config.maxFatigueRisk) continue;

      const budgetEfficiency = calculateBudgetEfficiency(format, trustScore, budget);
      const affinityBonus = affinityFormats.includes(format) ? 0.2 : 0;

      scoredFormats.push({
        format,
        trustScore,
        fatigueRisk,
        budgetEfficiency,
        affinityBonus,
      });
    }

    // Sort by composite score
    scoredFormats.sort((a, b) => {
      const scoreA = a.trustScore - a.fatigueRisk + a.budgetEfficiency + a.affinityBonus;
      const scoreB = b.trustScore - b.fatigueRisk + b.budgetEfficiency + b.affinityBonus;
      return scoreB - scoreA;
    });

    // Take top recommendations
    const topFormats = scoredFormats.slice(0, this.config.maxRecommendationsPerAngle);

    for (const scored of topFormats) {
      recommendations.push({
        angleId: angle.id,
        format: scored.format,
        rationale: generateRationale(
          scored.format,
          angle,
          scored.trustScore,
          scored.fatigueRisk
        ),
        estimatedCPM: BASE_CPM[scored.format],
        trustScore: Math.round(scored.trustScore * 100) / 100,
        fatigueRisk: Math.round(scored.fatigueRisk * 100) / 100,
        budgetEfficiency: scored.budgetEfficiency,
      });
    }

    return recommendations;
  }

  /**
   * Updates configuration
   *
   * @param config - Partial configuration to merge
   * @returns this for chaining
   */
  configure(config: Partial<FormatRecommenderConfig>): this {
    this.config = { ...this.config, ...config };
    return this;
  }

  /**
   * Optimizes format mix for a budget
   *
   * @param recommendations - All recommendations
   * @param budget - Budget constraint in INR
   * @param impressionsTarget - Optional impressions target
   * @returns Optimized subset of recommendations
   */
  optimizeForBudget(
    recommendations: FormatRecommendation[],
    budget: number,
    impressionsTarget?: number
  ): FormatRecommendation[] {
    // Sort by efficiency
    const sorted = [...recommendations].sort(
      (a, b) => b.budgetEfficiency - a.budgetEfficiency
    );

    const selected: FormatRecommendation[] = [];
    let remainingBudget = budget;
    let totalImpressions = 0;

    for (const rec of sorted) {
      // Estimate cost for 1000 impressions
      const costPerK = rec.estimatedCPM;

      // Allocate at least 10% of remaining budget to each format
      const allocation = Math.min(remainingBudget * 0.3, remainingBudget);
      const impressions = (allocation / costPerK) * 1000;

      if (allocation > costPerK) {
        selected.push(rec);
        remainingBudget -= allocation;
        totalImpressions += impressions;

        // Check if we've hit impressions target
        if (impressionsTarget && totalImpressions >= impressionsTarget) {
          break;
        }
      }

      // Stop if budget exhausted
      if (remainingBudget < sorted[sorted.length - 1]!.estimatedCPM) {
        break;
      }
    }

    return selected;
  }
}

/**
 * Convenience function to recommend formats
 *
 * @param angles - Angles to recommend formats for
 * @param adReception - Ad reception profile
 * @param budget - Optional budget constraint
 * @returns Array of format recommendations
 *
 * @example
 * ```ts
 * const recommendations = recommendFormats(angles, adReception, 100000);
 * const videoFormats = recommendations.filter(r =>
 *   r.format.includes('video')
 * );
 * ```
 */
export function recommendFormats(
  angles: Angle[],
  adReception: AdReceptionProfile,
  budget?: number
): FormatRecommendation[] {
  const recommender = new FormatRecommender();
  return recommender.recommend(angles, adReception, budget);
}
