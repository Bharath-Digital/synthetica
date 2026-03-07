/**
 * Execution Predictor (Stage 2)
 *
 * Post-production prediction that evaluates actual creative execution quality
 * using GPT-4o Vision API. Adjusts concept scores based on production quality signals.
 *
 * Analyzes:
 * - Visual quality: composition, color contrast, text readability, brand consistency
 * - Production quality: resolution, lighting, professional vs amateur
 * - Audio quality: clarity, mixing, music selection (for video)
 * - Pacing: scene timing, attention retention (for video)
 * - CTA effectiveness: visibility, urgency, placement
 * - Thumbnail appeal: click-worthiness, curiosity gap, emotional resonance
 *
 * Stage 2 Gate Logic:
 * - Compares execution against original concept prediction scores
 * - Returns execution_score (0-100) + delta from concept score
 * - Detects execution drift (concept was strong but execution weakened it)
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
 * Visual quality sub-scores from vision analysis
 */
export interface VisualQualityScores {
  /** Rule of thirds, focal point placement (0-100) */
  composition: number;
  /** Color harmony and contrast (0-100) */
  colorContrast: number;
  /** Text clarity and legibility (0-100) */
  textReadability: number;
  /** Visual brand alignment (0-100) */
  brandConsistency: number;
}

/**
 * Production quality sub-scores
 */
export interface ProductionQualityScores {
  /** Image/video resolution assessment (0-100) */
  resolution: number;
  /** Lighting quality (0-100) */
  lighting: number;
  /** Professional vs amateur look (0-100) */
  professional: number;
}

/**
 * Audio quality sub-scores (for video)
 */
export interface AudioQualityScores {
  /** Voice clarity and audibility (0-100) */
  clarity: number;
  /** Audio mixing and balance (0-100) */
  mixing: number;
  /** Music selection appropriateness (0-100) */
  musicSelection: number;
}

/**
 * Pacing sub-scores (for video)
 */
export interface PacingScores {
  /** Scene timing and transitions (0-100) */
  sceneTiming: number;
  /** Attention retention / hook effectiveness (0-100) */
  attentionRetention: number;
  /** Overall flow and rhythm (0-100) */
  flow: number;
}

/**
 * CTA effectiveness sub-scores
 */
export interface CTAEffectivenessScores {
  /** Button/CTA visual prominence (0-100) */
  visibility: number;
  /** Urgency language effectiveness (0-100) */
  urgency: number;
  /** CTA placement optimization (0-100) */
  placement: number;
}

/**
 * Thumbnail appeal sub-scores (for video)
 */
export interface ThumbnailAppealScores {
  /** Overall click-worthiness (0-100) */
  clickWorthiness: number;
  /** Curiosity gap created (0-100) */
  curiosityGap: number;
  /** Emotional resonance (0-100) */
  emotionalResonance: number;
}

/**
 * Complete vision analysis result
 */
export interface VisionAnalysisResult {
  visualQuality: VisualQualityScores;
  productionQuality: ProductionQualityScores;
  audioQuality: AudioQualityScores;
  pacing: PacingScores;
  ctaEffectiveness: CTAEffectivenessScores;
  thumbnailAppeal: ThumbnailAppealScores;
  /** Overall execution score (0-100) */
  compositeScore: number;
  /** Specific improvement recommendations */
  recommendations: string[];
  /** Detailed reasoning from vision model */
  reasoning: string;
}

/**
 * Execution drift analysis
 */
export interface ExecutionDrift {
  /** Whether significant drift was detected */
  detected: boolean;
  /** Delta from concept score (negative = execution weakened concept) */
  delta: number;
  /** Drift severity: 'none' | 'minor' | 'moderate' | 'severe' */
  severity: 'none' | 'minor' | 'moderate' | 'severe';
  /** Areas where execution diverged from concept strength */
  driftAreas: string[];
  /** Specific recommendations to realign execution */
  realignmentSuggestions: string[];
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
  /** Execution score (0-100) */
  executionScore: number;
  /** Adjusted CPS after execution evaluation */
  adjustedCps: number;
  /** Adjusted EPS after execution evaluation */
  adjustedEps: number;
  /** Adjusted composite score */
  adjustedCompositeScore: number;
  /** Adjustment delta (-100 to +100) */
  adjustmentDelta: number;
  /** Delta from original concept score */
  conceptDelta: number;
  /** Execution drift analysis */
  drift: ExecutionDrift;
  /** Final recommendation */
  recommendation: 'launch' | 'revise' | 'hold';
  /** Estimated CPM based on execution quality */
  estimatedCpm: number;
  /** Confidence in execution prediction */
  confidence: number;
  /** Vision analysis result (when available) */
  visionAnalysis?: VisionAnalysisResult;
}

/**
 * Calibrated weights for composite scoring
 */
export interface CalibrationWeights {
  /** Weight for concept score (CPS/EPS) */
  conceptWeight: number;
  /** Weight for execution score */
  executionWeight: number;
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
  /** Calibration weights for concept vs execution */
  calibrationWeights?: CalibrationWeights;
}

/** Default quality weights */
const DEFAULT_WEIGHTS = {
  technical: 0.2,
  creative: 0.35,
  brand: 0.25,
  cta: 0.2,
};

/** Default calibration weights */
const DEFAULT_CALIBRATION_WEIGHTS: CalibrationWeights = {
  conceptWeight: 0.6,
  executionWeight: 0.4,
};

/**
 * GPT-4o Vision response structure
 */
interface VisionAPIResponse {
  visualQuality: {
    composition: number;
    colorContrast: number;
    textReadability: number;
    brandConsistency: number;
  };
  productionQuality: {
    resolution: number;
    lighting: number;
    professional: number;
  };
  audioQuality: {
    clarity: number;
    mixing: number;
    musicSelection: number;
  };
  pacing: {
    sceneTiming: number;
    attentionRetention: number;
    flow: number;
  };
  ctaEffectiveness: {
    visibility: number;
    urgency: number;
    placement: number;
  };
  thumbnailAppeal: {
    clickWorthiness: number;
    curiosityGap: number;
    emotionalResonance: number;
  };
  recommendations: string[];
  reasoning: string;
}

/**
 * ExecutionPredictor evaluates produced creative assets using GPT-4o Vision.
 *
 * @example
 * ```ts
 * const predictor = new ExecutionPredictor({
 *   openaiApiKey: env.OPENAI_API_KEY,
 * });
 *
 * const prediction = await predictor.predict(conceptPrediction, executionDetails);
 * console.log(prediction.adjustedCompositeScore); // 72.3
 * console.log(prediction.visionAnalysis?.recommendations);
 * ```
 */
export class ExecutionPredictor {
  private readonly weights: typeof DEFAULT_WEIGHTS;
  private readonly openaiApiKey: string | undefined;
  private readonly calibrationWeights: CalibrationWeights;

  constructor(config: ExecutionPredictorConfig = {}) {
    this.openaiApiKey = config.openaiApiKey;
    this.weights = {
      technical: config.technicalWeight ?? DEFAULT_WEIGHTS.technical,
      creative: config.creativeWeight ?? DEFAULT_WEIGHTS.creative,
      brand: config.brandWeight ?? DEFAULT_WEIGHTS.brand,
      cta: config.ctaWeight ?? DEFAULT_WEIGHTS.cta,
    };
    this.calibrationWeights =
      config.calibrationWeights ?? DEFAULT_CALIBRATION_WEIGHTS;
  }

  /**
   * Predicts execution quality and adjusts concept scores.
   * Uses GPT-4o Vision when API key is available, falls back to heuristics.
   *
   * @param conceptPrediction - Original concept prediction
   * @param executionDetails - Execution details to evaluate
   * @returns ExecutionPrediction with adjusted scores
   */
  async predict(
    conceptPrediction: ConceptPrediction,
    executionDetails: ExecutionDetails
  ): Promise<ExecutionPrediction> {
    let visionAnalysis: VisionAnalysisResult | undefined;
    let quality: ExecutionQuality;

    // Try vision analysis if API key is available
    if (this.openaiApiKey && executionDetails.mediaUrl) {
      try {
        visionAnalysis = await this.analyzeWithVision(
          executionDetails.mediaUrl,
          executionDetails.thumbnailUrl,
          executionDetails.callToAction,
          executionDetails.duration !== null
        );
        quality = this.convertVisionToQuality(visionAnalysis);
      } catch (error) {
        console.warn('[ExecutionPredictor] Vision analysis failed, using heuristics:', error);
        quality = this.generateHeuristicQuality(executionDetails);
      }
    } else {
      quality = this.generateHeuristicQuality(executionDetails);
    }

    // Calculate execution score (0-100)
    const executionScore = quality.overallScore;
    const conceptScore = conceptPrediction.compositeScore;

    // Calculate concept delta (how much execution differs from concept)
    const conceptDelta = executionScore - conceptScore;

    // Detect execution drift
    const drift = this.detectExecutionDrift(conceptPrediction, quality, visionAnalysis);

    // Calculate adjusted scores using calibration weights
    const adjustedCompositeScore =
      conceptScore * this.calibrationWeights.conceptWeight +
      executionScore * this.calibrationWeights.executionWeight;

    // Calculate adjustment delta based on execution impact
    const adjustment = (executionScore - 70) * this.calibrationWeights.executionWeight;

    const adjustedCps = this.clamp(conceptPrediction.cps + adjustment, 0, 100);
    const adjustedEps = this.clamp(conceptPrediction.eps + adjustment, 0, 100);

    const recommendation = this.determineRecommendation(adjustedCompositeScore, quality);
    const estimatedCpm = this.estimateCpm(adjustedCompositeScore, executionDetails);

    // Confidence is higher with vision analysis
    const confidence = visionAnalysis ? 0.85 : 0.5;

    return {
      conceptPrediction,
      executionDetails,
      quality,
      executionScore: Math.round(executionScore * 10) / 10,
      adjustedCps: Math.round(adjustedCps * 10) / 10,
      adjustedEps: Math.round(adjustedEps * 10) / 10,
      adjustedCompositeScore: Math.round(adjustedCompositeScore * 10) / 10,
      adjustmentDelta: Math.round(adjustment * 10) / 10,
      conceptDelta: Math.round(conceptDelta * 10) / 10,
      drift,
      recommendation,
      estimatedCpm: Math.round(estimatedCpm * 100) / 100,
      confidence,
      visionAnalysis,
    };
  }

  /**
   * Detects execution drift - when execution quality diverges from concept strength.
   */
  private detectExecutionDrift(
    conceptPrediction: ConceptPrediction,
    quality: ExecutionQuality,
    visionAnalysis?: VisionAnalysisResult
  ): ExecutionDrift {
    const conceptScore = conceptPrediction.compositeScore;
    const executionScore = quality.overallScore;
    const delta = executionScore - conceptScore;

    // Determine drift severity based on delta magnitude
    let severity: ExecutionDrift['severity'] = 'none';
    if (Math.abs(delta) >= 20) {
      severity = 'severe';
    } else if (Math.abs(delta) >= 12) {
      severity = 'moderate';
    } else if (Math.abs(delta) >= 5) {
      severity = 'minor';
    }

    const driftAreas: string[] = [];
    const realignmentSuggestions: string[] = [];

    // Identify specific drift areas when execution underperforms concept
    if (delta < -5) {
      // Concept was strong but execution weakened it
      if (quality.technicalScore < 60) {
        driftAreas.push('technical_quality');
        realignmentSuggestions.push('Improve technical quality: resolution, lighting, audio');
      }
      if (quality.creativeScore < 60) {
        driftAreas.push('creative_execution');
        realignmentSuggestions.push('Enhance creative execution: composition, visual appeal');
      }
      if (quality.brandScore < 60) {
        driftAreas.push('brand_consistency');
        realignmentSuggestions.push('Strengthen brand elements: logo placement, brand colors');
      }
      if (quality.ctaScore < 60) {
        driftAreas.push('cta_effectiveness');
        realignmentSuggestions.push('Make CTA more prominent and compelling');
      }

      // Add vision-specific drift areas
      if (visionAnalysis) {
        if (visionAnalysis.pacing.attentionRetention < 60) {
          driftAreas.push('pacing');
          realignmentSuggestions.push('Improve pacing: tighter cuts, stronger hook in first 3 seconds');
        }
        if (visionAnalysis.audioQuality.clarity < 60) {
          driftAreas.push('audio_quality');
          realignmentSuggestions.push('Enhance audio: clearer voiceover, better mixing');
        }
      }
    }

    return {
      detected: Math.abs(delta) >= 5,
      delta: Math.round(delta * 10) / 10,
      severity,
      driftAreas,
      realignmentSuggestions,
    };
  }

  /**
   * Analyzes creative execution using GPT-4o Vision API.
   * CF Workers compatible - uses fetch.
   */
  private async analyzeWithVision(
    mediaUrl: string,
    thumbnailUrl: string | null,
    callToAction: string,
    isVideo: boolean = false
  ): Promise<VisionAnalysisResult> {
    if (!this.openaiApiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const imageUrl = thumbnailUrl || mediaUrl;
    const prompt = this.buildVisionPrompt(callToAction, isVideo);

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: `You are an expert creative director and media analyst specializing in digital advertising.
Analyze creative assets for advertising effectiveness.
Score each dimension from 0-100 where 70 is average, 85+ is excellent, and below 50 needs significant improvement.
Respond ONLY with valid JSON matching the exact structure requested.`,
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              {
                type: 'image_url',
                image_url: {
                  url: imageUrl,
                  detail: 'high',
                },
              },
            ],
          },
        ],
        temperature: 0.3,
        max_tokens: 1500,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI Vision API error: ${error}`);
    }

    const data = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    const content = data.choices[0]?.message?.content ?? '{}';

    return this.parseVisionResponse(content);
  }

  /**
   * Builds the vision analysis prompt.
   */
  private buildVisionPrompt(callToAction: string, isVideo: boolean = false): string {
    const audioSection = isVideo
      ? `
## Audio Quality (for video)
- clarity: Voice clarity, no distortion, audible levels
- mixing: Balance between voice, music, and effects
- musicSelection: Music appropriateness for brand and message

## Pacing (for video)
- sceneTiming: Scene transitions, cut timing
- attentionRetention: Hook in first 3 seconds, maintains interest
- flow: Overall rhythm and narrative flow`
      : `
## Audio Quality (estimate for static)
- clarity: 70 (not applicable for static)
- mixing: 70 (not applicable for static)
- musicSelection: 70 (not applicable for static)

## Pacing (estimate for static)
- sceneTiming: 70 (not applicable for static)
- attentionRetention: Based on visual hierarchy and eye flow
- flow: 70 (not applicable for static)`;

    return `Analyze this advertising creative and provide detailed scoring.

CALL-TO-ACTION TEXT: "${callToAction}"
ASSET TYPE: ${isVideo ? 'Video' : 'Static Image'}

Evaluate and score (0-100) each dimension:

## Visual Quality
- composition: Rule of thirds adherence, focal point clarity, visual hierarchy
- colorContrast: Color harmony, contrast ratio, visual appeal
- textReadability: Text clarity, font choice, readability on mobile
- brandConsistency: Professional look, brand coherence, quality perception

## Production Quality
- resolution: Image sharpness, clarity, no compression artifacts
- lighting: Lighting quality, shadows, professional look
- professional: Overall production value (amateur=30, semi-pro=60, professional=85+)
${audioSection}

## CTA Effectiveness
- visibility: Is the CTA visually prominent and easy to find?
- urgency: Does the visual create a sense of urgency or action?
- placement: Is the CTA positioned optimally (bottom third, clear space)?

## Thumbnail Appeal (for video/click-through)
- clickWorthiness: Would this make you want to click/engage?
- curiosityGap: Does it create curiosity without being clickbait?
- emotionalResonance: Does it evoke the intended emotion?

Respond with this exact JSON structure:
{
  "visualQuality": {
    "composition": <number>,
    "colorContrast": <number>,
    "textReadability": <number>,
    "brandConsistency": <number>
  },
  "productionQuality": {
    "resolution": <number>,
    "lighting": <number>,
    "professional": <number>
  },
  "audioQuality": {
    "clarity": <number>,
    "mixing": <number>,
    "musicSelection": <number>
  },
  "pacing": {
    "sceneTiming": <number>,
    "attentionRetention": <number>,
    "flow": <number>
  },
  "ctaEffectiveness": {
    "visibility": <number>,
    "urgency": <number>,
    "placement": <number>
  },
  "thumbnailAppeal": {
    "clickWorthiness": <number>,
    "curiosityGap": <number>,
    "emotionalResonance": <number>
  },
  "recommendations": ["<specific improvement 1>", "<specific improvement 2>", "<specific improvement 3>"],
  "reasoning": "<2-3 sentences explaining overall assessment>"
}`;
  }

  /**
   * Parses GPT-4o Vision response into structured format.
   */
  private parseVisionResponse(content: string): VisionAnalysisResult {
    try {
      const jsonMatch =
        content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;

      const parsed = JSON.parse(jsonStr) as Partial<VisionAPIResponse>;

      const visualQuality: VisualQualityScores = {
        composition: this.clampScore(parsed.visualQuality?.composition ?? 70),
        colorContrast: this.clampScore(parsed.visualQuality?.colorContrast ?? 70),
        textReadability: this.clampScore(parsed.visualQuality?.textReadability ?? 70),
        brandConsistency: this.clampScore(parsed.visualQuality?.brandConsistency ?? 70),
      };

      const productionQuality: ProductionQualityScores = {
        resolution: this.clampScore(parsed.productionQuality?.resolution ?? 70),
        lighting: this.clampScore(parsed.productionQuality?.lighting ?? 70),
        professional: this.clampScore(parsed.productionQuality?.professional ?? 70),
      };

      const audioQuality: AudioQualityScores = {
        clarity: this.clampScore(parsed.audioQuality?.clarity ?? 70),
        mixing: this.clampScore(parsed.audioQuality?.mixing ?? 70),
        musicSelection: this.clampScore(parsed.audioQuality?.musicSelection ?? 70),
      };

      const pacing: PacingScores = {
        sceneTiming: this.clampScore(parsed.pacing?.sceneTiming ?? 70),
        attentionRetention: this.clampScore(parsed.pacing?.attentionRetention ?? 70),
        flow: this.clampScore(parsed.pacing?.flow ?? 70),
      };

      const ctaEffectiveness: CTAEffectivenessScores = {
        visibility: this.clampScore(parsed.ctaEffectiveness?.visibility ?? 70),
        urgency: this.clampScore(parsed.ctaEffectiveness?.urgency ?? 70),
        placement: this.clampScore(parsed.ctaEffectiveness?.placement ?? 70),
      };

      const thumbnailAppeal: ThumbnailAppealScores = {
        clickWorthiness: this.clampScore(parsed.thumbnailAppeal?.clickWorthiness ?? 70),
        curiosityGap: this.clampScore(parsed.thumbnailAppeal?.curiosityGap ?? 70),
        emotionalResonance: this.clampScore(parsed.thumbnailAppeal?.emotionalResonance ?? 70),
      };

      // Calculate composite score from sub-scores (updated weights)
      const visualAvg =
        (visualQuality.composition +
          visualQuality.colorContrast +
          visualQuality.textReadability +
          visualQuality.brandConsistency) /
        4;

      const productionAvg =
        (productionQuality.resolution +
          productionQuality.lighting +
          productionQuality.professional) /
        3;

      const audioAvg =
        (audioQuality.clarity + audioQuality.mixing + audioQuality.musicSelection) / 3;

      const pacingAvg =
        (pacing.sceneTiming + pacing.attentionRetention + pacing.flow) / 3;

      const ctaAvg =
        (ctaEffectiveness.visibility +
          ctaEffectiveness.urgency +
          ctaEffectiveness.placement) /
        3;

      const thumbnailAvg =
        (thumbnailAppeal.clickWorthiness +
          thumbnailAppeal.curiosityGap +
          thumbnailAppeal.emotionalResonance) /
        3;

      // Weighted composite: visual 25%, production 15%, audio 10%, pacing 15%, CTA 20%, thumbnail 15%
      const compositeScore =
        visualAvg * 0.25 +
        productionAvg * 0.15 +
        audioAvg * 0.1 +
        pacingAvg * 0.15 +
        ctaAvg * 0.2 +
        thumbnailAvg * 0.15;

      return {
        visualQuality,
        productionQuality,
        audioQuality,
        pacing,
        ctaEffectiveness,
        thumbnailAppeal,
        compositeScore: Math.round(compositeScore * 10) / 10,
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations.slice(0, 5)
          : [],
        reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '',
      };
    } catch {
      // Return neutral scores on parse failure
      return {
        visualQuality: {
          composition: 70,
          colorContrast: 70,
          textReadability: 70,
          brandConsistency: 70,
        },
        productionQuality: {
          resolution: 70,
          lighting: 70,
          professional: 70,
        },
        audioQuality: {
          clarity: 70,
          mixing: 70,
          musicSelection: 70,
        },
        pacing: {
          sceneTiming: 70,
          attentionRetention: 70,
          flow: 70,
        },
        ctaEffectiveness: {
          visibility: 70,
          urgency: 70,
          placement: 70,
        },
        thumbnailAppeal: {
          clickWorthiness: 70,
          curiosityGap: 70,
          emotionalResonance: 70,
        },
        compositeScore: 70,
        recommendations: ['Unable to parse vision analysis - using defaults'],
        reasoning: 'Vision analysis parse failed',
      };
    }
  }

  /**
   * Converts vision analysis to ExecutionQuality format.
   */
  private convertVisionToQuality(vision: VisionAnalysisResult): ExecutionQuality {
    const issues: ExecutionIssue[] = [];

    // Check for low scores and generate issues
    if (vision.visualQuality.composition < 50) {
      issues.push({
        severity: 'medium',
        category: 'creative',
        description: 'Poor visual composition',
        suggestion: 'Apply rule of thirds, add clear focal point',
      });
    }

    if (vision.visualQuality.textReadability < 50) {
      issues.push({
        severity: 'high',
        category: 'creative',
        description: 'Low text readability',
        suggestion: 'Increase font size, improve contrast, simplify text',
      });
    }

    if (vision.productionQuality.professional < 50) {
      issues.push({
        severity: 'high',
        category: 'technical',
        description: 'Low production quality',
        suggestion: 'Consider professional editing or reshooting',
      });
    }

    if (vision.ctaEffectiveness.visibility < 50) {
      issues.push({
        severity: 'high',
        category: 'creative',
        description: 'CTA not prominent enough',
        suggestion: 'Make CTA button larger, use contrasting color',
      });
    }

    if (vision.thumbnailAppeal.clickWorthiness < 50) {
      issues.push({
        severity: 'medium',
        category: 'creative',
        description: 'Low click-worthiness',
        suggestion: 'Add human faces, use brighter colors, create curiosity',
      });
    }

    // Add recommendations as low-severity issues
    for (const rec of vision.recommendations) {
      if (!issues.some((i) => i.description.includes(rec.slice(0, 20)))) {
        issues.push({
          severity: 'low',
          category: 'creative',
          description: rec,
          suggestion: rec,
        });
      }
    }

    const technicalScore =
      (vision.productionQuality.resolution +
        vision.productionQuality.lighting +
        vision.productionQuality.professional) /
      3;

    const creativeScore =
      (vision.visualQuality.composition +
        vision.visualQuality.colorContrast +
        vision.thumbnailAppeal.clickWorthiness +
        vision.thumbnailAppeal.emotionalResonance) /
      4;

    const brandScore = vision.visualQuality.brandConsistency;

    const ctaScore =
      (vision.ctaEffectiveness.visibility +
        vision.ctaEffectiveness.urgency +
        vision.ctaEffectiveness.placement) /
      3;

    const overallScore =
      technicalScore * this.weights.technical +
      creativeScore * this.weights.creative +
      brandScore * this.weights.brand +
      ctaScore * this.weights.cta;

    return {
      overallScore: Math.round(overallScore * 10) / 10,
      technicalScore: Math.round(technicalScore),
      creativeScore: Math.round(creativeScore),
      brandScore: Math.round(brandScore),
      ctaScore: Math.round(ctaScore),
      issues: issues.slice(0, 10),
    };
  }

  /**
   * Generates heuristic-based quality assessment (fallback when vision unavailable).
   */
  private generateHeuristicQuality(details: ExecutionDetails): ExecutionQuality {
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

    // Adjust for positive signals
    if (details.hasCaptions) technicalScore += 5;
    if (details.aspectRatio === '9:16') creativeScore += 5;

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
   * Clamps score to 0-100 range.
   */
  private clampScore(score: number): number {
    return Math.min(100, Math.max(0, score));
  }
}

/**
 * Analyzes creative execution with vision model.
 * Standalone function for use with calibration weights from D1.
 *
 * @param mediaUrl - URL to image or video thumbnail
 * @param conceptPrediction - Original concept prediction
 * @param env - Worker environment with OPENAI_API_KEY
 * @param calibrationWeights - Optional weights from calibration loop
 */
export async function analyzeCreativeExecution(
  mediaUrl: string,
  conceptPrediction: ConceptPrediction,
  env: { OPENAI_API_KEY?: string },
  calibrationWeights?: CalibrationWeights
): Promise<ExecutionPrediction> {
  const predictor = new ExecutionPredictor({
    openaiApiKey: env.OPENAI_API_KEY,
    calibrationWeights,
  });

  const executionDetails: ExecutionDetails = {
    mediaUrl,
    duration: null,
    thumbnailUrl: null,
    callToAction: '',
    landingPageUrl: '',
    budget: 0,
  };

  return predictor.predict(conceptPrediction, executionDetails);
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
