// @ts-nocheck
import { neon, NeonQueryFunction } from '@neondatabase/serverless';

export interface FormatPreference {
  id: number;
  category: string;
  formatType: string;
  sentimentScore: number | null;
  trustLevel: 'high' | 'medium' | 'low' | null;
  platform: string | null;
  demographicSkew: Record<string, unknown>;
  quotes: string[];
  sourceCount: number;
}

export interface EngagementData {
  views?: number;
  clicks?: number;
  conversions?: number;
  completionRate?: number;
  sentiment?: number;
}

export interface DemographicWeight {
  ageGroup: string;
  gender: string;
  geography: string;
  adReceptivityScore: number;
  platform: string;
}

export interface RankedFormat {
  formatType: string;
  score: number;
  trustLevel: string | null;
  demographicFit: number;
  platformRecommendation: string | null;
}

export class FormatPreferenceTracker {
  private sql: NeonQueryFunction<false, false>;

  constructor(connectionString: string) {
    this.sql = neon(connectionString);
  }

  /**
   * Get format preferences for a category and geo, optionally filtered by age group
   */
  async getPreferences(
    category: string,
    geo: string,
    ageGroup?: string
  ): Promise<FormatPreference[]> {
    // Query format preferences with optional demographic filtering
    let rows;

    if (ageGroup) {
      // Join with demographic_tgi to filter by age group
      rows = await this.sql`
        SELECT DISTINCT fp.id, fp.category, fp.format_type, fp.sentiment_score,
               fp.trust_level, fp.platform, fp.demographic_skew, fp.quotes, fp.source_count
        FROM ad_reception_format_prefs fp
        LEFT JOIN demographic_tgi dt ON fp.platform = dt.platform
        WHERE fp.category = ${category}
          AND (fp.demographic_skew->>'geo' = ${geo} OR fp.demographic_skew->>'geo' IS NULL)
          AND (dt.age_group = ${ageGroup} OR dt.age_group IS NULL)
        ORDER BY fp.sentiment_score DESC NULLS LAST
      `;
    } else {
      rows = await this.sql`
        SELECT id, category, format_type, sentiment_score, trust_level,
               platform, demographic_skew, quotes, source_count
        FROM ad_reception_format_prefs
        WHERE category = ${category}
          AND (demographic_skew->>'geo' = ${geo} OR demographic_skew->>'geo' IS NULL)
        ORDER BY sentiment_score DESC NULLS LAST
      `;
    }

    return rows.map((row) => ({
      id: Number(row['id']),
      category: String(row['category']),
      formatType: String(row['format_type']),
      sentimentScore: row['sentiment_score'] ? Number(row['sentiment_score']) : null,
      trustLevel: row['trust_level'] as FormatPreference['trustLevel'],
      platform: row['platform'] ? String(row['platform']) : null,
      demographicSkew: (row['demographic_skew'] as Record<string, unknown>) ?? {},
      quotes: (row['quotes'] as string[]) ?? [],
      sourceCount: Number(row['source_count'] ?? 0),
    }));
  }

  /**
   * Track engagement for a specific format and platform
   */
  async trackEngagement(
    format: string,
    platform: string,
    engagementData: EngagementData
  ): Promise<void> {
    // Calculate a composite sentiment score from engagement data
    const sentimentScore = this.calculateEngagementSentiment(engagementData);

    // Check if record exists
    const existing = await this.sql`
      SELECT id, source_count, sentiment_score FROM ad_reception_format_prefs
      WHERE format_type = ${format} AND platform = ${platform}
      LIMIT 1
    `;

    if (existing.length > 0) {
      // Update existing record with weighted average
      const currentCount = Number(existing[0]['source_count'] ?? 0);
      const currentSentiment = Number(existing[0]['sentiment_score'] ?? 0);
      const newCount = currentCount + 1;
      const newSentiment = ((currentSentiment * currentCount) + sentimentScore) / newCount;

      await this.sql`
        UPDATE ad_reception_format_prefs
        SET sentiment_score = ${newSentiment},
            source_count = ${newCount}
        WHERE id = ${existing[0]['id']}
      `;
    } else {
      // Insert new record
      await this.sql`
        INSERT INTO ad_reception_format_prefs (category, format_type, sentiment_score, platform, source_count)
        VALUES ('general', ${format}, ${sentimentScore}, ${platform}, 1)
      `;
    }
  }

  /**
   * Get optimal formats for a category and target audience, ranked by score
   */
  async getOptimalFormats(
    category: string,
    targetAudience: {
      geo: string;
      ageGroup?: string;
      gender?: string;
    }
  ): Promise<RankedFormat[]> {
    // Get demographic weights from TGI data
    const demographicWeights = await this.getDemographicWeights(targetAudience);

    // Get format preferences
    const preferences = await this.getPreferences(
      category,
      targetAudience.geo,
      targetAudience.ageGroup
    );

    // Score and rank formats
    const rankedFormats: RankedFormat[] = preferences.map((pref) => {
      // Calculate demographic fit score
      const demographicFit = this.calculateDemographicFit(pref, demographicWeights);

      // Combine sentiment and demographic fit for final score
      const sentimentWeight = 0.6;
      const demographicWeight = 0.4;
      const sentimentNormalized = (pref.sentimentScore ?? 50) / 100;
      const score = (sentimentNormalized * sentimentWeight) + (demographicFit * demographicWeight);

      return {
        formatType: pref.formatType,
        score: Math.round(score * 100) / 100,
        trustLevel: pref.trustLevel,
        demographicFit: Math.round(demographicFit * 100) / 100,
        platformRecommendation: pref.platform,
      };
    });

    // Sort by score descending
    return rankedFormats.sort((a, b) => b.score - a.score);
  }

  /**
   * Calculate engagement sentiment from raw engagement data
   */
  private calculateEngagementSentiment(data: EngagementData): number {
    let score = 50; // baseline

    if (data.completionRate !== undefined) {
      score += (data.completionRate - 0.5) * 40; // +/-20 based on completion
    }

    if (data.clicks && data.views) {
      const ctr = data.clicks / data.views;
      score += (ctr - 0.02) * 500; // +/-10 for CTR deviation from 2%
    }

    if (data.conversions && data.clicks) {
      const cvr = data.conversions / data.clicks;
      score += cvr * 100; // bonus for conversions
    }

    if (data.sentiment !== undefined) {
      score = score * 0.5 + data.sentiment * 0.5; // blend with explicit sentiment
    }

    return Math.max(0, Math.min(100, score));
  }

  /**
   * Get demographic weighting data from TGI table
   */
  private async getDemographicWeights(
    audience: { geo: string; ageGroup?: string; gender?: string }
  ): Promise<DemographicWeight[]> {
    let query;

    if (audience.ageGroup && audience.gender) {
      query = await this.sql`
        SELECT age_group, gender, geography, ad_receptivity_score, platform
        FROM demographic_tgi
        WHERE geography = ${audience.geo}
          AND age_group = ${audience.ageGroup}
          AND gender = ${audience.gender}
      `;
    } else if (audience.ageGroup) {
      query = await this.sql`
        SELECT age_group, gender, geography, ad_receptivity_score, platform
        FROM demographic_tgi
        WHERE geography = ${audience.geo}
          AND age_group = ${audience.ageGroup}
      `;
    } else {
      query = await this.sql`
        SELECT age_group, gender, geography, ad_receptivity_score, platform
        FROM demographic_tgi
        WHERE geography = ${audience.geo}
      `;
    }

    return query.map((row) => ({
      ageGroup: String(row['age_group']),
      gender: String(row['gender']),
      geography: String(row['geography']),
      adReceptivityScore: Number(row['ad_receptivity_score'] ?? 50),
      platform: String(row['platform']),
    }));
  }

  /**
   * Calculate how well a format fits the demographic weights
   */
  private calculateDemographicFit(
    pref: FormatPreference,
    weights: DemographicWeight[]
  ): number {
    if (weights.length === 0) {
      return 0.5; // neutral fit when no demographic data
    }

    // Find matching platform weights
    const platformWeights = weights.filter((w) => w.platform === pref.platform);

    if (platformWeights.length === 0) {
      // Use average receptivity across all platforms
      const avgReceptivity = weights.reduce((sum, w) => sum + w.adReceptivityScore, 0) / weights.length;
      return avgReceptivity / 100;
    }

    // Average receptivity for matching platform
    const avgReceptivity = platformWeights.reduce((sum, w) => sum + w.adReceptivityScore, 0) / platformWeights.length;
    return avgReceptivity / 100;
  }
}

export function createFormatPreferenceTracker(connectionString: string): FormatPreferenceTracker {
  return new FormatPreferenceTracker(connectionString);
}
