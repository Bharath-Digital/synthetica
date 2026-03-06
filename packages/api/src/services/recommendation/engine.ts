/**
 * Recommendation Engine
 *
 * Real-time campaign monitoring and optimization recommendations.
 * Analyzes active campaigns, detects anomalies, predicts creative fatigue,
 * and suggests budget reallocations based on performance data.
 */

import type { CISEPackData } from '@synthetica/shared';

// ============================================
// Types
// ============================================

/** Anomaly severity level */
export type AnomalySeverity = 'critical' | 'warning' | 'info';

/** Recommendation priority */
export type RecommendationPriority = 'urgent' | 'high' | 'medium' | 'low';

/** Recommendation category */
export type RecommendationCategory =
  | 'creative_refresh'
  | 'audience_adjustment'
  | 'budget_reallocation'
  | 'dayparting'
  | 'geo_targeting'
  | 'frequency_cap'
  | 'format_change'
  | 'escalation';

/** Anomaly type */
export type AnomalyType =
  | 'ctr_drop'
  | 'cpa_spike'
  | 'frequency_high'
  | 'roas_decline'
  | 'impression_drop'
  | 'conversion_drop'
  | 'spend_anomaly'
  | 'engagement_drop';

/** Campaign status */
export type CampaignStatus = 'active' | 'paused' | 'ended' | 'draft';

/** Ad format for creatives */
export type AdFormat =
  | 'static_image'
  | 'carousel'
  | 'video_15s'
  | 'video_30s'
  | 'video_60s'
  | 'story'
  | 'reel'
  | 'collection';

/** Time window for analysis */
export interface MetricsWindow {
  /** Start time (ISO 8601) */
  start: string;
  /** End time (ISO 8601) */
  end: string;
  /** Granularity in hours */
  granularityHours: number;
}

/** Campaign performance metrics */
export interface CampaignMetrics {
  /** Campaign identifier */
  campaignId: string;
  /** Metric timestamp */
  timestamp: string;
  /** Total impressions */
  impressions: number;
  /** Total clicks */
  clicks: number;
  /** Click-through rate */
  ctr: number;
  /** Total conversions */
  conversions: number;
  /** Cost per acquisition */
  cpa: number;
  /** Total spend */
  spend: number;
  /** Return on ad spend */
  roas: number;
  /** Average frequency */
  frequency: number;
  /** Engagement actions (likes, comments, shares) */
  engagements: number;
  /** Video view rate (if applicable) */
  videoViewRate?: number;
  /** Cost per mille */
  cpm: number;
}

/** Campaign creative details */
export interface Creative {
  /** Creative identifier */
  id: string;
  /** Campaign this creative belongs to */
  campaignId: string;
  /** Creative name */
  name: string;
  /** Ad format */
  format: AdFormat;
  /** Primary text/copy */
  primaryText: string;
  /** Headline */
  headline: string;
  /** Call to action */
  cta: string;
  /** Visual asset URL */
  assetUrl: string;
  /** Launch date */
  launchDate: string;
  /** Total impressions */
  totalImpressions: number;
  /** Current CTR */
  ctr: number;
  /** Current engagement rate */
  engagementRate: number;
}

/** Active campaign with performance data */
export interface ActiveCampaign {
  /** Campaign identifier */
  id: string;
  /** Brand identifier */
  brandId: string;
  /** Campaign name */
  name: string;
  /** Campaign status */
  status: CampaignStatus;
  /** Daily budget */
  dailyBudget: number;
  /** Total budget */
  totalBudget: number;
  /** Start date */
  startDate: string;
  /** End date */
  endDate: string;
  /** Target audience description */
  targetAudience: string;
  /** Target geographies */
  targetGeos: string[];
  /** Creatives in this campaign */
  creatives: Creative[];
  /** Historical metrics (ordered by timestamp) */
  metricsHistory: CampaignMetrics[];
  /** Current metrics (latest snapshot) */
  currentMetrics: CampaignMetrics;
  /** Campaign objective */
  objective: 'awareness' | 'consideration' | 'conversion';
}

/** Detected anomaly */
export interface Anomaly {
  /** Unique anomaly identifier */
  id: string;
  /** Campaign where anomaly detected */
  campaignId: string;
  /** Creative ID if specific to a creative */
  creativeId?: string;
  /** Type of anomaly */
  type: AnomalyType;
  /** Severity level */
  severity: AnomalySeverity;
  /** Human-readable description */
  description: string;
  /** Metric that triggered the anomaly */
  metric: string;
  /** Previous value */
  previousValue: number;
  /** Current value */
  currentValue: number;
  /** Percentage change */
  percentageChange: number;
  /** Threshold that was breached */
  threshold: number;
  /** Detection timestamp */
  detectedAt: string;
  /** Window over which anomaly was detected */
  window: MetricsWindow;
}

/** Creative fatigue analysis */
export interface FatigueAnalysis {
  /** Creative identifier */
  creativeId: string;
  /** Campaign identifier */
  campaignId: string;
  /** Current fatigue score (0-100, higher = more fatigued) */
  fatigueScore: number;
  /** Fatigue trend */
  fatigueTrend: 'accelerating' | 'stable' | 'recovering';
  /** Days until predicted performance drop */
  daysUntilFatigue: number;
  /** Confidence in prediction (0-1) */
  confidence: number;
  /** Impression-to-engagement ratio trend */
  engagementRatioTrend: number[];
  /** Recommended action */
  recommendedAction: 'refresh_now' | 'schedule_refresh' | 'monitor' | 'no_action';
  /** Optimal refresh timing */
  optimalRefreshDate: string;
  /** Supporting evidence */
  evidence: string[];
}

/** Budget reallocation plan */
export interface BudgetPlan {
  /** Brand identifier */
  brandId: string;
  /** Total budget being reallocated */
  totalBudget: number;
  /** Current allocation */
  currentAllocation: BudgetAllocation[];
  /** Recommended allocation */
  recommendedAllocation: BudgetAllocation[];
  /** Expected impact */
  expectedImpact: {
    /** Expected ROAS change */
    roasChange: number;
    /** Expected CPA change */
    cpaChange: number;
    /** Expected conversion change */
    conversionChange: number;
  };
  /** Reasoning */
  reasoning: string;
  /** Dayparting recommendations */
  daypartingRecommendations: DaypartingRecommendation[];
  /** Geo-targeting adjustments */
  geoAdjustments: GeoAdjustment[];
}

/** Individual budget allocation */
export interface BudgetAllocation {
  /** Campaign identifier */
  campaignId: string;
  /** Creative identifier (if granular) */
  creativeId?: string;
  /** Budget amount */
  amount: number;
  /** Percentage of total */
  percentage: number;
  /** Performance score */
  performanceScore: number;
}

/** Dayparting recommendation */
export interface DaypartingRecommendation {
  /** Campaign identifier */
  campaignId: string;
  /** Recommended hours (0-23) */
  optimalHours: number[];
  /** Expected lift */
  expectedLift: number;
  /** Confidence */
  confidence: number;
  /** Day of week patterns */
  dayOfWeekPatterns: {
    day: number;
    multiplier: number;
  }[];
}

/** Geographic targeting adjustment */
export interface GeoAdjustment {
  /** Campaign identifier */
  campaignId: string;
  /** Geography (state/city) */
  geo: string;
  /** Current bid multiplier */
  currentMultiplier: number;
  /** Recommended bid multiplier */
  recommendedMultiplier: number;
  /** Expected impact */
  expectedImpact: number;
  /** Reasoning */
  reasoning: string;
}

/** Creative refresh brief */
export interface RefreshBrief {
  /** Fatigued creative ID */
  originalCreativeId: string;
  /** Campaign identifier */
  campaignId: string;
  /** Recommended new headline */
  headline: string;
  /** Recommended new primary text */
  primaryText: string;
  /** Recommended call to action */
  cta: string;
  /** Visual direction suggestions */
  visualDirection: string;
  /** Tone notes */
  toneNotes: string;
  /** Key themes to retain */
  retainedElements: string[];
  /** Elements to change */
  changedElements: string[];
  /** TAFP cell reference (if from matrix) */
  tafpCellId?: string;
  /** Confidence in recommendation */
  confidence: number;
}

/** Individual recommendation */
export interface Recommendation {
  /** Unique identifier */
  id: string;
  /** Brand identifier */
  brandId: string;
  /** Campaign identifier (if campaign-specific) */
  campaignId?: string;
  /** Creative identifier (if creative-specific) */
  creativeId?: string;
  /** Recommendation category */
  category: RecommendationCategory;
  /** Priority level */
  priority: RecommendationPriority;
  /** Human-readable title */
  title: string;
  /** Detailed description */
  description: string;
  /** Expected impact */
  expectedImpact: {
    metric: string;
    currentValue: number;
    projectedValue: number;
    percentageChange: number;
  };
  /** Supporting data */
  supportingData: Record<string, unknown>;
  /** Related anomalies */
  relatedAnomalies: string[];
  /** Suggested actions */
  actions: string[];
  /** Confidence (0-1) */
  confidence: number;
  /** Generated timestamp */
  generatedAt: string;
  /** Expiry timestamp */
  expiresAt: string;
  /** Status */
  status: 'active' | 'dismissed' | 'implemented' | 'expired';
}

/** Set of recommendations for a brand */
export interface RecommendationSet {
  /** Brand identifier */
  brandId: string;
  /** Analysis window */
  window: MetricsWindow;
  /** Generated timestamp */
  generatedAt: string;
  /** All recommendations */
  recommendations: Recommendation[];
  /** Detected anomalies */
  anomalies: Anomaly[];
  /** Fatigue analyses */
  fatigueAnalyses: FatigueAnalysis[];
  /** Budget plan */
  budgetPlan: BudgetPlan | null;
  /** Refresh briefs */
  refreshBriefs: RefreshBrief[];
  /** Summary statistics */
  summary: {
    totalCampaigns: number;
    campaignsWithIssues: number;
    urgentRecommendations: number;
    totalAnomalies: number;
    creativesNearingFatigue: number;
    potentialSavings: number;
  };
}

/** TAFP cell from strategy matrix */
export interface TAFPCell {
  /** Cell identifier */
  id: string;
  /** Theme */
  theme: {
    name: string;
    liftPotential: number;
  };
  /** Angle */
  angle: {
    name: string;
    hook: string;
    tone: string;
  };
  /** Format */
  format: {
    type: AdFormat;
    trustScore: number;
  };
  /** Score */
  score: number;
}

/** TAFP matrix for refresh suggestions */
export interface TAFPMatrix {
  /** Cells in the matrix */
  cells: TAFPCell[];
  /** Session ID */
  sessionId: string;
}

/** Configuration for the engine */
export interface RecommendationEngineConfig {
  /** CTR drop threshold for anomaly (0-1) */
  ctrDropThreshold: number;
  /** CPA spike threshold (0-1) */
  cpaSpikeThreshold: number;
  /** High frequency threshold */
  frequencyThreshold: number;
  /** ROAS decline consecutive days for escalation */
  roasDeclineDays: number;
  /** Fatigue score threshold for refresh */
  fatigueRefreshThreshold: number;
  /** Minimum impressions for analysis */
  minImpressionsForAnalysis: number;
  /** Recommendation TTL in hours */
  recommendationTtlHours: number;
}

// ============================================
// Default Configuration
// ============================================

const DEFAULT_CONFIG: RecommendationEngineConfig = {
  ctrDropThreshold: 0.20,
  cpaSpikeThreshold: 0.30,
  frequencyThreshold: 3.5,
  roasDeclineDays: 3,
  fatigueRefreshThreshold: 70,
  minImpressionsForAnalysis: 1000,
  recommendationTtlHours: 48,
};

// ============================================
// Helper Functions
// ============================================

/**
 * Generates a unique identifier
 */
function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Calculates percentage change between two values
 */
function percentageChange(previous: number, current: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

/**
 * Calculates moving average
 */
function movingAverage(values: number[], window: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - window + 1);
    const subset = values.slice(start, i + 1);
    result.push(subset.reduce((a, b) => a + b, 0) / subset.length);
  }
  return result;
}

/**
 * Detects trend in a series of values
 */
function detectTrend(values: number[]): 'increasing' | 'decreasing' | 'stable' {
  if (values.length < 2) return 'stable';

  const firstHalf = values.slice(0, Math.floor(values.length / 2));
  const secondHalf = values.slice(Math.floor(values.length / 2));

  const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
  const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;

  const change = percentageChange(firstAvg, secondAvg);

  if (change > 10) return 'increasing';
  if (change < -10) return 'decreasing';
  return 'stable';
}

/**
 * Calculates simple linear regression slope
 */
function linearRegressionSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;

  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i]!;
    sumXY += i * values[i]!;
    sumX2 += i * i;
  }

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  return slope;
}

/**
 * Finds optimal hours based on hourly engagement data
 */
function findOptimalHours(hourlyEngagement: Map<number, number>): number[] {
  const entries = [...hourlyEngagement.entries()];
  entries.sort((a, b) => b[1] - a[1]);

  const avgEngagement = entries.reduce((sum, [, v]) => sum + v, 0) / entries.length;

  return entries
    .filter(([, v]) => v > avgEngagement * 1.2)
    .map(([h]) => h)
    .sort((a, b) => a - b);
}

// ============================================
// Recommendation Engine
// ============================================

/**
 * Real-time campaign recommendation engine.
 *
 * Monitors active campaigns, detects anomalies, predicts creative fatigue,
 * and generates actionable recommendations for optimization.
 *
 * @example
 * ```ts
 * const engine = new RecommendationEngine();
 *
 * const recommendations = await engine.analyzeActiveCampaigns(
 *   campaigns,
 *   { start: '2024-01-01', end: '2024-01-07', granularityHours: 24 }
 * );
 *
 * console.log(recommendations.summary);
 * // { urgentRecommendations: 2, totalAnomalies: 5, ... }
 * ```
 */
export class RecommendationEngine {
  private config: RecommendationEngineConfig;
  private ciseData: CISEPackData | null = null;

  constructor(config: Partial<RecommendationEngineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Sets CISE intelligence data for context-aware recommendations
   */
  setCISEData(data: CISEPackData): void {
    this.ciseData = data;
  }

  /**
   * Analyzes active campaigns and generates recommendations
   *
   * @param campaigns - Active campaigns to analyze
   * @param window - Time window for analysis
   * @returns Comprehensive recommendation set
   */
  async analyzeActiveCampaigns(
    campaigns: ActiveCampaign[],
    window: MetricsWindow
  ): Promise<RecommendationSet> {
    const brandId = campaigns[0]?.brandId ?? 'unknown';
    const anomalies: Anomaly[] = [];
    const fatigueAnalyses: FatigueAnalysis[] = [];
    const recommendations: Recommendation[] = [];
    const refreshBriefs: RefreshBrief[] = [];

    // Analyze each campaign
    for (const campaign of campaigns) {
      if (campaign.status !== 'active') continue;
      if (campaign.currentMetrics.impressions < this.config.minImpressionsForAnalysis) continue;

      // Detect anomalies
      const campaignAnomalies = this.detectAnomalies(campaign.metricsHistory);
      anomalies.push(...campaignAnomalies);

      // Analyze creative fatigue
      for (const creative of campaign.creatives) {
        const impressionHistory = this.extractImpressionHistory(campaign, creative.id);
        const fatigue = this.predictCreativeFatigue(creative, impressionHistory);
        fatigueAnalyses.push(fatigue);

        // Generate refresh brief if needed
        if (fatigue.recommendedAction === 'refresh_now' || fatigue.recommendedAction === 'schedule_refresh') {
          const brief = this.generateRefreshBrief(creative, campaign, null);
          refreshBriefs.push(brief);
        }
      }

      // Generate campaign-specific recommendations
      const campaignRecs = this.generateCampaignRecommendations(
        campaign,
        campaignAnomalies,
        fatigueAnalyses.filter(f => f.campaignId === campaign.id)
      );
      recommendations.push(...campaignRecs);
    }

    // Generate budget reallocation plan
    const budgetPlan = this.suggestBudgetReallocation(campaigns);

    // Calculate summary
    const campaignsWithIssues = new Set([
      ...anomalies.map(a => a.campaignId),
      ...fatigueAnalyses.filter(f => f.fatigueScore >= this.config.fatigueRefreshThreshold).map(f => f.campaignId),
    ]).size;

    const summary = {
      totalCampaigns: campaigns.length,
      campaignsWithIssues,
      urgentRecommendations: recommendations.filter(r => r.priority === 'urgent').length,
      totalAnomalies: anomalies.length,
      creativesNearingFatigue: fatigueAnalyses.filter(f => f.daysUntilFatigue <= 7).length,
      potentialSavings: this.calculatePotentialSavings(budgetPlan),
    };

    return {
      brandId,
      window,
      generatedAt: new Date().toISOString(),
      recommendations,
      anomalies,
      fatigueAnalyses,
      budgetPlan,
      refreshBriefs,
      summary,
    };
  }

  /**
   * Detects anomalies in campaign metrics
   *
   * @param metricsHistory - Historical metrics data
   * @returns Array of detected anomalies
   */
  detectAnomalies(metricsHistory: CampaignMetrics[]): Anomaly[] {
    const anomalies: Anomaly[] = [];

    if (metricsHistory.length < 2) return anomalies;

    // Sort by timestamp
    const sorted = [...metricsHistory].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    const latest = sorted[sorted.length - 1]!;
    const previous = sorted[sorted.length - 2]!;

    // Calculate window
    const window: MetricsWindow = {
      start: sorted[0]!.timestamp,
      end: latest.timestamp,
      granularityHours: 24,
    };

    // CTR Drop Detection
    const ctrChange = percentageChange(previous.ctr, latest.ctr);
    if (ctrChange < -this.config.ctrDropThreshold * 100) {
      anomalies.push({
        id: generateId('anomaly'),
        campaignId: latest.campaignId,
        type: 'ctr_drop',
        severity: ctrChange < -40 ? 'critical' : 'warning',
        description: `CTR dropped ${Math.abs(ctrChange).toFixed(1)}% in the last 24 hours`,
        metric: 'ctr',
        previousValue: previous.ctr,
        currentValue: latest.ctr,
        percentageChange: ctrChange,
        threshold: this.config.ctrDropThreshold * 100,
        detectedAt: new Date().toISOString(),
        window,
      });
    }

    // CPA Spike Detection
    const cpaChange = percentageChange(previous.cpa, latest.cpa);
    if (cpaChange > this.config.cpaSpikeThreshold * 100) {
      anomalies.push({
        id: generateId('anomaly'),
        campaignId: latest.campaignId,
        type: 'cpa_spike',
        severity: cpaChange > 50 ? 'critical' : 'warning',
        description: `CPA increased ${cpaChange.toFixed(1)}% in the last 24 hours`,
        metric: 'cpa',
        previousValue: previous.cpa,
        currentValue: latest.cpa,
        percentageChange: cpaChange,
        threshold: this.config.cpaSpikeThreshold * 100,
        detectedAt: new Date().toISOString(),
        window,
      });
    }

    // High Frequency Detection
    if (latest.frequency > this.config.frequencyThreshold) {
      anomalies.push({
        id: generateId('anomaly'),
        campaignId: latest.campaignId,
        type: 'frequency_high',
        severity: latest.frequency > 5 ? 'critical' : 'warning',
        description: `Frequency reached ${latest.frequency.toFixed(1)}, exceeding threshold of ${this.config.frequencyThreshold}`,
        metric: 'frequency',
        previousValue: previous.frequency,
        currentValue: latest.frequency,
        percentageChange: percentageChange(previous.frequency, latest.frequency),
        threshold: this.config.frequencyThreshold,
        detectedAt: new Date().toISOString(),
        window,
      });
    }

    // ROAS Decline Detection (consecutive days)
    if (sorted.length >= this.config.roasDeclineDays) {
      const recentRoas = sorted.slice(-this.config.roasDeclineDays).map(m => m.roas);
      let consecutiveDecline = true;
      for (let i = 1; i < recentRoas.length; i++) {
        if (recentRoas[i]! >= recentRoas[i - 1]!) {
          consecutiveDecline = false;
          break;
        }
      }

      if (consecutiveDecline) {
        const totalDecline = percentageChange(recentRoas[0]!, recentRoas[recentRoas.length - 1]!);
        anomalies.push({
          id: generateId('anomaly'),
          campaignId: latest.campaignId,
          type: 'roas_decline',
          severity: 'critical',
          description: `ROAS has declined for ${this.config.roasDeclineDays} consecutive days (total ${Math.abs(totalDecline).toFixed(1)}% drop)`,
          metric: 'roas',
          previousValue: recentRoas[0]!,
          currentValue: recentRoas[recentRoas.length - 1]!,
          percentageChange: totalDecline,
          threshold: this.config.roasDeclineDays,
          detectedAt: new Date().toISOString(),
          window,
        });
      }
    }

    // Engagement Drop Detection
    const engagementChange = percentageChange(previous.engagements, latest.engagements);
    if (engagementChange < -25) {
      anomalies.push({
        id: generateId('anomaly'),
        campaignId: latest.campaignId,
        type: 'engagement_drop',
        severity: engagementChange < -50 ? 'critical' : 'warning',
        description: `Engagement dropped ${Math.abs(engagementChange).toFixed(1)}% in the last 24 hours`,
        metric: 'engagements',
        previousValue: previous.engagements,
        currentValue: latest.engagements,
        percentageChange: engagementChange,
        threshold: 25,
        detectedAt: new Date().toISOString(),
        window,
      });
    }

    return anomalies;
  }

  /**
   * Predicts creative fatigue based on impression history
   *
   * @param creative - The creative to analyze
   * @param impressionHistory - Historical impression-to-engagement data
   * @returns Fatigue analysis with prediction
   */
  predictCreativeFatigue(
    creative: Creative,
    impressionHistory: { impressions: number; engagements: number; date: string }[]
  ): FatigueAnalysis {
    const campaignId = creative.campaignId;

    // Calculate engagement ratio trend
    const engagementRatios = impressionHistory.map(
      h => h.impressions > 0 ? h.engagements / h.impressions : 0
    );

    // Calculate fatigue score based on multiple factors
    let fatigueScore = 0;

    // Factor 1: Age of creative (20% weight)
    const launchDate = new Date(creative.launchDate);
    const daysSinceLaunch = Math.floor(
      (Date.now() - launchDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    const ageScore = Math.min(daysSinceLaunch / 30, 1) * 20;
    fatigueScore += ageScore;

    // Factor 2: Engagement ratio decline (40% weight)
    const ratioTrend = detectTrend(engagementRatios);
    const ratioSlope = linearRegressionSlope(engagementRatios);
    let ratioScore = 0;
    if (ratioTrend === 'decreasing') {
      ratioScore = Math.min(Math.abs(ratioSlope) * 1000, 40);
    }
    fatigueScore += ratioScore;

    // Factor 3: Total impressions served (20% weight)
    const impressionSaturation = Math.min(creative.totalImpressions / 1000000, 1) * 20;
    fatigueScore += impressionSaturation;

    // Factor 4: CTR decline from peak (20% weight)
    const ctrDecline = engagementRatios.length > 0
      ? (Math.max(...engagementRatios) - engagementRatios[engagementRatios.length - 1]!) / Math.max(...engagementRatios)
      : 0;
    fatigueScore += Math.min(ctrDecline * 100, 20);

    fatigueScore = Math.min(Math.round(fatigueScore), 100);

    // Determine trend
    let fatigueTrend: 'accelerating' | 'stable' | 'recovering' = 'stable';
    if (ratioSlope < -0.001) {
      fatigueTrend = 'accelerating';
    } else if (ratioSlope > 0.001) {
      fatigueTrend = 'recovering';
    }

    // Predict days until fatigue threshold
    const currentRatio = engagementRatios[engagementRatios.length - 1] ?? 0;
    const fatigueThresholdRatio = currentRatio * 0.5; // 50% drop
    let daysUntilFatigue = 999;
    if (ratioSlope < 0 && currentRatio > 0) {
      daysUntilFatigue = Math.ceil((currentRatio - fatigueThresholdRatio) / Math.abs(ratioSlope));
      daysUntilFatigue = Math.min(daysUntilFatigue, 365);
    }

    // Calculate confidence
    const confidence = Math.min(impressionHistory.length / 14, 1) * 0.6 +
      (creative.totalImpressions > 10000 ? 0.4 : creative.totalImpressions / 25000);

    // Determine recommended action
    let recommendedAction: 'refresh_now' | 'schedule_refresh' | 'monitor' | 'no_action';
    if (fatigueScore >= 80) {
      recommendedAction = 'refresh_now';
    } else if (fatigueScore >= this.config.fatigueRefreshThreshold || daysUntilFatigue <= 7) {
      recommendedAction = 'schedule_refresh';
    } else if (fatigueScore >= 40) {
      recommendedAction = 'monitor';
    } else {
      recommendedAction = 'no_action';
    }

    // Calculate optimal refresh date
    const optimalRefreshDate = new Date(
      Date.now() + Math.max(0, daysUntilFatigue - 3) * 24 * 60 * 60 * 1000
    ).toISOString();

    // Gather evidence
    const evidence: string[] = [];
    if (daysSinceLaunch > 14) evidence.push(`Creative running for ${daysSinceLaunch} days`);
    if (ratioTrend === 'decreasing') evidence.push('Engagement ratio declining');
    if (creative.totalImpressions > 500000) evidence.push(`High impression saturation (${(creative.totalImpressions / 1000000).toFixed(1)}M)`);
    if (ctrDecline > 0.2) evidence.push(`CTR ${(ctrDecline * 100).toFixed(0)}% below peak`);

    return {
      creativeId: creative.id,
      campaignId,
      fatigueScore,
      fatigueTrend,
      daysUntilFatigue,
      confidence: Math.round(confidence * 100) / 100,
      engagementRatioTrend: engagementRatios,
      recommendedAction,
      optimalRefreshDate,
      evidence,
    };
  }

  /**
   * Suggests budget reallocation across campaigns
   *
   * @param campaigns - Active campaigns to optimize
   * @returns Budget reallocation plan
   */
  suggestBudgetReallocation(campaigns: ActiveCampaign[]): BudgetPlan {
    const activeCampaigns = campaigns.filter(c => c.status === 'active');
    const brandId = activeCampaigns[0]?.brandId ?? 'unknown';

    // Calculate total budget
    const totalBudget = activeCampaigns.reduce((sum, c) => sum + c.dailyBudget, 0);

    // Current allocation
    const currentAllocation: BudgetAllocation[] = activeCampaigns.map(c => ({
      campaignId: c.id,
      amount: c.dailyBudget,
      percentage: totalBudget > 0 ? (c.dailyBudget / totalBudget) * 100 : 0,
      performanceScore: this.calculatePerformanceScore(c),
    }));

    // Sort by performance score
    const sortedByPerformance = [...currentAllocation].sort(
      (a, b) => b.performanceScore - a.performanceScore
    );

    // Calculate recommended allocation using performance-weighted distribution
    const totalScore = sortedByPerformance.reduce((sum, a) => sum + Math.max(a.performanceScore, 10), 0);
    const recommendedAllocation: BudgetAllocation[] = sortedByPerformance.map(a => {
      const weight = Math.max(a.performanceScore, 10) / totalScore;
      const amount = Math.round(totalBudget * weight * 100) / 100;
      return {
        campaignId: a.campaignId,
        amount,
        percentage: (weight * 100),
        performanceScore: a.performanceScore,
      };
    });

    // Calculate expected impact
    const avgCurrentRoas = activeCampaigns.reduce(
      (sum, c) => sum + c.currentMetrics.roas * c.dailyBudget, 0
    ) / totalBudget;

    const avgProjectedRoas = recommendedAllocation.reduce((sum, r) => {
      const campaign = activeCampaigns.find(c => c.id === r.campaignId);
      return sum + (campaign?.currentMetrics.roas ?? 0) * r.amount;
    }, 0) / totalBudget;

    // Generate dayparting recommendations
    const daypartingRecommendations = this.generateDaypartingRecommendations(activeCampaigns);

    // Generate geo adjustments
    const geoAdjustments = this.generateGeoAdjustments(activeCampaigns);

    return {
      brandId,
      totalBudget,
      currentAllocation,
      recommendedAllocation,
      expectedImpact: {
        roasChange: percentageChange(avgCurrentRoas, avgProjectedRoas),
        cpaChange: -5, // Estimated 5% CPA improvement
        conversionChange: 8, // Estimated 8% conversion increase
      },
      reasoning: this.generateBudgetReasoning(currentAllocation, recommendedAllocation),
      daypartingRecommendations,
      geoAdjustments,
    };
  }

  /**
   * Generates a creative refresh brief from fatigue analysis
   *
   * @param creative - The fatigued creative
   * @param campaign - Campaign containing the creative
   * @param tafpMatrix - Optional TAFP matrix for suggestions
   * @returns Refresh brief with new creative direction
   */
  generateRefreshBrief(
    creative: Creative,
    campaign: ActiveCampaign,
    tafpMatrix: TAFPMatrix | null
  ): RefreshBrief {
    // Find best matching TAFP cell if available
    let tafpCellId: string | undefined;
    let suggestedCell: TAFPCell | undefined;

    if (tafpMatrix && tafpMatrix.cells.length > 0) {
      // Find cell with matching format and highest score
      const matchingCells = tafpMatrix.cells.filter(
        c => c.format.type === creative.format
      );
      if (matchingCells.length > 0) {
        suggestedCell = matchingCells.reduce(
          (best, cell) => cell.score > best.score ? cell : best
        );
        tafpCellId = suggestedCell.id;
      }
    }

    // Generate new creative elements based on CISE data and TAFP suggestions
    const newHeadline = suggestedCell
      ? `${suggestedCell.angle.hook} - ${suggestedCell.theme.name}`
      : this.generateFreshHeadline(creative, campaign);

    const newPrimaryText = this.generateFreshPrimaryText(creative, campaign, suggestedCell);
    const newCta = this.generateFreshCta(campaign.objective);

    // Determine what to retain and change
    const retainedElements: string[] = [];
    const changedElements: string[] = [];

    // Retain high-performing elements
    if (creative.ctr > 0.01) {
      retainedElements.push('Strong visual hook');
    }
    if (creative.engagementRate > 0.05) {
      retainedElements.push('Engaging tone');
    }

    // Change fatigued elements
    changedElements.push('Primary headline');
    changedElements.push('Body copy');
    if (creative.totalImpressions > 1000000) {
      changedElements.push('Visual assets');
    }

    return {
      originalCreativeId: creative.id,
      campaignId: campaign.id,
      headline: newHeadline,
      primaryText: newPrimaryText,
      cta: newCta,
      visualDirection: suggestedCell
        ? `Leverage ${suggestedCell.theme.name} theme with ${suggestedCell.angle.tone} tone`
        : 'Fresh visual approach with updated color palette and imagery',
      toneNotes: suggestedCell?.angle.tone ?? 'Maintain brand voice while adding novelty',
      retainedElements,
      changedElements,
      tafpCellId,
      confidence: suggestedCell ? 0.85 : 0.65,
    };
  }

  // ============================================
  // Private Helper Methods
  // ============================================

  /**
   * Extracts impression history for a specific creative
   */
  private extractImpressionHistory(
    campaign: ActiveCampaign,
    creativeId: string
  ): { impressions: number; engagements: number; date: string }[] {
    // In a real implementation, this would filter metrics by creative
    // For now, we use campaign-level metrics as proxy
    return campaign.metricsHistory.map(m => ({
      impressions: m.impressions / campaign.creatives.length,
      engagements: m.engagements / campaign.creatives.length,
      date: m.timestamp,
    }));
  }

  /**
   * Generates campaign-specific recommendations
   */
  private generateCampaignRecommendations(
    campaign: ActiveCampaign,
    anomalies: Anomaly[],
    fatigueAnalyses: FatigueAnalysis[]
  ): Recommendation[] {
    const recommendations: Recommendation[] = [];
    const expiresAt = new Date(
      Date.now() + this.config.recommendationTtlHours * 60 * 60 * 1000
    ).toISOString();

    // Generate recommendations based on anomalies
    for (const anomaly of anomalies) {
      const rec = this.anomalyToRecommendation(anomaly, campaign, expiresAt);
      if (rec) recommendations.push(rec);
    }

    // Generate recommendations based on fatigue
    for (const fatigue of fatigueAnalyses) {
      if (fatigue.recommendedAction !== 'no_action') {
        recommendations.push({
          id: generateId('rec'),
          brandId: campaign.brandId,
          campaignId: campaign.id,
          creativeId: fatigue.creativeId,
          category: 'creative_refresh',
          priority: fatigue.recommendedAction === 'refresh_now' ? 'urgent' : 'high',
          title: `Creative Fatigue Detected: ${fatigue.recommendedAction.replace('_', ' ')}`,
          description: `Creative fatigue score is ${fatigue.fatigueScore}/100. ${fatigue.evidence.join('. ')}.`,
          expectedImpact: {
            metric: 'engagement_rate',
            currentValue: fatigue.engagementRatioTrend[fatigue.engagementRatioTrend.length - 1] ?? 0,
            projectedValue: (fatigue.engagementRatioTrend[fatigue.engagementRatioTrend.length - 1] ?? 0) * 1.3,
            percentageChange: 30,
          },
          supportingData: {
            fatigueScore: fatigue.fatigueScore,
            daysUntilFatigue: fatigue.daysUntilFatigue,
            trend: fatigue.fatigueTrend,
          },
          relatedAnomalies: [],
          actions: [
            'Review refresh brief for new creative direction',
            'Upload new creative assets',
            'A/B test refreshed creative against current',
          ],
          confidence: fatigue.confidence,
          generatedAt: new Date().toISOString(),
          expiresAt,
          status: 'active',
        });
      }
    }

    // Frequency cap recommendation
    if (campaign.currentMetrics.frequency > 3) {
      recommendations.push({
        id: generateId('rec'),
        brandId: campaign.brandId,
        campaignId: campaign.id,
        category: 'frequency_cap',
        priority: campaign.currentMetrics.frequency > 5 ? 'high' : 'medium',
        title: 'Consider Adjusting Frequency Cap',
        description: `Current frequency of ${campaign.currentMetrics.frequency.toFixed(1)} may lead to ad fatigue and negative brand perception.`,
        expectedImpact: {
          metric: 'frequency',
          currentValue: campaign.currentMetrics.frequency,
          projectedValue: 3,
          percentageChange: -((campaign.currentMetrics.frequency - 3) / campaign.currentMetrics.frequency) * 100,
        },
        supportingData: { currentFrequency: campaign.currentMetrics.frequency },
        relatedAnomalies: anomalies.filter(a => a.type === 'frequency_high').map(a => a.id),
        actions: [
          'Set frequency cap to 3 per week',
          'Expand audience targeting',
          'Add more creative variations',
        ],
        confidence: 0.9,
        generatedAt: new Date().toISOString(),
        expiresAt,
        status: 'active',
      });
    }

    return recommendations;
  }

  /**
   * Converts an anomaly into a recommendation
   */
  private anomalyToRecommendation(
    anomaly: Anomaly,
    campaign: ActiveCampaign,
    expiresAt: string
  ): Recommendation | null {
    const base = {
      id: generateId('rec'),
      brandId: campaign.brandId,
      campaignId: anomaly.campaignId,
      creativeId: anomaly.creativeId,
      relatedAnomalies: [anomaly.id],
      generatedAt: new Date().toISOString(),
      expiresAt,
      status: 'active' as const,
    };

    switch (anomaly.type) {
      case 'ctr_drop':
        return {
          ...base,
          category: 'creative_refresh',
          priority: anomaly.severity === 'critical' ? 'urgent' : 'high',
          title: 'Creative Performance Declining - Refresh Recommended',
          description: anomaly.description,
          expectedImpact: {
            metric: 'ctr',
            currentValue: anomaly.currentValue,
            projectedValue: anomaly.previousValue,
            percentageChange: Math.abs(anomaly.percentageChange),
          },
          supportingData: { anomalyType: anomaly.type, threshold: anomaly.threshold },
          actions: [
            'Test new creative variations',
            'Review audience targeting',
            'Check for competitive pressure',
          ],
          confidence: 0.85,
        };

      case 'cpa_spike':
        return {
          ...base,
          category: 'audience_adjustment',
          priority: anomaly.severity === 'critical' ? 'urgent' : 'high',
          title: 'CPA Spike Detected - Audience Adjustment Suggested',
          description: anomaly.description,
          expectedImpact: {
            metric: 'cpa',
            currentValue: anomaly.currentValue,
            projectedValue: anomaly.previousValue,
            percentageChange: -Math.abs(anomaly.percentageChange),
          },
          supportingData: { anomalyType: anomaly.type, threshold: anomaly.threshold },
          actions: [
            'Review and refine audience targeting',
            'Exclude low-performing segments',
            'Test lookalike audiences',
          ],
          confidence: 0.8,
        };

      case 'roas_decline':
        return {
          ...base,
          category: 'escalation',
          priority: 'urgent',
          title: 'ROAS Declining - Escalation Required',
          description: anomaly.description,
          expectedImpact: {
            metric: 'roas',
            currentValue: anomaly.currentValue,
            projectedValue: anomaly.previousValue,
            percentageChange: Math.abs(anomaly.percentageChange),
          },
          supportingData: { consecutiveDays: this.config.roasDeclineDays },
          actions: [
            'Pause underperforming ad sets',
            'Review bidding strategy',
            'Analyze competitive landscape',
            'Consider campaign restructure',
          ],
          confidence: 0.9,
        };

      case 'frequency_high':
        return {
          ...base,
          category: 'frequency_cap',
          priority: anomaly.severity === 'critical' ? 'high' : 'medium',
          title: 'High Ad Frequency - Creative Rotation Needed',
          description: anomaly.description,
          expectedImpact: {
            metric: 'frequency',
            currentValue: anomaly.currentValue,
            projectedValue: 3,
            percentageChange: -((anomaly.currentValue - 3) / anomaly.currentValue) * 100,
          },
          supportingData: { threshold: anomaly.threshold },
          actions: [
            'Add new creative variations',
            'Expand audience reach',
            'Implement frequency capping',
          ],
          confidence: 0.85,
        };

      default:
        return null;
    }
  }

  /**
   * Calculates campaign performance score
   */
  private calculatePerformanceScore(campaign: ActiveCampaign): number {
    const metrics = campaign.currentMetrics;

    // Weight different metrics
    const ctrScore = Math.min(metrics.ctr / 0.02, 1) * 30; // CTR weight: 30%
    const roasScore = Math.min(metrics.roas / 4, 1) * 40; // ROAS weight: 40%
    const cpaEfficiency = metrics.cpa > 0 ? Math.min(50 / metrics.cpa, 1) * 20 : 0; // CPA weight: 20%
    const engagementScore = Math.min(metrics.engagements / (metrics.impressions / 100), 1) * 10; // Engagement weight: 10%

    return Math.round(ctrScore + roasScore + cpaEfficiency + engagementScore);
  }

  /**
   * Generates dayparting recommendations
   */
  private generateDaypartingRecommendations(
    campaigns: ActiveCampaign[]
  ): DaypartingRecommendation[] {
    const recommendations: DaypartingRecommendation[] = [];

    for (const campaign of campaigns) {
      // Analyze hourly patterns (simulated - in real implementation would use hourly data)
      const hourlyEngagement = new Map<number, number>();

      // Simulate hourly data based on typical patterns
      const baseEngagement = campaign.currentMetrics.engagements / 24;
      for (let hour = 0; hour < 24; hour++) {
        // Peak hours: 9-11 AM, 7-10 PM
        let multiplier = 1;
        if ((hour >= 9 && hour <= 11) || (hour >= 19 && hour <= 22)) {
          multiplier = 1.5 + Math.random() * 0.5;
        } else if (hour >= 0 && hour <= 5) {
          multiplier = 0.3 + Math.random() * 0.2;
        }
        hourlyEngagement.set(hour, baseEngagement * multiplier);
      }

      const optimalHours = findOptimalHours(hourlyEngagement);

      // Day of week patterns
      const dayOfWeekPatterns = [
        { day: 0, multiplier: 0.85 }, // Sunday
        { day: 1, multiplier: 1.0 },
        { day: 2, multiplier: 1.1 },
        { day: 3, multiplier: 1.05 },
        { day: 4, multiplier: 1.0 },
        { day: 5, multiplier: 1.15 }, // Friday
        { day: 6, multiplier: 0.9 }, // Saturday
      ];

      recommendations.push({
        campaignId: campaign.id,
        optimalHours,
        expectedLift: 15, // Estimated 15% lift from dayparting
        confidence: 0.75,
        dayOfWeekPatterns,
      });
    }

    return recommendations;
  }

  /**
   * Generates geo-targeting adjustments
   */
  private generateGeoAdjustments(campaigns: ActiveCampaign[]): GeoAdjustment[] {
    const adjustments: GeoAdjustment[] = [];

    for (const campaign of campaigns) {
      // Generate adjustments for each target geo
      for (const geo of campaign.targetGeos) {
        // Simulate geo performance (in real implementation would use actual geo data)
        const performanceMultiplier = 0.8 + Math.random() * 0.4;
        const currentMultiplier = 1.0;
        const recommendedMultiplier = Math.round(performanceMultiplier * 100) / 100;

        if (Math.abs(recommendedMultiplier - currentMultiplier) > 0.1) {
          adjustments.push({
            campaignId: campaign.id,
            geo,
            currentMultiplier,
            recommendedMultiplier,
            expectedImpact: (recommendedMultiplier - currentMultiplier) * 10, // % impact
            reasoning: recommendedMultiplier > currentMultiplier
              ? `${geo} is outperforming - increase bid`
              : `${geo} is underperforming - decrease bid`,
          });
        }
      }
    }

    return adjustments;
  }

  /**
   * Calculates potential savings from budget reallocation
   */
  private calculatePotentialSavings(budgetPlan: BudgetPlan): number {
    // Estimate savings based on shifting budget to higher performers
    const inefficientSpend = budgetPlan.currentAllocation.reduce((sum, a) => {
      if (a.performanceScore < 50) {
        return sum + a.amount * 0.2; // 20% of budget on underperformers is "saveable"
      }
      return sum;
    }, 0);

    return Math.round(inefficientSpend * 100) / 100;
  }

  /**
   * Generates reasoning for budget reallocation
   */
  private generateBudgetReasoning(
    current: BudgetAllocation[],
    recommended: BudgetAllocation[]
  ): string {
    const increases = recommended.filter((r, i) => r.amount > (current[i]?.amount ?? 0));
    const decreases = recommended.filter((r, i) => r.amount < (current[i]?.amount ?? 0));

    if (increases.length === 0 && decreases.length === 0) {
      return 'Current budget allocation is optimal. No changes recommended.';
    }

    return `Shift budget from ${decreases.length} underperforming campaign(s) to ${increases.length} high-performing campaign(s) to maximize ROAS.`;
  }

  /**
   * Generates a fresh headline for creative refresh
   */
  private generateFreshHeadline(creative: Creative, campaign: ActiveCampaign): string {
    const variations = [
      `Discover Why ${campaign.name.split(' ')[0]} is Trending`,
      `New: ${creative.headline.split(' ').slice(0, 3).join(' ')} and More`,
      `${campaign.objective === 'conversion' ? 'Limited Time:' : 'Introducing:'} ${creative.headline.slice(0, 30)}`,
    ];
    return variations[Math.floor(Math.random() * variations.length)]!;
  }

  /**
   * Generates fresh primary text for creative refresh
   */
  private generateFreshPrimaryText(
    creative: Creative,
    campaign: ActiveCampaign,
    tafpCell?: TAFPCell
  ): string {
    if (tafpCell) {
      return `${tafpCell.angle.hook}. ${tafpCell.theme.name} - crafted for you.`;
    }

    // Use CISE data if available
    if (this.ciseData && this.ciseData.painPoints.length > 0) {
      const topPainPoint = this.ciseData.painPoints[0]!;
      return `Tired of ${topPainPoint.text.toLowerCase()}? We understand. ${creative.primaryText.slice(0, 50)}...`;
    }

    return `${creative.primaryText.slice(0, 100)} - Now even better.`;
  }

  /**
   * Generates a fresh CTA based on campaign objective
   */
  private generateFreshCta(objective: 'awareness' | 'consideration' | 'conversion'): string {
    const ctasByObjective = {
      awareness: ['Learn More', 'Discover Now', 'See How'],
      consideration: ['Get Details', 'Compare Now', 'Explore Options'],
      conversion: ['Shop Now', 'Get Started', 'Claim Offer'],
    };
    const options = ctasByObjective[objective];
    return options[Math.floor(Math.random() * options.length)]!;
  }

  /**
   * Updates engine configuration
   */
  configure(config: Partial<RecommendationEngineConfig>): this {
    this.config = { ...this.config, ...config };
    return this;
  }
}

/**
 * Creates a recommendation engine instance
 */
export function createRecommendationEngine(
  config?: Partial<RecommendationEngineConfig>
): RecommendationEngine {
  return new RecommendationEngine(config);
}
