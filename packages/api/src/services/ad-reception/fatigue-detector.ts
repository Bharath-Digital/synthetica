// @ts-nocheck
/**
 * Ad Fatigue Detection Service
 *
 * Detects ad fatigue across categories, formats, and platforms
 * by querying the ad_reception_fatigue table and computing fatigue scores.
 */

import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

// ============================================================================
// Types
// ============================================================================

export interface FatigueResult {
  /** Whether audience is fatigued for this combination */
  isFatigued: boolean;
  /** Fatigue score from 0-100 */
  fatigueScore: number;
  /** Estimated days until recovery (lower frequency needed) */
  daysUntilRecovery: number;
  /** Actionable recommendation */
  recommendation: string;
}

export interface FatigueMapEntry {
  /** Ad format type */
  format: string;
  /** Platform identifier */
  platform: string;
  /** Fatigue score 0-100 */
  fatigueScore: number;
  /** Severity level */
  severity: 'critical' | 'high' | 'medium' | 'low';
  /** Trend direction */
  trending: 'increasing' | 'stable' | 'decreasing';
}

export interface FatigueMap {
  /** Category analyzed */
  category: string;
  /** Matrix of format x platform fatigue levels */
  entries: FatigueMapEntry[];
  /** When the map was generated */
  generatedAt: string;
}

export interface AdRotationSuggestion {
  /** Ad identifier */
  adId: string;
  /** Current status */
  currentStatus: 'active' | 'paused';
  /** Recommended action */
  action: 'pause' | 'rotate' | 'continue' | 'refresh';
  /** Reason for recommendation */
  reason: string;
  /** Priority level */
  priority: 'high' | 'medium' | 'low';
}

export interface CurrentAd {
  id: string;
  format: string;
  platform: string;
  frequency: number;
  daysRunning: number;
}

// ============================================================================
// Fatigue Score Calculation
// ============================================================================

/**
 * Calculates fatigue score based on severity and frequency
 */
function calculateFatigueScore(
  severity: string,
  frequency: number,
  trending: string
): number {
  // Base score from severity
  const severityScores: Record<string, number> = {
    critical: 85,
    high: 65,
    medium: 40,
    low: 20,
  };

  let score = severityScores[severity] ?? 30;

  // Adjust for frequency (higher frequency = more fatigue)
  const frequencyMultiplier = Math.min(1 + frequency / 100, 1.5);
  score *= frequencyMultiplier;

  // Adjust for trend
  if (trending === 'increasing') {
    score *= 1.15;
  } else if (trending === 'decreasing') {
    score *= 0.85;
  }

  return Math.min(Math.round(score), 100);
}

/**
 * Estimates days until fatigue recovery
 */
function estimateRecoveryDays(fatigueScore: number, trending: string): number {
  // Higher fatigue = longer recovery
  let baseDays = Math.ceil(fatigueScore / 10);

  if (trending === 'decreasing') {
    baseDays = Math.max(1, baseDays - 2);
  } else if (trending === 'increasing') {
    baseDays += 3;
  }

  return Math.min(baseDays, 30);
}

/**
 * Generates recommendation based on fatigue analysis
 */
function generateRecommendation(
  fatigueScore: number,
  severity: string,
  trending: string
): string {
  if (fatigueScore >= 80) {
    return 'Immediate action required. Pause current ads and introduce fresh creative with different messaging approach.';
  }

  if (fatigueScore >= 60) {
    if (trending === 'increasing') {
      return 'Fatigue is escalating. Begin rotating creative within 48 hours and reduce frequency by 30%.';
    }
    return 'High fatigue detected. Consider refreshing creative elements or reducing ad frequency.';
  }

  if (fatigueScore >= 40) {
    if (trending === 'stable') {
      return 'Moderate fatigue levels. Monitor closely and prepare alternative creative for rotation.';
    }
    return 'Fatigue building. Plan creative refresh within the next 1-2 weeks.';
  }

  if (fatigueScore >= 20) {
    return 'Low fatigue. Continue current approach but track engagement metrics for early warning signs.';
  }

  return 'Minimal fatigue detected. Current creative and frequency are performing well.';
}

// ============================================================================
// FatigueDetector Class
// ============================================================================

/**
 * FatigueDetector
 *
 * Detects and analyzes ad fatigue patterns to optimize campaign performance.
 */
export class FatigueDetector {
  private sql: NeonQueryFunction<false, false>;

  /**
   * Creates a new FatigueDetector instance
   *
   * @param connectionString - Neon database connection string
   */
  constructor(connectionString: string) {
    this.sql = neon(connectionString);
  }

  /**
   * Detects fatigue for a specific category/format/platform combination
   *
   * @param category - Product/brand category
   * @param format - Ad format type
   * @param platform - Platform identifier
   * @param currentFrequency - Current ad frequency (impressions/user/week)
   * @returns Fatigue analysis result
   */
  async detectFatigue(
    category: string,
    format: string,
    platform: string,
    currentFrequency: number
  ): Promise<FatigueResult> {
    // Query the ad_reception_fatigue table for matching records
    const rows = await this.sql`
      SELECT severity, frequency, trending, fatigue_trigger
      FROM ad_reception_fatigue
      WHERE category = ${category}
        AND (platform = ${platform} OR platform IS NULL)
      ORDER BY
        CASE severity
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END
      LIMIT 10
    `;

    // If no data, return baseline result
    if (rows.length === 0) {
      return {
        isFatigued: false,
        fatigueScore: 15,
        daysUntilRecovery: 0,
        recommendation:
          'No historical fatigue data available. Monitor engagement metrics to establish baseline.',
      };
    }

    // Aggregate fatigue signals
    let totalScore = 0;
    let dominantSeverity = 'low';
    let dominantTrending = 'stable';

    for (const row of rows) {
      const severity = String(row['severity'] || 'medium');
      const frequency = Number(row['frequency'] || 0);
      const trending = String(row['trending'] || 'stable');

      const score = calculateFatigueScore(severity, frequency, trending);
      totalScore += score;

      // Track most severe
      const severityOrder = ['critical', 'high', 'medium', 'low'];
      if (severityOrder.indexOf(severity) < severityOrder.indexOf(dominantSeverity)) {
        dominantSeverity = severity;
      }

      // Track trending
      if (trending === 'increasing') {
        dominantTrending = 'increasing';
      }
    }

    // Average and adjust for current frequency
    let fatigueScore = totalScore / rows.length;

    // Current frequency impact
    const frequencyPenalty = Math.max(0, (currentFrequency - 5) * 3);
    fatigueScore = Math.min(100, fatigueScore + frequencyPenalty);
    fatigueScore = Math.round(fatigueScore);

    const isFatigued = fatigueScore >= 50;
    const daysUntilRecovery = estimateRecoveryDays(fatigueScore, dominantTrending);
    const recommendation = generateRecommendation(fatigueScore, dominantSeverity, dominantTrending);

    return {
      isFatigued,
      fatigueScore,
      daysUntilRecovery,
      recommendation,
    };
  }

  /**
   * Gets fatigue map across all format/platform combinations for a category
   *
   * @param category - Product/brand category
   * @returns Fatigue map with all combinations
   */
  async getFatigueMap(category: string): Promise<FatigueMap> {
    const rows = await this.sql`
      SELECT
        COALESCE(platform, 'all') as platform,
        fatigue_trigger as format,
        severity,
        frequency,
        trending
      FROM ad_reception_fatigue
      WHERE category = ${category}
      ORDER BY
        CASE severity
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END,
        frequency DESC
    `;

    const entries: FatigueMapEntry[] = rows.map((row) => {
      const severity = String(row['severity'] || 'medium') as FatigueMapEntry['severity'];
      const frequency = Number(row['frequency'] || 0);
      const trending = String(row['trending'] || 'stable') as FatigueMapEntry['trending'];
      const fatigueScore = calculateFatigueScore(severity, frequency, trending);

      return {
        format: String(row['format'] || 'unknown'),
        platform: String(row['platform']),
        fatigueScore,
        severity,
        trending,
      };
    });

    // If no data, return synthetic baseline entries
    if (entries.length === 0) {
      const defaultFormats = ['video_short', 'video_long', 'static', 'carousel'];
      const defaultPlatforms = ['youtube', 'instagram', 'facebook', 'twitter'];

      for (const format of defaultFormats) {
        for (const platform of defaultPlatforms) {
          entries.push({
            format,
            platform,
            fatigueScore: Math.floor(Math.random() * 30) + 10,
            severity: 'low',
            trending: 'stable',
          });
        }
      }
    }

    return {
      category,
      entries,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Suggests which ads to pause, rotate, or continue based on fatigue data
   *
   * @param currentAds - Array of currently running ads
   * @param fatigueData - Fatigue map for the category
   * @returns Array of rotation suggestions
   */
  suggestRotation(
    currentAds: CurrentAd[],
    fatigueData: FatigueMap
  ): AdRotationSuggestion[] {
    const suggestions: AdRotationSuggestion[] = [];

    // Build lookup map for quick fatigue score access
    const fatigueByKey = new Map<string, FatigueMapEntry>();
    for (const entry of fatigueData.entries) {
      const key = `${entry.format}:${entry.platform}`;
      fatigueByKey.set(key, entry);
    }

    for (const ad of currentAds) {
      const key = `${ad.format}:${ad.platform}`;
      const fatigue = fatigueByKey.get(key);

      let action: AdRotationSuggestion['action'] = 'continue';
      let reason = 'Performance within acceptable range.';
      let priority: AdRotationSuggestion['priority'] = 'low';

      if (fatigue) {
        // High fatigue score
        if (fatigue.fatigueScore >= 70) {
          action = 'pause';
          reason = `Critical fatigue (${fatigue.fatigueScore}%) on ${ad.platform}. Audience showing strong ad avoidance signals.`;
          priority = 'high';
        } else if (fatigue.fatigueScore >= 50) {
          action = 'rotate';
          reason = `Elevated fatigue (${fatigue.fatigueScore}%). Rotate to fresh creative to maintain engagement.`;
          priority = 'medium';
        } else if (fatigue.trending === 'increasing' && fatigue.fatigueScore >= 35) {
          action = 'refresh';
          reason = `Fatigue trending upward. Refresh creative elements to prevent further decline.`;
          priority = 'medium';
        }
      }

      // Factor in ad runtime
      if (ad.daysRunning > 21 && action === 'continue') {
        action = 'refresh';
        reason = 'Ad has been running for 3+ weeks. Consider creative refresh to maintain performance.';
        priority = 'low';
      }

      // Factor in high frequency
      if (ad.frequency > 8 && priority === 'low') {
        if (action === 'continue') {
          action = 'rotate';
        }
        reason = `High frequency (${ad.frequency}/user/week) risks fatigue. ${reason}`;
        priority = 'medium';
      }

      suggestions.push({
        adId: ad.id,
        currentStatus: 'active',
        action,
        reason,
        priority,
      });
    }

    // Sort by priority (high first)
    const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
    suggestions.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    return suggestions;
  }
}

/**
 * Creates a FatigueDetector instance
 *
 * @param connectionString - Neon database connection string
 * @returns FatigueDetector instance
 *
 * @example
 * ```ts
 * const detector = createFatigueDetector(process.env.DATABASE_URL);
 *
 * const result = await detector.detectFatigue('beauty', 'video_short', 'instagram', 6);
 * console.log(result.isFatigued); // true/false
 * console.log(result.fatigueScore); // 0-100
 *
 * const map = await detector.getFatigueMap('beauty');
 * console.log(map.entries); // All format/platform combos
 * ```
 */
export function createFatigueDetector(connectionString: string): FatigueDetector {
  return new FatigueDetector(connectionString);
}
