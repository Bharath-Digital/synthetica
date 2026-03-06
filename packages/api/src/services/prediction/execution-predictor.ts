/**
 * Execution Predictor (Stage 2)
 *
 * Post-production prediction that evaluates actual creative execution quality.
 * Adjusts concept scores based on production quality signals.
 *
 * MVP: Stub implementation with interface defined.
 * Future: Full media analysis, thumbnail scoring, CTA effectiveness.
 */

import type { ConceptPrediction } from './concept-predictor.js';

/**
 * Details about the creative execution
 */
export interface ExecutionDetails {
  /** URL to the produced media (video/image) */
  mediaUrl: string;
  /** Duration in seconds (for video) */
  duration: number | null;
  /** Thumbnail URL */
  thumbnailUrl: string | null;
  /** Call-to-action text */
  callToAction: string;
  /** Landing page URL */
  landingPageUrl: string;
  /** Planned budget in USD */
  budget: number;
  /** Optional: video aspect ratio */
  aspectRatio?: '1:1' | '4:5' | '9:16' | '16:9';
  /** Optional: has captions */
  hasCaptions?: boolean;
  /** Optional: has sound */
  hasSound?: boolean;
  /** Optional: brand logo visible */
  brandLogoVisible?: boolean;
}

/**
 * Execution quality assessment
 */
export interface ExecutionQuality {
  /** Overall quality score (0-100) */
  overallScore: number;
  /** Technical quality (resolution, audio, etc.) */
  technicalScore: number;
  /** Creative execution quality */
  creativeScore: number;
  /** Brand alignment score */
  brandScore: number;
  /** CTA effectiveness score */
  ctaScore: number;
  /** Issues found */
  issues: ExecutionIssue[];
}

/**
 * Issue found in execution
 */
export interface ExecutionIssue {
  /** Issue severity */
  severity: 'high' | 'medium' | 'low';
  /** Issue category */
  category: 'technical' | 'creative' | 'brand' | 'compliance';
  /** Issue description */
  description: string;
  /** Suggested fix */
  suggestion: string;
}

/**
 * Execution prediction output
 */
export interface ExecutionPrediction {
  /** Original concept prediction */
  conceptPrediction: ConceptPrediction;
  /** Execution details evaluated */
  executionDetails: ExecutionDetails;
  /** Execution quality assessment */
  quality: ExecutionQuality;
  /** Adjusted CPS after execution evaluation */
  adjustedCps: number;
  /** Adjusted EPS after execution evaluation */
  adjustedEps: number;
  /** Adjusted composite score */
  adjustedCompositeScore: number;
  /** Adjustment delta (-100 to +100) */
  adjustmentDelta: number;
  /** Final recommendation */
  recommendation: 'launch' | 'revise' | 'hold';
  /** Estimated CPM based on execution quality */
  estimatedCpm: number;
  /** Confidence in execution prediction */
  confidence: number;
}

/**
 * Configuration for ExecutionPredictor
 */
export interface ExecutionPredictorConfig {
  /** OpenAI API key for vision analysis */
  openaiApiKey?: string;
  /** Weight for technical quality */
  technicalWeight?: number;
  /** Weight for creative quality */
  creativeWeight?: number;
  /** Weight for brand alignment */
  brandWeight?: number;
  /** Weight for CTA effectiveness */
  ctaWeight?: number;
}

/** Default quality weights */
const DEFAULT_WEIGHTS = {
  technical: 0.2,
  creative: 0.35,
  brand: 0.25,
  cta: 0.2,
};

/**
 * ExecutionPredictor evaluates produced creative assets.
 *
 * MVP Implementation: Returns concept score with small random adjustment.
 * Future: Full media analysis using vision models.
 *
 * @example
 * ```ts
 * const predictor = new ExecutionPredictor();
 *
 * const prediction = await predictor.predict(conceptPrediction, executionDetails);
 * console.log(prediction.adjustedCompositeScore); // 72.3
 * console.log(prediction.recommendation); // 'launch'
 * ```
 */
export class ExecutionPredictor {
  private readonly weights: typeof DEFAULT_WEIGHTS;
  private readonly openaiApiKey: string | undefined;

  constructor(config: ExecutionPredictorConfig = {}) {
    this.openaiApiKey = config.openaiApiKey;
    this.weights = {
      technical: config.technicalWeight ?? DEFAULT_WEIGHTS.technical,
      creative: config.creativeWeight ?? DEFAULT_WEIGHTS.creative,
      brand: config.brandWeight ?? DEFAULT_WEIGHTS.brand,
      cta: config.ctaWeight ?? DEFAULT_WEIGHTS.cta,
    };
  }

  /**
   * Predicts execution quality and adjusts concept scores.
   *
   * MVP: Stub implementation with small random adjustment.
   *
   * @param conceptPrediction - Original concept prediction
   * @param executionDetails - Execution details to evaluate
   * @returns ExecutionPrediction with adjusted scores
   */
  async predict(
    conceptPrediction: ConceptPrediction,
    executionDetails: ExecutionDetails
  ): Promise<ExecutionPrediction> {
    // MVP: Stub implementation
    // Generate small random adjustment (-10 to +10)
    const adjustment = this.generateMvpAdjustment(executionDetails);

    const quality = this.generateMvpQuality(executionDetails);

    const adjustedCps = this.clamp(conceptPrediction.cps + adjustment, 0, 100);
    const adjustedEps = this.clamp(conceptPrediction.eps + adjustment, 0, 100);
    const adjustedCompositeScore = (adjustedCps + adjustedEps) / 2;

    const recommendation = this.determineRecommendation(adjustedCompositeScore, quality);
    const estimatedCpm = this.estimateCpm(adjustedCompositeScore, executionDetails);

    return {
      conceptPrediction,
      executionDetails,
      quality,
      adjustedCps: Math.round(adjustedCps * 10) / 10,
      adjustedEps: Math.round(adjustedEps * 10) / 10,
      adjustedCompositeScore: Math.round(adjustedCompositeScore * 10) / 10,
      adjustmentDelta: Math.round(adjustment * 10) / 10,
      recommendation,
      estimatedCpm: Math.round(estimatedCpm * 100) / 100,
      confidence: 0.5, // Low confidence for MVP stub
    };
  }

  /**
   * Generates MVP adjustment based on simple heuristics.
   */
  private generateMvpAdjustment(details: ExecutionDetails): number {
    let adjustment = 0;

    // Positive signals
    if (details.hasCaptions) adjustment += 2;
    if (details.brandLogoVisible) adjustment += 1;
    if (details.aspectRatio === '9:16') adjustment += 2; // Mobile-first
    if (details.callToAction.length > 0 && details.callToAction.length <= 20) adjustment += 2;

    // Negative signals
    if (!details.thumbnailUrl) adjustment -= 2;
    if (details.duration && details.duration > 60) adjustment -= 3; // Too long

    // Add small random noise (-3 to +3)
    const noise = (Math.random() - 0.5) * 6;
    adjustment += noise;

    return this.clamp(adjustment, -10, 10);
  }

  /**
   * Generates MVP quality assessment.
   */
  private generateMvpQuality(details: ExecutionDetails): ExecutionQuality {
    const issues: ExecutionIssue[] = [];

    // Technical score based on presence of media
    let technicalScore = 70;
    if (!details.mediaUrl) {
      technicalScore = 0;
      issues.push({
        severity: 'high',
        category: 'technical',
        description: 'No media URL provided',
        suggestion: 'Upload the creative asset',
      });
    }

    // Creative score based on duration (for video)
    let creativeScore = 70;
    if (details.duration) {
      if (details.duration >= 15 && details.duration <= 30) {
        creativeScore = 80;
      } else if (details.duration > 60) {
        creativeScore = 50;
        issues.push({
          severity: 'medium',
          category: 'creative',
          description: 'Video duration exceeds recommended 60 seconds',
          suggestion: 'Consider creating a shorter cut for better engagement',
        });
      }
    }

    // Brand score based on logo visibility
    let brandScore = 70;
    if (details.brandLogoVisible === false) {
      brandScore = 50;
      issues.push({
        severity: 'low',
        category: 'brand',
        description: 'Brand logo not visible',
        suggestion: 'Add brand logo in first 3 seconds for better recall',
      });
    }

    // CTA score based on CTA presence and length
    let ctaScore = 70;
    if (!details.callToAction) {
      ctaScore = 30;
      issues.push({
        severity: 'high',
        category: 'creative',
        description: 'No call-to-action provided',
        suggestion: 'Add a clear, actionable CTA',
      });
    } else if (details.callToAction.length > 30) {
      ctaScore = 50;
      issues.push({
        severity: 'medium',
        category: 'creative',
        description: 'CTA is too long',
        suggestion: 'Keep CTA under 20 characters for better readability',
      });
    }

    const overallScore =
      technicalScore * this.weights.technical +
      creativeScore * this.weights.creative +
      brandScore * this.weights.brand +
      ctaScore * this.weights.cta;

    return {
      overallScore: Math.round(overallScore * 10) / 10,
      technicalScore,
      creativeScore,
      brandScore,
      ctaScore,
      issues,
    };
  }

  /**
   * Determines launch recommendation based on adjusted score and quality.
   */
  private determineRecommendation(
    compositeScore: number,
    quality: ExecutionQuality
  ): 'launch' | 'revise' | 'hold' {
    const hasHighSeverityIssues = quality.issues.some((i) => i.severity === 'high');

    if (hasHighSeverityIssues) {
      return 'hold';
    }

    if (compositeScore >= 60 && quality.overallScore >= 60) {
      return 'launch';
    }

    return 'revise';
  }

  /**
   * Estimates CPM based on composite score and execution details.
   */
  private estimateCpm(compositeScore: number, details: ExecutionDetails): number {
    // Base CPM varies by format (rough estimates for India market)
    let baseCpm = 50; // INR

    // Adjust based on aspect ratio (mobile formats typically have lower CPM)
    if (details.aspectRatio === '9:16') {
      baseCpm = 40;
    } else if (details.aspectRatio === '1:1') {
      baseCpm = 45;
    }

    // Higher quality = lower CPM (better performance = better auction prices)
    const qualityMultiplier = 1 - (compositeScore - 50) / 200; // 0.75 to 1.25

    return baseCpm * qualityMultiplier;
  }

  /**
   * Clamps value to range.
   */
  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  /**
   * Future: Analyzes media using vision model.
   * Not implemented in MVP.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private async analyzeMedia(_mediaUrl: string): Promise<ExecutionQuality> {
    // TODO: Implement vision model analysis
    // - Analyze thumbnail quality
    // - Detect brand elements
    // - Check text readability
    // - Assess visual composition
    throw new Error('Media analysis not implemented in MVP');
  }
}

/**
 * Quick execution prediction with defaults.
 */
export async function predictExecution(
  conceptPrediction: ConceptPrediction,
  executionDetails: ExecutionDetails,
  config?: ExecutionPredictorConfig
): Promise<ExecutionPrediction> {
  const predictor = new ExecutionPredictor(config);
  return predictor.predict(conceptPrediction, executionDetails);
}
