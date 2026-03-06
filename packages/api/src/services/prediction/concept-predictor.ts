/**
 * Concept Predictor (Stage 1)
 *
 * Pre-production prediction using persona jury evaluation.
 * Each persona evaluates ad concepts independently via LLM prompts,
 * producing Creative Potential Score (CPS) and Engagement Potential Score (EPS).
 */

import type {
  PersonaConfig,
  PersonaDefinition,
  CISEPackData,
  CISEInsight,
} from '@synthetica/shared';

/**
 * Theme-Angle-Format-Persona cell representing a single concept variant
 */
export interface TAFPCell {
  /** Unique identifier for this cell */
  id: string;
  /** Theme extracted from CISE insights */
  theme: string;
  /** Specific creative angle */
  angle: string;
  /** Ad format (e.g., 'video_15s', 'carousel') */
  format: string;
  /** Target persona type */
  personaType: string;
  /** Optional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Individual jury member's verdict on a concept
 */
export interface JuryVerdict {
  /** Persona ID who gave this verdict */
  personaId: string;
  /** Persona name for display */
  personaName: string;
  /** Creative Potential Score (0-100) */
  cps: number;
  /** Engagement Potential Score (0-100) */
  eps: number;
  /** Reasoning for the scores */
  reasoning: string;
  /** Key strengths identified */
  strengths: string[];
  /** Key weaknesses identified */
  weaknesses: string[];
  /** Confidence in this verdict (0-1) */
  confidence: number;
}

/**
 * Concept prediction output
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
  juryVerdicts: JuryVerdict[];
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
 * Weights for composite score calculation
 */
export interface CompositeWeights {
  /** Weight for Creative Potential Score (0-1) */
  cps: number;
  /** Weight for Engagement Potential Score (0-1) */
  eps: number;
}

/**
 * LLM response structure for jury evaluation
 */
interface LLMJuryResponse {
  cps: number;
  eps: number;
  reasoning: string;
  strengths: string[];
  weaknesses: string[];
  confidence: number;
}

/**
 * Configuration for the ConceptPredictor
 */
export interface ConceptPredictorConfig {
  /** Composite score weights */
  weights?: CompositeWeights;
  /** OpenAI API key */
  openaiApiKey?: string;
  /** Anthropic API key */
  anthropicApiKey?: string;
  /** LLM model to use */
  model?: 'gpt-4o' | 'gpt-4o-mini' | 'claude-3-5-sonnet-20241022';
  /** Max concurrent LLM calls */
  maxConcurrency?: number;
}

/** Default composite weights */
const DEFAULT_WEIGHTS: CompositeWeights = {
  cps: 0.5,
  eps: 0.5,
};

/**
 * ConceptPredictor evaluates ad concepts using persona jury.
 *
 * @example
 * ```ts
 * const predictor = new ConceptPredictor({
 *   openaiApiKey: process.env.OPENAI_API_KEY,
 * });
 *
 * const prediction = await predictor.predict(cell, jury, packData);
 * console.log(prediction.compositeScore); // 75.5
 * console.log(prediction.recommendation); // 'produce'
 * ```
 */
export class ConceptPredictor {
  private readonly weights: CompositeWeights;
  private readonly openaiApiKey: string | undefined;
  private readonly anthropicApiKey: string | undefined;
  private readonly model: string;
  private readonly maxConcurrency: number;

  constructor(config: ConceptPredictorConfig = {}) {
    this.weights = config.weights ?? DEFAULT_WEIGHTS;
    this.openaiApiKey = config.openaiApiKey;
    this.anthropicApiKey = config.anthropicApiKey;
    this.model = config.model ?? 'gpt-4o-mini';
    this.maxConcurrency = config.maxConcurrency ?? 5;

    // Validate weights sum to 1
    const weightSum = this.weights.cps + this.weights.eps;
    if (Math.abs(weightSum - 1) > 0.001) {
      throw new Error(`Composite weights must sum to 1, got ${weightSum}`);
    }
  }

  /**
   * Predicts concept potential using persona jury evaluation.
   *
   * @param cell - TAFP cell to evaluate
   * @param jury - Array of persona configs to use as jury
   * @param packData - CISE pack data for context
   * @returns ConceptPrediction with scores and recommendation
   */
  async predict(
    cell: TAFPCell,
    jury: PersonaConfig[],
    packData: CISEPackData
  ): Promise<ConceptPrediction> {
    if (jury.length === 0) {
      throw new Error('Jury cannot be empty');
    }

    // Evaluate each jury member in parallel (with concurrency limit)
    const verdicts = await this.evaluateJury(cell, jury, packData);

    // Calculate aggregate scores
    const avgCps = verdicts.reduce((sum, v) => sum + v.cps, 0) / verdicts.length;
    const avgEps = verdicts.reduce((sum, v) => sum + v.eps, 0) / verdicts.length;
    const compositeScore = this.calculateCompositeScore(avgCps, avgEps);

    // Calculate confidence (based on verdict consistency)
    const confidence = this.calculateConfidence(verdicts);

    // Calculate Spearman readiness score
    const spearmanReadiness = this.calculateSpearmanReadiness(verdicts);

    // Generate consensus and dissent
    const { consensusReason, dissent } = this.generateConsensus(verdicts);

    return {
      cellId: cell.id,
      cps: Math.round(avgCps * 10) / 10,
      eps: Math.round(avgEps * 10) / 10,
      compositeScore: Math.round(compositeScore * 10) / 10,
      percentileRank: 0, // Set by PercentileGate
      juryVerdicts: verdicts,
      confidence,
      recommendation: 'produce', // Set by PercentileGate
      spearmanReadiness,
      consensusReason,
      dissent,
    };
  }

  /**
   * Evaluates all jury members with concurrency limit.
   */
  private async evaluateJury(
    cell: TAFPCell,
    jury: PersonaConfig[],
    packData: CISEPackData
  ): Promise<JuryVerdict[]> {
    const results: JuryVerdict[] = [];
    const queue = [...jury];

    // Process in batches
    while (queue.length > 0) {
      const batch = queue.splice(0, this.maxConcurrency);
      const batchResults = await Promise.all(
        batch.map((persona) => this.evaluatePersona(cell, persona, packData))
      );
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * Evaluates a single persona's verdict on the concept.
   */
  private async evaluatePersona(
    cell: TAFPCell,
    persona: PersonaConfig,
    packData: CISEPackData
  ): Promise<JuryVerdict> {
    const definition = persona.personaJson;
    const prompt = this.buildEvaluationPrompt(cell, definition, packData);

    try {
      const response = await this.callLLM(prompt);
      return {
        personaId: persona.id,
        personaName: definition.name,
        cps: this.clampScore(response.cps),
        eps: this.clampScore(response.eps),
        reasoning: response.reasoning,
        strengths: response.strengths,
        weaknesses: response.weaknesses,
        confidence: Math.min(1, Math.max(0, response.confidence)),
      };
    } catch (error) {
      // Return neutral verdict on failure
      return {
        personaId: persona.id,
        personaName: definition.name,
        cps: 50,
        eps: 50,
        reasoning: 'Evaluation failed - using neutral scores',
        strengths: [],
        weaknesses: [],
        confidence: 0.1,
      };
    }
  }

  /**
   * Builds the evaluation prompt for a persona.
   */
  private buildEvaluationPrompt(
    cell: TAFPCell,
    persona: PersonaDefinition,
    packData: CISEPackData
  ): string {
    const painPoints = this.formatInsights(packData.painPoints.slice(0, 5));
    const desires = this.formatInsights(packData.desires.slice(0, 5));
    const triggers = this.formatInsights(packData.triggers.slice(0, 3));
    const languageTips = packData.languagePatterns
      .slice(0, 3)
      .map((p) => `"${p.pattern}" - ${p.examples[0] ?? ''}`)
      .join('\n');

    return `You are evaluating an ad concept as a specific consumer persona.

## YOUR PERSONA
Name: ${persona.name}
Age: ${persona.age}
Gender: ${persona.gender}
Location: ${persona.location}
Occupation: ${persona.occupation}
Income: ${persona.income}
NCCS Class: ${persona.nccs}

Psychographics:
- Values: ${persona.psychographics.values.join(', ')}
- Interests: ${persona.psychographics.interests.join(', ')}
- Pain Points: ${persona.psychographics.painPoints.join(', ')}
- Media Consumption: ${persona.psychographics.mediaConsumption.join(', ')}

Buying Behavior:
- Triggers: ${persona.buyingBehavior.triggers.join(', ')}
- Barriers: ${persona.buyingBehavior.barriers.join(', ')}
- Decision Factors: ${persona.buyingBehavior.decisionFactors.join(', ')}
- Preferred Channels: ${persona.buyingBehavior.preferredChannels.join(', ')}

## AD CONCEPT TO EVALUATE
Theme: ${cell.theme}
Angle: ${cell.angle}
Format: ${cell.format}
Target Persona Type: ${cell.personaType}

## CATEGORY INSIGHTS (from consumer research)
Pain Points:
${painPoints}

Desires:
${desires}

Purchase Triggers:
${triggers}

Language Patterns (how consumers talk):
${languageTips}

## YOUR TASK
As this persona, evaluate how this ad concept would resonate with you.

Score on two dimensions (0-100):
1. CPS (Creative Potential Score): How creative, novel, and attention-grabbing is this concept?
2. EPS (Engagement Potential Score): How likely are you to engage (watch, click, share) with this ad?

Respond ONLY with valid JSON:
{
  "cps": <number 0-100>,
  "eps": <number 0-100>,
  "reasoning": "<2-3 sentences explaining your scores>",
  "strengths": ["<strength1>", "<strength2>"],
  "weaknesses": ["<weakness1>", "<weakness2>"],
  "confidence": <number 0-1 representing how confident you are in your evaluation>
}`;
  }

  /**
   * Formats CISE insights for prompt.
   */
  private formatInsights(insights: CISEInsight[]): string {
    return insights.map((i) => `- ${i.text} (mentioned ${i.frequency}x)`).join('\n');
  }

  /**
   * Calls the LLM for evaluation.
   */
  private async callLLM(prompt: string): Promise<LLMJuryResponse> {
    if (this.model.startsWith('gpt')) {
      return this.callOpenAI(prompt);
    } else {
      return this.callAnthropic(prompt);
    }
  }

  /**
   * Calls OpenAI API.
   */
  private async callOpenAI(prompt: string): Promise<LLMJuryResponse> {
    if (!this.openaiApiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: 'You are a consumer behavior analyst. Respond only with valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 500,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${error}`);
    }

    const data = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    const content = data.choices[0]?.message?.content ?? '{}';

    return this.parseJuryResponse(content);
  }

  /**
   * Calls Anthropic API.
   */
  private async callAnthropic(prompt: string): Promise<LLMJuryResponse> {
    if (!this.anthropicApiKey) {
      throw new Error('ANTHROPIC_API_KEY not configured');
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.anthropicApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 500,
        messages: [{ role: 'user', content: prompt }],
        system: 'You are a consumer behavior analyst. Respond only with valid JSON.',
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Anthropic API error: ${error}`);
    }

    const data = (await response.json()) as {
      content: Array<{ type: string; text: string }>;
    };
    const textContent = data.content.find((c) => c.type === 'text');
    const content = textContent?.text ?? '{}';

    return this.parseJuryResponse(content);
  }

  /**
   * Parses LLM response into structured format.
   */
  private parseJuryResponse(content: string): LLMJuryResponse {
    try {
      // Extract JSON from potential markdown code blocks
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;

      const parsed = JSON.parse(jsonStr) as Partial<LLMJuryResponse>;

      return {
        cps: typeof parsed.cps === 'number' ? parsed.cps : 50,
        eps: typeof parsed.eps === 'number' ? parsed.eps : 50,
        reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '',
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
        weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses : [],
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
      };
    } catch {
      return {
        cps: 50,
        eps: 50,
        reasoning: 'Failed to parse response',
        strengths: [],
        weaknesses: [],
        confidence: 0.1,
      };
    }
  }

  /**
   * Calculates composite score from CPS and EPS.
   */
  private calculateCompositeScore(cps: number, eps: number): number {
    return this.weights.cps * cps + this.weights.eps * eps;
  }

  /**
   * Clamps score to 0-100 range.
   */
  private clampScore(score: number): number {
    return Math.min(100, Math.max(0, score));
  }

  /**
   * Calculates confidence based on verdict consistency.
   * Lower variance = higher confidence.
   */
  private calculateConfidence(verdicts: JuryVerdict[]): number {
    if (verdicts.length < 2) return 0.5;

    const cpsValues = verdicts.map((v) => v.cps);
    const epsValues = verdicts.map((v) => v.eps);

    const cpsStdDev = this.standardDeviation(cpsValues);
    const epsStdDev = this.standardDeviation(epsValues);

    // Average std dev, normalized to 0-1 (assuming max reasonable std dev is 30)
    const avgStdDev = (cpsStdDev + epsStdDev) / 2;
    const consistencyScore = Math.max(0, 1 - avgStdDev / 30);

    // Also factor in individual verdict confidence
    const avgVerdictConfidence =
      verdicts.reduce((sum, v) => sum + v.confidence, 0) / verdicts.length;

    return Math.round((consistencyScore * 0.6 + avgVerdictConfidence * 0.4) * 100) / 100;
  }

  /**
   * Calculates standard deviation.
   */
  private standardDeviation(values: number[]): number {
    const n = values.length;
    if (n < 2) return 0;

    const mean = values.reduce((sum, v) => sum + v, 0) / n;
    const squaredDiffs = values.map((v) => Math.pow(v - mean, 2));
    const variance = squaredDiffs.reduce((sum, v) => sum + v, 0) / (n - 1);

    return Math.sqrt(variance);
  }

  /**
   * Calculates Spearman rank correlation readiness score.
   * Higher score = more ready for calibration tracking.
   */
  private calculateSpearmanReadiness(verdicts: JuryVerdict[]): number {
    if (verdicts.length < 3) return 0;

    // Readiness factors:
    // 1. Sufficient jury size (>= 7 is ideal)
    const sizeScore = Math.min(1, verdicts.length / 7);

    // 2. Score variance (need some variance for correlation)
    const cpsValues = verdicts.map((v) => v.cps);
    const epsValues = verdicts.map((v) => v.eps);
    const cpsStdDev = this.standardDeviation(cpsValues);
    const epsStdDev = this.standardDeviation(epsValues);
    const varianceScore = Math.min(1, (cpsStdDev + epsStdDev) / 20);

    // 3. Average confidence
    const avgConfidence =
      verdicts.reduce((sum, v) => sum + v.confidence, 0) / verdicts.length;

    return Math.round((sizeScore * 0.3 + varianceScore * 0.3 + avgConfidence * 0.4) * 100) / 100;
  }

  /**
   * Generates consensus reason and dissent from verdicts.
   */
  private generateConsensus(verdicts: JuryVerdict[]): {
    consensusReason: string;
    dissent: string[];
  } {
    if (verdicts.length === 0) {
      return { consensusReason: 'No jury verdicts', dissent: [] };
    }

    // Collect all strengths and weaknesses
    const allStrengths = verdicts.flatMap((v) => v.strengths);
    const allWeaknesses = verdicts.flatMap((v) => v.weaknesses);

    // Find most common strengths/weaknesses
    const topStrengths = this.findMostCommon(allStrengths, 2);
    const topWeaknesses = this.findMostCommon(allWeaknesses, 2);

    // Calculate average scores
    const avgCps = verdicts.reduce((sum, v) => sum + v.cps, 0) / verdicts.length;
    const avgEps = verdicts.reduce((sum, v) => sum + v.eps, 0) / verdicts.length;

    // Generate consensus
    let consensusReason = '';
    if (avgCps >= 70 && avgEps >= 70) {
      consensusReason = `Strong concept with high creative (${Math.round(avgCps)}) and engagement (${Math.round(avgEps)}) potential.`;
    } else if (avgCps >= 50 && avgEps >= 50) {
      consensusReason = `Moderate potential. Could benefit from refinement.`;
    } else {
      consensusReason = `Weak resonance with target audience. Consider major revisions.`;
    }

    if (topStrengths.length > 0) {
      consensusReason += ` Strengths: ${topStrengths.join(', ')}.`;
    }
    if (topWeaknesses.length > 0) {
      consensusReason += ` Areas for improvement: ${topWeaknesses.join(', ')}.`;
    }

    // Find dissenting opinions (scores significantly different from mean)
    const dissent: string[] = [];
    const compositeThreshold = 15; // Points away from mean to be considered dissent

    for (const verdict of verdicts) {
      const verdictComposite = (verdict.cps + verdict.eps) / 2;
      const avgComposite = (avgCps + avgEps) / 2;

      if (Math.abs(verdictComposite - avgComposite) > compositeThreshold) {
        const direction = verdictComposite > avgComposite ? 'more positive' : 'more critical';
        dissent.push(`${verdict.personaName} was ${direction}: "${verdict.reasoning.slice(0, 100)}"`);
      }
    }

    return { consensusReason, dissent: dissent.slice(0, 3) };
  }

  /**
   * Finds most common items in array.
   */
  private findMostCommon(items: string[], topN: number): string[] {
    const counts = new Map<string, number>();
    for (const item of items) {
      const normalized = item.toLowerCase().trim();
      if (normalized) {
        counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
      }
    }

    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([item]) => item);
  }
}

/**
 * Creates a TAFP cell from components.
 */
export function createTAFPCell(
  theme: string,
  angle: string,
  format: string,
  personaType: string,
  metadata?: Record<string, unknown>
): TAFPCell {
  const id = `tafp_${hashString(`${theme}|${angle}|${format}|${personaType}`)}`;
  return { id, theme, angle, format, personaType, metadata };
}

/**
 * Simple string hash for cell ID generation.
 */
function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}
