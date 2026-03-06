/**
 * Retroactive Predictor for Shadow Mode
 *
 * Runs the prediction pipeline on historical ads WITHOUT revealing
 * actual performance data to the model. This ensures fair validation
 * of prediction accuracy.
 */

import type { PersonaConfig, Prediction } from '@synthetica/shared';
import type { IngestedCampaign } from './campaign-ingester';

/**
 * CISE Pack data structure for context
 */
export interface CISEPackData {
  /** Category being analyzed */
  category: string;
  /** Key themes extracted from CISE */
  themes: CISETheme[];
  /** Competitor insights */
  competitorInsights: CompetitorInsight[];
  /** Cultural signals */
  culturalSignals: CulturalSignal[];
  /** Category-specific benchmarks */
  benchmarks: CategoryBenchmarks;
}

export interface CISETheme {
  id: string;
  name: string;
  liftPotential: number;
  fatigueRisk: number;
  relevanceScore: number;
}

export interface CompetitorInsight {
  competitor: string;
  theme: string;
  estimatedShare: number;
  trend: 'growing' | 'stable' | 'declining';
}

export interface CulturalSignal {
  signal: string;
  relevance: number;
  source: string;
}

export interface CategoryBenchmarks {
  avgCtr: number;
  avgConversionRate: number;
  avgRoas: number;
  topPerformerCtr: number;
  topPerformerRoas: number;
}

/**
 * Jury verdict for a single persona
 */
export interface JuryVerdict {
  personaId: string;
  personaName: string;
  cps: number;
  eps: number;
  reasoning: string;
  strengths: string[];
  weaknesses: string[];
  confidence: number;
}

/**
 * Shadow prediction extends standard Prediction with actual performance
 */
export interface ShadowPrediction extends Omit<Prediction, 'actualPerformance'> {
  /** Original ingested campaign ID */
  ingestedCampaignId: string;
  /** Creative Potential Score (0-100) */
  cps: number;
  /** Engagement Potential Score (0-100) */
  eps: number;
  /** Individual jury verdicts */
  juryVerdicts: JuryVerdict[];
  /** Consensus reasoning */
  consensusReason: string;
  /** Dissenting opinions */
  dissent: string[];
  /** Actual CTR from historical data */
  actualCTR: number;
  /** Actual conversion rate from historical data */
  actualConversionRate: number;
  /** Actual ROAS from historical data */
  actualROAS: number;
  /** Prediction error metrics */
  predictionError: PredictionError;
  /** Rank among predictions in this batch */
  rank: number;
}

/**
 * Prediction error metrics
 */
export interface PredictionError {
  /** Absolute error on CTR prediction */
  ctrError: number;
  /** Absolute error on conversion rate prediction */
  conversionRateError: number;
  /** Absolute error on ROAS prediction */
  roasError: number;
  /** Combined weighted error */
  compositeError: number;
  /** Direction of error: over-predicted or under-predicted */
  direction: 'over' | 'under' | 'accurate';
}

/**
 * Prediction configuration
 */
interface PredictionConfig {
  /** Weight for CPS in composite score */
  cpsWeight: number;
  /** Weight for EPS in composite score */
  epsWeight: number;
  /** Minimum jury consensus threshold */
  minConsensus: number;
}

const DEFAULT_CONFIG: PredictionConfig = {
  cpsWeight: 0.4,
  epsWeight: 0.6,
  minConsensus: 0.6,
};

/**
 * Runs predictions on historical campaigns for validation
 */
export class RetroactivePredictor {
  private readonly config: PredictionConfig;

  constructor(config: Partial<PredictionConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Generate a prediction for a historical campaign
   *
   * IMPORTANT: This method simulates prediction WITHOUT access to
   * actual performance data. The actual metrics are only attached
   * AFTER prediction for comparison purposes.
   *
   * @param campaign - The ingested historical campaign
   * @param jury - Array of persona configurations for the jury
   * @param packData - CISE pack data for context
   * @returns Shadow prediction with actual vs predicted comparison
   */
  predict(
    campaign: IngestedCampaign,
    jury: PersonaConfig[],
    packData: CISEPackData
  ): ShadowPrediction {
    // Step 1: Simulate jury verdicts based on campaign content (NOT actuals)
    const juryVerdicts = this.simulateJuryVerdicts(campaign, jury, packData);

    // Step 2: Calculate consensus scores
    const { cps, eps, consensus, consensusReason, dissent } =
      this.calculateConsensus(juryVerdicts);

    // Step 3: Calculate composite score
    const compositeScore =
      cps * this.config.cpsWeight + eps * this.config.epsWeight;

    // Step 4: Calculate percentile rank (will be recalculated in batch)
    const percentileRank = compositeScore;

    // Step 5: NOW attach actual performance (only for comparison)
    const predictionError = this.calculatePredictionError(
      compositeScore,
      campaign
    );

    return {
      id: this.generateId(),
      sessionId: `shadow_${campaign.brandId}`,
      ingestedCampaignId: campaign.id,
      angle: this.extractAngle(campaign.adText),
      format: campaign.format,
      personaType: campaign.targetAudience,
      stage: this.inferStage(campaign),
      score: compositeScore,
      compositeScore,
      cps,
      eps,
      percentileRank,
      juryConsensus: consensus,
      juryDetails: {
        votes: juryVerdicts.map((v) => ({
          personaId: v.personaId,
          score: (v.cps + v.eps) / 2,
          reasoning: v.reasoning,
        })),
        consensusReason: consensusReason,
        dissent,
      },
      juryVerdicts,
      consensusReason,
      dissent,
      briefCard: undefined,
      actualCTR: campaign.rawMetrics.ctr,
      actualConversionRate: campaign.rawMetrics.conversionRate,
      actualROAS: campaign.rawMetrics.roas,
      predictionError,
      rank: 0, // Will be set during batch ranking
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Predict for multiple campaigns and assign ranks
   */
  predictBatch(
    campaigns: IngestedCampaign[],
    jury: PersonaConfig[],
    packData: CISEPackData
  ): ShadowPrediction[] {
    // Generate predictions
    const predictions = campaigns.map((campaign) =>
      this.predict(campaign, jury, packData)
    );

    // Sort by composite score and assign ranks
    predictions.sort((a, b) => (b.compositeScore ?? 0) - (a.compositeScore ?? 0));

    predictions.forEach((pred, index) => {
      pred.rank = index + 1;
      pred.percentileRank =
        ((predictions.length - index) / predictions.length) * 100;
    });

    return predictions;
  }

  /**
   * Simulate jury verdicts based on campaign content
   *
   * This is a simplified simulation - in production, this would
   * use LLM-based persona evaluation
   */
  private simulateJuryVerdicts(
    campaign: IngestedCampaign,
    jury: PersonaConfig[],
    packData: CISEPackData
  ): JuryVerdict[] {
    return jury.map((persona) => {
      // Calculate relevance based on persona-audience match
      const relevanceScore = this.calculateRelevance(
        persona,
        campaign.targetAudience
      );

      // Calculate creative potential based on ad content
      const cps = this.evaluateCreativePotential(
        campaign,
        persona,
        packData
      );

      // Calculate engagement potential
      const eps = this.evaluateEngagementPotential(
        campaign,
        persona,
        packData
      );

      // Generate reasoning
      const { reasoning, strengths, weaknesses } = this.generateReasoning(
        campaign,
        persona,
        cps,
        eps
      );

      return {
        personaId: persona.id,
        personaName: persona.personaJson.name,
        cps: cps * relevanceScore,
        eps: eps * relevanceScore,
        reasoning,
        strengths,
        weaknesses,
        confidence: persona.calibrationScore ?? 0.5,
      };
    });
  }

  /**
   * Calculate persona relevance to target audience
   */
  private calculateRelevance(
    persona: PersonaConfig,
    targetAudience: string
  ): number {
    const personaDef = persona.personaJson;
    const target = targetAudience.toLowerCase();

    let relevance = 0.5; // Base relevance

    // Check for demographic matches
    if (target.includes(personaDef.gender.toLowerCase())) {
      relevance += 0.1;
    }

    // Check for age range mentions
    const ageRanges = target.match(/\d{2}-\d{2}/g);
    if (ageRanges) {
      for (const range of ageRanges) {
        const [minStr, maxStr] = range.split('-');
        const min = Number(minStr);
        const max = Number(maxStr);
        if (min !== undefined && max !== undefined && personaDef.age >= min && personaDef.age <= max) {
          relevance += 0.15;
          break;
        }
      }
    }

    // Check for interest overlaps
    const interests = personaDef.psychographics.interests;
    for (const interest of interests) {
      if (target.includes(interest.toLowerCase())) {
        relevance += 0.05;
      }
    }

    // Check for NCCS/income mentions
    if (
      target.includes(personaDef.nccs.toLowerCase()) ||
      target.includes(personaDef.income.toLowerCase())
    ) {
      relevance += 0.1;
    }

    return Math.min(1, relevance);
  }

  /**
   * Evaluate creative potential of the ad
   */
  private evaluateCreativePotential(
    campaign: IngestedCampaign,
    persona: PersonaConfig,
    packData: CISEPackData
  ): number {
    let score = 50; // Base score

    const adText = campaign.adText.toLowerCase();
    const personaDef = persona.personaJson;

    // Check theme alignment
    for (const theme of packData.themes) {
      if (adText.includes(theme.name.toLowerCase())) {
        score += theme.liftPotential * 10;
        score -= theme.fatigueRisk * 5;
      }
    }

    // Check for pain point addressing
    for (const painPoint of personaDef.psychographics.painPoints) {
      if (adText.includes(painPoint.toLowerCase())) {
        score += 8;
      }
    }

    // Check for value alignment
    for (const value of personaDef.psychographics.values) {
      if (adText.includes(value.toLowerCase())) {
        score += 5;
      }
    }

    // Format bonus
    if (campaign.mediaType === 'video') {
      score += 5;
    }
    if (campaign.format === 'carousel') {
      score += 3;
    }

    // Cultural signal bonus
    for (const signal of packData.culturalSignals) {
      if (adText.includes(signal.signal.toLowerCase())) {
        score += signal.relevance * 5;
      }
    }

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Evaluate engagement potential of the ad
   */
  private evaluateEngagementPotential(
    campaign: IngestedCampaign,
    persona: PersonaConfig,
    packData: CISEPackData
  ): number {
    let score = 50; // Base score

    const adText = campaign.adText.toLowerCase();
    const personaDef = persona.personaJson;

    // Check for trigger alignment
    for (const trigger of personaDef.buyingBehavior.triggers) {
      if (adText.includes(trigger.toLowerCase())) {
        score += 10;
      }
    }

    // Check for barrier mitigation
    for (const barrier of personaDef.buyingBehavior.barriers) {
      // Look for negations of barriers
      const barrierLower = barrier.toLowerCase();
      if (
        adText.includes(`no ${barrierLower}`) ||
        adText.includes(`without ${barrierLower}`) ||
        adText.includes(`free ${barrierLower}`)
      ) {
        score += 8;
      }
    }

    // Check channel preference alignment
    const platformChannelMap: Record<string, string[]> = {
      meta: ['social media', 'facebook', 'instagram'],
      google: ['search', 'online'],
      youtube: ['video', 'youtube'],
      tiktok: ['social media', 'video'],
      linkedin: ['professional', 'linkedin'],
    };

    const platformChannels = platformChannelMap[campaign.platform] || [];
    for (const channel of personaDef.buyingBehavior.preferredChannels) {
      if (platformChannels.some((pc) => channel.toLowerCase().includes(pc))) {
        score += 5;
      }
    }

    // Ad text length optimization
    const wordCount = adText.split(/\s+/).length;
    if (wordCount >= 10 && wordCount <= 30) {
      score += 5; // Optimal length
    } else if (wordCount > 50) {
      score -= 5; // Too long
    }

    // Call-to-action presence
    const ctaPatterns = [
      'shop now',
      'buy now',
      'learn more',
      'sign up',
      'get started',
      'try free',
      'download',
      'subscribe',
    ];
    for (const cta of ctaPatterns) {
      if (adText.includes(cta)) {
        score += 5;
        break;
      }
    }

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Calculate consensus from jury verdicts
   */
  private calculateConsensus(verdicts: JuryVerdict[]): {
    cps: number;
    eps: number;
    consensus: number;
    consensusReason: string;
    dissent: string[];
  } {
    if (verdicts.length === 0) {
      return {
        cps: 0,
        eps: 0,
        consensus: 0,
        consensusReason: 'No jury verdicts',
        dissent: [],
      };
    }

    // Weight by confidence
    const totalConfidence = verdicts.reduce((sum, v) => sum + v.confidence, 0);

    const cps =
      verdicts.reduce((sum, v) => sum + v.cps * v.confidence, 0) /
      totalConfidence;

    const eps =
      verdicts.reduce((sum, v) => sum + v.eps * v.confidence, 0) /
      totalConfidence;

    // Calculate consensus as inverse of variance
    const avgScore = (cps + eps) / 2;
    const variance =
      verdicts.reduce((sum, v) => {
        const score = (v.cps + v.eps) / 2;
        return sum + Math.pow(score - avgScore, 2);
      }, 0) / verdicts.length;

    const consensus = Math.max(0, 1 - variance / 1000);

    // Identify dissent
    const dissent: string[] = [];
    for (const verdict of verdicts) {
      const score = (verdict.cps + verdict.eps) / 2;
      if (Math.abs(score - avgScore) > 20) {
        dissent.push(
          `${verdict.personaName}: ${score > avgScore ? 'more positive' : 'more negative'} - ${verdict.reasoning}`
        );
      }
    }

    // Generate consensus reason
    const topStrengths = verdicts
      .flatMap((v) => v.strengths)
      .slice(0, 3)
      .join(', ');
    const consensusReason = `Jury consensus at ${(consensus * 100).toFixed(0)}% based on: ${topStrengths || 'general evaluation'}`;

    return { cps, eps, consensus, consensusReason, dissent };
  }

  /**
   * Generate reasoning for a verdict
   */
  private generateReasoning(
    campaign: IngestedCampaign,
    persona: PersonaConfig,
    cps: number,
    eps: number
  ): { reasoning: string; strengths: string[]; weaknesses: string[] } {
    const strengths: string[] = [];
    const weaknesses: string[] = [];

    if (cps > 60) {
      strengths.push('Creative aligns with category themes');
    } else if (cps < 40) {
      weaknesses.push('Creative lacks category relevance');
    }

    if (eps > 60) {
      strengths.push('Strong engagement potential for target audience');
    } else if (eps < 40) {
      weaknesses.push('Limited engagement signals');
    }

    if (campaign.mediaType === 'video') {
      strengths.push('Video format preferred by audience');
    }

    if (campaign.format === 'carousel') {
      strengths.push('Multi-image format allows storytelling');
    }

    const avgScore = (cps + eps) / 2;
    const reasoning =
      avgScore > 60
        ? `${persona.personaJson.name} would likely engage positively with this ad`
        : avgScore > 40
          ? `${persona.personaJson.name} shows moderate interest in this ad`
          : `${persona.personaJson.name} may not respond well to this ad`;

    return { reasoning, strengths, weaknesses };
  }

  /**
   * Calculate prediction error against actual performance
   */
  private calculatePredictionError(
    compositeScore: number,
    campaign: IngestedCampaign
  ): PredictionError {
    // Normalize composite score to expected CTR/conversion ranges
    const predictedCtr = (compositeScore / 100) * 0.05; // Max 5% CTR
    const predictedConvRate = (compositeScore / 100) * 0.1; // Max 10% conv
    const predictedRoas = (compositeScore / 100) * 10; // Max 10x ROAS

    const ctrError = Math.abs(predictedCtr - campaign.rawMetrics.ctr);
    const conversionRateError = Math.abs(
      predictedConvRate - campaign.rawMetrics.conversionRate
    );
    const roasError = Math.abs(predictedRoas - campaign.rawMetrics.roas);

    // Weighted composite error
    const compositeError =
      ctrError * 0.3 + conversionRateError * 0.4 + roasError * 0.3;

    // Determine direction
    const actualNormalized =
      (campaign.rawMetrics.ctr / 0.05) * 0.3 +
      (campaign.rawMetrics.conversionRate / 0.1) * 0.4 +
      (campaign.rawMetrics.roas / 10) * 0.3;

    const predictedNormalized = compositeScore / 100;

    let direction: PredictionError['direction'];
    if (Math.abs(predictedNormalized - actualNormalized) < 0.1) {
      direction = 'accurate';
    } else if (predictedNormalized > actualNormalized) {
      direction = 'over';
    } else {
      direction = 'under';
    }

    return {
      ctrError,
      conversionRateError,
      roasError,
      compositeError,
      direction,
    };
  }

  /**
   * Extract the main angle from ad text
   */
  private extractAngle(adText: string): string {
    // Simple extraction: first sentence or first 50 chars
    const firstSentence = adText.split(/[.!?]/)[0] ?? '';
    return firstSentence.length > 50
      ? firstSentence.substring(0, 50) + '...'
      : firstSentence;
  }

  /**
   * Infer prediction stage from campaign characteristics
   * Maps to PredictionStage: 'concept' | 'execution' | 'composite'
   */
  private inferStage(
    campaign: IngestedCampaign
  ): 'concept' | 'execution' | 'composite' {
    const adText = campaign.adText.toLowerCase();

    // Composite stage - direct response/conversion focused ads
    if (
      adText.includes('buy now') ||
      adText.includes('shop now') ||
      adText.includes('limited time') ||
      adText.includes('% off') ||
      adText.includes('discount')
    ) {
      return 'composite';
    }

    // Execution stage - mid-funnel consideration ads
    if (
      adText.includes('learn more') ||
      adText.includes('compare') ||
      adText.includes('features') ||
      adText.includes('why choose')
    ) {
      return 'execution';
    }

    // Default to concept stage - awareness/top-funnel
    return 'concept';
  }

  /**
   * Generate unique identifier
   */
  private generateId(): string {
    return `shp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }
}
