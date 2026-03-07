/**
 * Concept Predictor (Stage 1)
 *
 * Evaluates creative concepts before production using LLM analysis.
 * Returns scores across multiple dimensions plus a go/no-go recommendation.
 */

import type { Env } from '../../types.js';
import { createLLMClient, type LLMClient } from '../../lib/llm.js';

// ============================================================================
// Legacy Types (for backward compatibility with TAFP-based prediction flow)
// ============================================================================

/**
 * @deprecated Use ConceptPredictionResult instead for Two-Stage Prediction.
 * Legacy concept prediction output for TAFP cell-based predictions.
 */
export interface ConceptPrediction {
  /** Cell ID this prediction is for */
  cellId: string;
  /** Creative Potential Score (0-100) */
  cps: number;
  /** Engagement Potential Score (0-100) */
  eps: number;
  /** Composite score (weighted average of CPS and EPS) */
  compositeScore: number;
  /** Percentile rank among all predictions in session (0-100) */
  percentileRank: number;
  /** Individual jury verdicts */
  juryVerdicts: LegacyJuryVerdict[];
  /** Overall confidence in prediction (0-1) */
  confidence: number;
  /** Recommendation based on percentile gating */
  recommendation: 'produce' | 'revise' | 'kill';
  /** Spearman correlation readiness score for calibration */
  spearmanReadiness: number;
  /** Consensus reason summarizing jury opinion */
  consensusReason: string;
  /** Dissenting opinions if any */
  dissent: string[];
}

/**
 * @deprecated Legacy jury verdict for TAFP-based predictions.
 */
export interface LegacyJuryVerdict {
  personaId: string;
  personaName: string;
  cps: number;
  eps: number;
  reasoning: string;
  strengths: string[];
  weaknesses: string[];
  confidence: number;
}

// ============================================================================
// Two-Stage Prediction Types (new interface)
// ============================================================================

/**
 * Creative brief input for concept evaluation
 */
export interface CreativeBrief {
  /** Brand name */
  brand: string;
  /** Product/service category */
  category: string;
  /** Target audience description */
  targetAudience: string;
  /** Creative concept description */
  creativeConcept: string;
  /** Ad format (e.g., 'video_15s', 'carousel', 'static_image') */
  format: string;
  /** Optional additional context */
  additionalContext?: string;
}

/**
 * Individual score with reasoning
 */
export interface ConceptScore {
  /** Score value (0-100) */
  score: number;
  /** Reasoning for the score */
  reasoning: string;
}

/**
 * All dimension scores returned by the predictor
 */
export interface ConceptScores {
  /** How clear and understandable is the concept? (0-100) */
  clarity: ConceptScore;
  /** How differentiated is this from competitors? (0-100) */
  differentiation: ConceptScore;
  /** How well does this fit the target audience? (0-100) */
  audienceFit: ConceptScore;
  /** How emotionally resonant is the concept? (0-100) */
  emotionalResonance: ConceptScore;
  /** How culturally relevant is this for the market? (0-100) */
  culturalRelevance: ConceptScore;
}

/**
 * Go/no-go gate recommendation
 */
export type GateRecommendation = 'go' | 'no-go' | 'revise';

/**
 * Complete concept prediction result
 */
export interface ConceptPredictionResult {
  /** Unique prediction ID */
  id: string;
  /** Input brief */
  brief: CreativeBrief;
  /** Individual dimension scores */
  scores: ConceptScores;
  /** Overall weighted concept score (0-100) */
  overallConceptScore: number;
  /** Go/no-go gate recommendation */
  gateRecommendation: GateRecommendation;
  /** Summary reasoning for the gate decision */
  gateReasoning: string;
  /** Confidence in the prediction (0-1) */
  confidence: number;
  /** Timestamp */
  createdAt: string;
}

/**
 * Weights for calculating overall concept score
 */
export interface ConceptScoreWeights {
  clarity: number;
  differentiation: number;
  audienceFit: number;
  emotionalResonance: number;
  culturalRelevance: number;
}

/**
 * Configuration for the ConceptPredictor
 */
export interface ConceptPredictorConfig {
  /** LLM client instance */
  llmClient?: LLMClient;
  /** Score weights (must sum to 1) */
  weights?: ConceptScoreWeights;
  /** Threshold for 'go' recommendation (0-100) */
  goThreshold?: number;
  /** Threshold for 'revise' recommendation (0-100) */
  reviseThreshold?: number;
}

/** Default score weights */
const DEFAULT_WEIGHTS: ConceptScoreWeights = {
  clarity: 0.15,
  differentiation: 0.25,
  audienceFit: 0.25,
  emotionalResonance: 0.20,
  culturalRelevance: 0.15,
};

/** Default thresholds */
const DEFAULT_GO_THRESHOLD = 70;
const DEFAULT_REVISE_THRESHOLD = 50;

/**
 * LLM response structure for concept evaluation
 */
interface LLMConceptResponse {
  clarity: { score: number; reasoning: string };
  differentiation: { score: number; reasoning: string };
  audience_fit: { score: number; reasoning: string };
  emotional_resonance: { score: number; reasoning: string };
  cultural_relevance: { score: number; reasoning: string };
  overall_assessment: string;
  confidence: number;
}

/**
 * ConceptPredictor evaluates creative concepts using LLM analysis.
 *
 * @example
 * ```ts
 * const predictor = new ConceptPredictor(env);
 *
 * const result = await predictor.predict({
 *   brand: 'Acme Corp',
 *   category: 'Consumer Electronics',
 *   targetAudience: 'Young professionals aged 25-35',
 *   creativeConcept: 'Showcasing work-life balance with the product',
 *   format: 'video_15s',
 * });
 *
 * console.log(result.overallConceptScore); // 75.5
 * console.log(result.gateRecommendation); // 'go'
 * ```
 */
export class ConceptPredictor {
  private readonly llmClient: LLMClient;
  private readonly weights: ConceptScoreWeights;
  private readonly goThreshold: number;
  private readonly reviseThreshold: number;

  constructor(envOrConfig: Env | ConceptPredictorConfig) {
    if ('SYNTHETICA_DB' in envOrConfig) {
      // Env passed - create LLM client from env
      this.llmClient = createLLMClient(envOrConfig);
      this.weights = DEFAULT_WEIGHTS;
      this.goThreshold = DEFAULT_GO_THRESHOLD;
      this.reviseThreshold = DEFAULT_REVISE_THRESHOLD;
    } else {
      // Config passed
      if (!envOrConfig.llmClient) {
        throw new Error('llmClient is required in config');
      }
      this.llmClient = envOrConfig.llmClient;
      this.weights = envOrConfig.weights ?? DEFAULT_WEIGHTS;
      this.goThreshold = envOrConfig.goThreshold ?? DEFAULT_GO_THRESHOLD;
      this.reviseThreshold = envOrConfig.reviseThreshold ?? DEFAULT_REVISE_THRESHOLD;

      // Validate weights sum to 1
      const weightSum = Object.values(this.weights).reduce((a, b) => a + b, 0);
      if (Math.abs(weightSum - 1) > 0.001) {
        throw new Error(`Concept score weights must sum to 1, got ${weightSum}`);
      }
    }
  }

  /**
   * Predicts concept potential using LLM evaluation.
   *
   * @param brief - Creative brief to evaluate
   * @returns ConceptPredictionResult with scores and gate recommendation
   */
  async predict(brief: CreativeBrief): Promise<ConceptPredictionResult> {
    const prompt = this.buildEvaluationPrompt(brief);

    const response = await this.llmClient.generateJson<LLMConceptResponse>(
      [
        {
          role: 'system',
          content: `You are an expert creative strategist and advertising analyst. Evaluate creative concepts with detailed, actionable insights. Be critical but constructive. Return valid JSON only.`,
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      {
        temperature: 0.4,
        maxTokens: 1500,
      }
    );

    const parsed = response.parsed;
    if (!parsed) {
      throw new Error('Failed to parse LLM response');
    }

    const scores = this.extractScores(parsed);
    const overallConceptScore = this.calculateOverallScore(scores);
    const gateRecommendation = this.determineGate(overallConceptScore);
    const gateReasoning = this.buildGateReasoning(
      gateRecommendation,
      overallConceptScore,
      parsed.overall_assessment
    );

    return {
      id: generatePredictionId(),
      brief,
      scores,
      overallConceptScore: Math.round(overallConceptScore * 10) / 10,
      gateRecommendation,
      gateReasoning,
      confidence: Math.min(1, Math.max(0, parsed.confidence ?? 0.7)),
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Builds the evaluation prompt for the LLM.
   */
  private buildEvaluationPrompt(brief: CreativeBrief): string {
    return `## CREATIVE CONCEPT EVALUATION

Evaluate the following creative concept across five key dimensions.

### BRIEF DETAILS
**Brand:** ${brief.brand}
**Category:** ${brief.category}
**Target Audience:** ${brief.targetAudience}
**Creative Concept:** ${brief.creativeConcept}
**Format:** ${brief.format}
${brief.additionalContext ? `**Additional Context:** ${brief.additionalContext}` : ''}

### EVALUATION CRITERIA

Score each dimension from 0-100 with detailed reasoning:

1. **Clarity (0-100)**: How clear, understandable, and memorable is the core message? Can the audience immediately grasp what's being communicated?

2. **Differentiation (0-100)**: How distinctive is this concept compared to typical category advertising? Does it stand out from competitors?

3. **Audience Fit (0-100)**: How well does this concept resonate with the specified target audience? Does it address their needs, desires, and pain points?

4. **Emotional Resonance (0-100)**: How emotionally engaging is the concept? Will it create a lasting impression and drive action?

5. **Cultural Relevance (0-100)**: How well does this concept fit with current cultural context, trends, and sensibilities? Is it appropriate for the market?

### RESPONSE FORMAT

Respond ONLY with valid JSON:
{
  "clarity": {
    "score": <number 0-100>,
    "reasoning": "<2-3 sentences explaining the score>"
  },
  "differentiation": {
    "score": <number 0-100>,
    "reasoning": "<2-3 sentences explaining the score>"
  },
  "audience_fit": {
    "score": <number 0-100>,
    "reasoning": "<2-3 sentences explaining the score>"
  },
  "emotional_resonance": {
    "score": <number 0-100>,
    "reasoning": "<2-3 sentences explaining the score>"
  },
  "cultural_relevance": {
    "score": <number 0-100>,
    "reasoning": "<2-3 sentences explaining the score>"
  },
  "overall_assessment": "<3-4 sentences summarizing the concept's potential and key recommendations>",
  "confidence": <number 0-1 representing confidence in this evaluation>
}`;
  }

  /**
   * Extracts scores from LLM response.
   */
  private extractScores(response: LLMConceptResponse): ConceptScores {
    return {
      clarity: {
        score: this.clampScore(response.clarity?.score ?? 50),
        reasoning: response.clarity?.reasoning ?? 'No reasoning provided',
      },
      differentiation: {
        score: this.clampScore(response.differentiation?.score ?? 50),
        reasoning: response.differentiation?.reasoning ?? 'No reasoning provided',
      },
      audienceFit: {
        score: this.clampScore(response.audience_fit?.score ?? 50),
        reasoning: response.audience_fit?.reasoning ?? 'No reasoning provided',
      },
      emotionalResonance: {
        score: this.clampScore(response.emotional_resonance?.score ?? 50),
        reasoning: response.emotional_resonance?.reasoning ?? 'No reasoning provided',
      },
      culturalRelevance: {
        score: this.clampScore(response.cultural_relevance?.score ?? 50),
        reasoning: response.cultural_relevance?.reasoning ?? 'No reasoning provided',
      },
    };
  }

  /**
   * Calculates the weighted overall concept score.
   */
  private calculateOverallScore(scores: ConceptScores): number {
    return (
      scores.clarity.score * this.weights.clarity +
      scores.differentiation.score * this.weights.differentiation +
      scores.audienceFit.score * this.weights.audienceFit +
      scores.emotionalResonance.score * this.weights.emotionalResonance +
      scores.culturalRelevance.score * this.weights.culturalRelevance
    );
  }

  /**
   * Determines gate recommendation based on overall score.
   */
  private determineGate(overallScore: number): GateRecommendation {
    if (overallScore >= this.goThreshold) {
      return 'go';
    } else if (overallScore >= this.reviseThreshold) {
      return 'revise';
    } else {
      return 'no-go';
    }
  }

  /**
   * Builds the reasoning for the gate decision.
   */
  private buildGateReasoning(
    gate: GateRecommendation,
    score: number,
    assessment: string
  ): string {
    const scoreText = `Overall concept score: ${Math.round(score)}/100.`;

    switch (gate) {
      case 'go':
        return `${scoreText} This concept shows strong potential across key dimensions. ${assessment}`;
      case 'revise':
        return `${scoreText} This concept has potential but requires refinement in weaker areas. ${assessment}`;
      case 'no-go':
        return `${scoreText} This concept needs significant rework before proceeding. ${assessment}`;
    }
  }

  /**
   * Clamps score to 0-100 range.
   */
  private clampScore(score: number): number {
    return Math.min(100, Math.max(0, Math.round(score)));
  }
}

/**
 * Generates a unique prediction ID.
 */
function generatePredictionId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `pred_${timestamp}${random}`;
}

/**
 * Creates a ConceptPredictor from environment.
 */
export function createConceptPredictor(env: Env): ConceptPredictor {
  return new ConceptPredictor(env);
}

/**
 * Convenience function to run a concept prediction.
 */
export async function predictConcept(
  env: Env,
  brief: CreativeBrief
): Promise<ConceptPredictionResult> {
  const predictor = createConceptPredictor(env);
  return predictor.predict(brief);
}
