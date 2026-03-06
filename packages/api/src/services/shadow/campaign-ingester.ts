/**
 * Campaign Ingester for Shadow Mode
 *
 * Ingests historical campaign data from brand ad accounts,
 * normalizes metrics across platforms, and prepares data for
 * retroactive prediction validation.
 */

import type { NeonClient } from '../../db/neon';

/**
 * Supported advertising platforms for campaign ingestion
 */
export type AdPlatform = 'meta' | 'google' | 'youtube' | 'tiktok' | 'linkedin';

/**
 * Supported ad media types
 */
export type MediaType = 'image' | 'video' | 'carousel' | 'text' | 'mixed';

/**
 * Supported ad formats
 */
export type AdFormat =
  | 'static_image'
  | 'carousel'
  | 'video_15s'
  | 'video_30s'
  | 'video_60s'
  | 'story'
  | 'reel'
  | 'collection'
  | 'lead_form'
  | 'search'
  | 'display';

/**
 * Raw historical campaign data from ad platforms
 */
export interface HistoricalCampaign {
  /** Unique ad identifier from the platform */
  adId: string;
  /** Ad copy or primary text */
  adText: string;
  /** Type of media in the ad */
  mediaType: MediaType;
  /** Ad format */
  format: AdFormat;
  /** Target audience description */
  targetAudience: string;
  /** Advertising platform */
  platform: AdPlatform;
  /** Campaign start date (ISO 8601) */
  startDate: string;
  /** Campaign end date (ISO 8601) */
  endDate: string;
  /** Total impressions */
  impressions: number;
  /** Total clicks */
  clicks: number;
  /** Click-through rate (0-1) */
  ctr: number;
  /** Total conversions */
  conversions: number;
  /** Conversion rate (0-1) */
  conversionRate: number;
  /** Total spend in USD */
  spend: number;
  /** Cost per mille (per 1000 impressions) */
  cpm: number;
  /** Return on ad spend */
  roas: number;
}

/**
 * Validation result for a campaign
 */
export interface ValidationResult {
  /** Whether the campaign passed validation */
  valid: boolean;
  /** Validation errors if any */
  errors: string[];
  /** Validation warnings */
  warnings: string[];
}

/**
 * Normalized platform-specific metrics
 */
export interface NormalizedMetrics {
  /** Normalized CTR (adjusted for platform benchmarks) */
  normalizedCtr: number;
  /** Normalized conversion rate */
  normalizedConversionRate: number;
  /** Normalized ROAS */
  normalizedRoas: number;
  /** Platform-specific quality score (0-100) */
  qualityScore: number;
  /** Confidence in normalization (0-1) */
  normalizationConfidence: number;
}

/**
 * Processed campaign ready for shadow prediction
 */
export interface IngestedCampaign {
  /** Internal unique identifier */
  id: string;
  /** Brand identifier */
  brandId: string;
  /** Original ad ID from platform */
  originalAdId: string;
  /** Ad copy text */
  adText: string;
  /** Media type */
  mediaType: MediaType;
  /** Ad format */
  format: AdFormat;
  /** Target audience description */
  targetAudience: string;
  /** Source platform */
  platform: AdPlatform;
  /** Campaign start date */
  startDate: string;
  /** Campaign end date */
  endDate: string;
  /** Raw metrics from platform */
  rawMetrics: {
    impressions: number;
    clicks: number;
    ctr: number;
    conversions: number;
    conversionRate: number;
    spend: number;
    cpm: number;
    roas: number;
  };
  /** Normalized cross-platform metrics */
  normalizedMetrics: NormalizedMetrics;
  /** Validation status */
  validation: ValidationResult;
  /** Ingestion timestamp */
  ingestedAt: string;
}

/**
 * Platform-specific CTR benchmarks for normalization
 */
const PLATFORM_CTR_BENCHMARKS: Record<AdPlatform, number> = {
  meta: 0.009, // 0.9%
  google: 0.02, // 2% (search)
  youtube: 0.005, // 0.5%
  tiktok: 0.008, // 0.8%
  linkedin: 0.004, // 0.4%
};

/**
 * Platform-specific conversion rate benchmarks
 */
const PLATFORM_CONVERSION_BENCHMARKS: Record<AdPlatform, number> = {
  meta: 0.015, // 1.5%
  google: 0.035, // 3.5%
  youtube: 0.01, // 1%
  tiktok: 0.012, // 1.2%
  linkedin: 0.025, // 2.5%
};

/**
 * Platform-specific ROAS benchmarks
 */
const PLATFORM_ROAS_BENCHMARKS: Record<AdPlatform, number> = {
  meta: 2.5,
  google: 3.0,
  youtube: 2.0,
  tiktok: 2.2,
  linkedin: 2.8,
};

/** Minimum impressions required for valid campaign data */
const MIN_IMPRESSIONS_THRESHOLD = 1000;

/** Minimum campaign duration in days */
const MIN_CAMPAIGN_DAYS = 1;

/**
 * Ingests and normalizes historical campaign data for shadow mode predictions
 */
export class CampaignIngester {
  private readonly db: NeonClient;

  constructor(db: NeonClient) {
    this.db = db;
  }

  /**
   * Ingest historical campaigns for a brand
   *
   * @param brandId - The brand identifier
   * @param campaigns - Array of historical campaigns to ingest
   * @returns Array of processed and normalized campaigns
   */
  async ingest(
    brandId: string,
    campaigns: HistoricalCampaign[]
  ): Promise<IngestedCampaign[]> {
    const ingestedCampaigns: IngestedCampaign[] = [];

    for (const campaign of campaigns) {
      const validation = this.validateCampaign(campaign);

      // Skip campaigns that don't meet minimum quality threshold
      if (!validation.valid) {
        continue;
      }

      const normalizedMetrics = this.normalizeMetrics(campaign);

      const ingested: IngestedCampaign = {
        id: this.generateId(),
        brandId,
        originalAdId: campaign.adId,
        adText: campaign.adText,
        mediaType: campaign.mediaType,
        format: campaign.format,
        targetAudience: campaign.targetAudience,
        platform: campaign.platform,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        rawMetrics: {
          impressions: campaign.impressions,
          clicks: campaign.clicks,
          ctr: campaign.ctr,
          conversions: campaign.conversions,
          conversionRate: campaign.conversionRate,
          spend: campaign.spend,
          cpm: campaign.cpm,
          roas: campaign.roas,
        },
        normalizedMetrics,
        validation,
        ingestedAt: new Date().toISOString(),
      };

      // Store in database
      await this.storeCampaign(ingested);

      ingestedCampaigns.push(ingested);
    }

    return ingestedCampaigns;
  }

  /**
   * Validate a campaign meets quality thresholds
   */
  private validateCampaign(campaign: HistoricalCampaign): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check minimum impressions
    if (campaign.impressions < MIN_IMPRESSIONS_THRESHOLD) {
      errors.push(
        `Impressions (${campaign.impressions}) below minimum threshold (${MIN_IMPRESSIONS_THRESHOLD})`
      );
    }

    // Check campaign duration
    const startDate = new Date(campaign.startDate);
    const endDate = new Date(campaign.endDate);
    const durationDays =
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);

    if (durationDays < MIN_CAMPAIGN_DAYS) {
      errors.push(`Campaign duration (${durationDays} days) too short`);
    }

    // Validate CTR consistency
    const calculatedCtr = campaign.clicks / campaign.impressions;
    if (Math.abs(calculatedCtr - campaign.ctr) > 0.001) {
      warnings.push('CTR does not match clicks/impressions ratio');
    }

    // Validate conversion rate consistency
    if (campaign.clicks > 0) {
      const calculatedConvRate = campaign.conversions / campaign.clicks;
      if (Math.abs(calculatedConvRate - campaign.conversionRate) > 0.01) {
        warnings.push(
          'Conversion rate does not match conversions/clicks ratio'
        );
      }
    }

    // Check for suspicious metrics
    if (campaign.ctr > 0.5) {
      warnings.push('Unusually high CTR detected');
    }

    if (campaign.roas > 50) {
      warnings.push('Unusually high ROAS detected');
    }

    // Validate required fields
    if (!campaign.adText || campaign.adText.trim().length === 0) {
      errors.push('Ad text is required');
    }

    if (!campaign.targetAudience || campaign.targetAudience.trim().length === 0) {
      warnings.push('Target audience description is missing');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Normalize metrics across platforms for fair comparison
   *
   * Uses platform benchmarks to create comparable scores
   */
  private normalizeMetrics(campaign: HistoricalCampaign): NormalizedMetrics {
    const platformCtrBenchmark = PLATFORM_CTR_BENCHMARKS[campaign.platform];
    const platformConvBenchmark =
      PLATFORM_CONVERSION_BENCHMARKS[campaign.platform];
    const platformRoasBenchmark = PLATFORM_ROAS_BENCHMARKS[campaign.platform];

    // Normalize CTR relative to platform benchmark
    // A CTR at benchmark = 1.0, above = >1.0, below = <1.0
    const normalizedCtr = campaign.ctr / platformCtrBenchmark;

    // Normalize conversion rate
    const normalizedConversionRate =
      campaign.conversionRate / platformConvBenchmark;

    // Normalize ROAS
    const normalizedRoas = campaign.roas / platformRoasBenchmark;

    // Calculate quality score (0-100)
    // Weighted average of normalized metrics
    const qualityScore = Math.min(
      100,
      Math.max(
        0,
        (normalizedCtr * 30 + normalizedConversionRate * 40 + normalizedRoas * 30)
      )
    );

    // Confidence based on sample size
    const impressionConfidence = Math.min(
      1,
      campaign.impressions / 100000
    );
    const conversionConfidence =
      campaign.conversions > 10 ? 1 : campaign.conversions / 10;
    const normalizationConfidence =
      (impressionConfidence * 0.6 + conversionConfidence * 0.4);

    return {
      normalizedCtr,
      normalizedConversionRate,
      normalizedRoas,
      qualityScore,
      normalizationConfidence,
    };
  }

  /**
   * Store ingested campaign in database
   */
  private async storeCampaign(campaign: IngestedCampaign): Promise<void> {
    // Using the established neon client pattern
    const sql = this.db as unknown as (
      strings: TemplateStringsArray,
      ...values: unknown[]
    ) => Promise<unknown[]>;

    await sql`
      INSERT INTO shadow_campaigns (
        id, brand_id, original_ad_id, ad_text, media_type, format,
        target_audience, platform, start_date, end_date,
        raw_metrics, normalized_metrics, validation, ingested_at
      ) VALUES (
        ${campaign.id},
        ${campaign.brandId},
        ${campaign.originalAdId},
        ${campaign.adText},
        ${campaign.mediaType},
        ${campaign.format},
        ${campaign.targetAudience},
        ${campaign.platform},
        ${campaign.startDate},
        ${campaign.endDate},
        ${JSON.stringify(campaign.rawMetrics)},
        ${JSON.stringify(campaign.normalizedMetrics)},
        ${JSON.stringify(campaign.validation)},
        ${campaign.ingestedAt}
      )
    `;
  }

  /**
   * Generate a unique identifier
   */
  private generateId(): string {
    return `shc_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  /**
   * Retrieve ingested campaigns for a brand
   */
  async getIngestedCampaigns(brandId: string): Promise<IngestedCampaign[]> {
    const sql = this.db as unknown as (
      strings: TemplateStringsArray,
      ...values: unknown[]
    ) => Promise<Record<string, unknown>[]>;

    const rows = await sql`
      SELECT * FROM shadow_campaigns
      WHERE brand_id = ${brandId}
      ORDER BY ingested_at DESC
    `;

    return rows.map((row) => ({
      id: row.id as string,
      brandId: row.brand_id as string,
      originalAdId: row.original_ad_id as string,
      adText: row.ad_text as string,
      mediaType: row.media_type as MediaType,
      format: row.format as AdFormat,
      targetAudience: row.target_audience as string,
      platform: row.platform as AdPlatform,
      startDate: row.start_date as string,
      endDate: row.end_date as string,
      rawMetrics: row.raw_metrics as IngestedCampaign['rawMetrics'],
      normalizedMetrics: row.normalized_metrics as NormalizedMetrics,
      validation: row.validation as ValidationResult,
      ingestedAt: row.ingested_at as string,
    }));
  }
}
