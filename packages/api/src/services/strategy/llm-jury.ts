/**
 * LLM Jury
 *
 * Multi-model LLM evaluation system for ad concept scoring.
 * Uses a jury of LLMs from different providers to evaluate concepts,
 * with tiered escalation for top performers.
 */

import type { PersonaConfig, CISEPackData } from '@synthetica/shared';
import type { TAFPCell } from './matrix-builder.js';

/** LLM provider type */
export type LLMProvider = 'openai' | 'anthropic' | 'google';

/** Model configuration for jury */
export interface ModelConfig {
  /** LLM provider */
  provider: LLMProvider;
  /** Model identifier */
  model: string;
  /** Weight in consensus calculation (0-1) */
  weight: number;
}

/** Individual model score */
export interface ModelScore {
  /** Provider that generated this score */
  provider: LLMProvider;
  /** Model used */
  model: string;
  /** Score (0-100) */
  score: number;
  /** Reasoning for the score */
  reasoning: string;
}

/** Jury evaluation result */
export interface JuryEvaluation {
  /** Individual model scores */
  modelScores: ModelScore[];
  /** Weighted consensus score (0-100) */
  consensus: number;
  /** Whether there is significant disagreement between models */
  disagreement: boolean;
  /** Whether this evaluation was escalated to expensive models */
  escalated: boolean;
  /** Cost of this evaluation in USD */
  costUsd: number;
}

/** Configuration for LLM Jury */
export interface LLMJuryConfig {
  /** Stage 1 models (cheap, fast) */
  stage1Models: ModelConfig[];
  /** Stage 2 models (expensive, accurate) */
  stage2Models: ModelConfig[];
  /** Percentile threshold for escalation (0-1, e.g., 0.4 = top 40%) */
  escalationThreshold: number;
  /** Disagreement threshold in points */
  disagreementThreshold: number;
  /** API keys */
  openaiApiKey?: string;
  anthropicApiKey?: string;
  googleApiKey?: string;
}

/** Default Stage 1 models (cheap) */
const DEFAULT_STAGE1_MODELS: ModelConfig[] = [
  { provider: 'openai', model: 'gpt-4o-mini', weight: 0.35 },
  { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', weight: 0.35 },
  { provider: 'google', model: 'gemini-2.0-flash', weight: 0.30 },
];

/** Default Stage 2 models (expensive) */
const DEFAULT_STAGE2_MODELS: ModelConfig[] = [
  { provider: 'openai', model: 'gpt-4o', weight: 0.35 },
  { provider: 'anthropic', model: 'claude-sonnet-4-20250514', weight: 0.35 },
  { provider: 'google', model: 'gemini-2.0-flash', weight: 0.30 },
];

/** Cost per 1K tokens by model (input/output average) */
const MODEL_COSTS: Record<string, number> = {
  'gpt-4o-mini': 0.00015,
  'gpt-4o': 0.005,
  'claude-3-5-haiku-20241022': 0.0008,
  'claude-sonnet-4-20250514': 0.003,
  'gemini-2.0-flash': 0.0001,
};

/** Estimated tokens per evaluation */
const ESTIMATED_TOKENS_PER_EVAL = 1500;

const DEFAULT_CONFIG: LLMJuryConfig = {
  stage1Models: DEFAULT_STAGE1_MODELS,
  stage2Models: DEFAULT_STAGE2_MODELS,
  escalationThreshold: 0.4,
  disagreementThreshold: 20,
};

/**
 * Builds the evaluation prompt for a cell
 */
function buildEvaluationPrompt(
  cell: TAFPCell,
  persona: PersonaConfig,
  context: CISEPackData
): string {
  const personaDef = persona.personaJson;

  // Format insights
  const painPoints = context.painPoints
    .slice(0, 5)
    .map((p) => `- ${p.text} (mentioned ${p.frequency}x)`)
    .join('\n');
  const desires = context.desires
    .slice(0, 5)
    .map((d) => `- ${d.text} (mentioned ${d.frequency}x)`)
    .join('\n');
  const languagePatterns = context.languagePatterns
    .slice(0, 3)
    .map((lp) => `"${lp.pattern}" - e.g., "${lp.examples[0] ?? ''}"`)
    .join('\n');

  return `You are evaluating an ad concept for a specific target persona in the Indian market.

## AD CONCEPT
Theme: ${cell.theme.name}
- Lift Potential: ${(cell.theme.liftPotential * 100).toFixed(0)}%

Angle: ${cell.angle.name}
- Hook: ${cell.angle.hook}
- Tone: ${cell.angle.tone}
- Novelty Score: ${(cell.angle.noveltyScore * 100).toFixed(0)}%

Format: ${cell.format.type}
- Trust Score: ${(cell.format.trustScore * 100).toFixed(0)}%
- Fatigue Risk: ${(cell.format.fatigueRisk * 100).toFixed(0)}%
- Estimated CPM: ₹${cell.format.estimatedCPM}

## TARGET PERSONA
Name: ${personaDef.name}
Age: ${personaDef.age}, ${personaDef.gender}
Location: ${personaDef.location}
Occupation: ${personaDef.occupation}
Income: ${personaDef.income}
NCCS: ${personaDef.nccs}

Psychographics:
- Values: ${personaDef.psychographics.values.join(', ')}
- Interests: ${personaDef.psychographics.interests.join(', ')}
- Pain Points: ${personaDef.psychographics.painPoints.join(', ')}

Buying Behavior:
- Triggers: ${personaDef.buyingBehavior.triggers.join(', ')}
- Barriers: ${personaDef.buyingBehavior.barriers.join(', ')}
- Decision Factors: ${personaDef.buyingBehavior.decisionFactors.join(', ')}

## MARKET CONTEXT
Category Pain Points:
${painPoints}

Category Desires:
${desires}

Language Patterns (how consumers talk):
${languagePatterns}

## YOUR TASK
Evaluate how well this ad concept (theme + angle + format) would resonate with this specific persona.

Consider:
1. Theme-Persona Fit: Does this theme address the persona's actual pain points or desires?
2. Angle Effectiveness: Is the tone and hook appropriate for this persona?
3. Format Suitability: Is this format right for this persona's media consumption habits?
4. Overall Impact: Would this ad concept capture attention and drive action?

Respond ONLY with valid JSON:
{
  "score": <number 0-100>,
  "reasoning": "<2-3 sentences explaining your evaluation>"
}`;
}

/**
 * LLM Jury
 *
 * Evaluates ad concepts using multiple LLM models with tiered escalation.
 *
 * @example
 * ```ts
 * const jury = new LLMJury({
 *   openaiApiKey: process.env.OPENAI_API_KEY,
 *   anthropicApiKey: process.env.ANTHROPIC_API_KEY,
 *   googleApiKey: process.env.GOOGLE_API_KEY,
 * });
 *
 * const result = await jury.evaluateCell(cell, persona, packData);
 * console.log(result.consensus); // 75
 * console.log(result.disagreement); // false
 * ```
 */
export class LLMJury {
  private config: LLMJuryConfig;
  private totalCost = 0;

  constructor(config: Partial<LLMJuryConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Evaluates a TAFP cell using the LLM jury
   *
   * @param cell - TAFP cell to evaluate
   * @param persona - Target persona for evaluation
   * @param context - CISE pack data for market context
   * @returns Jury evaluation result
   */
  async evaluateCell(
    cell: TAFPCell,
    persona: PersonaConfig,
    context: CISEPackData
  ): Promise<JuryEvaluation> {
    const prompt = buildEvaluationPrompt(cell, persona, context);

    // Stage 1: Evaluate with cheap models
    const stage1Results = await this.evaluateWithModels(prompt, this.config.stage1Models);
    const stage1Consensus = this.calculateConsensus(stage1Results);
    const stage1Cost = this.calculateCost(this.config.stage1Models);

    this.totalCost += stage1Cost;

    // Check for disagreement
    const disagreement = this.hasDisagreement(stage1Results);

    return {
      modelScores: stage1Results,
      consensus: Math.round(stage1Consensus * 10) / 10,
      disagreement,
      escalated: false,
      costUsd: Math.round(stage1Cost * 10000) / 10000,
    };
  }

  /**
   * Evaluates cells and escalates top performers to expensive models
   *
   * @param cells - Array of TAFP cells to evaluate
   * @param persona - Target persona
   * @param context - CISE pack data
   * @returns Array of evaluations, with top performers escalated
   */
  async evaluateWithEscalation(
    cells: TAFPCell[],
    persona: PersonaConfig,
    context: CISEPackData
  ): Promise<Map<string, JuryEvaluation>> {
    const results = new Map<string, JuryEvaluation>();

    // Stage 1: Evaluate all cells with cheap models
    for (const cell of cells) {
      const evaluation = await this.evaluateCell(cell, persona, context);
      results.set(cell.id, evaluation);
    }

    // Determine escalation threshold
    const scores = [...results.values()].map((r) => r.consensus);
    scores.sort((a, b) => b - a);
    const thresholdIndex = Math.floor(scores.length * this.config.escalationThreshold);
    const thresholdScore = scores[thresholdIndex] ?? 0;

    // Stage 2: Re-evaluate top performers with expensive models
    for (const [cellId, evaluation] of results) {
      if (evaluation.consensus >= thresholdScore) {
        const cell = cells.find((c) => c.id === cellId);
        if (!cell) continue;

        const prompt = buildEvaluationPrompt(cell, persona, context);
        const stage2Results = await this.evaluateWithModels(prompt, this.config.stage2Models);
        const stage2Consensus = this.calculateConsensus(stage2Results);
        const stage2Cost = this.calculateCost(this.config.stage2Models);

        this.totalCost += stage2Cost;

        // Combine stage 1 and stage 2 results
        const combinedScores = [...evaluation.modelScores, ...stage2Results];
        const combinedConsensus = (evaluation.consensus + stage2Consensus) / 2;

        results.set(cellId, {
          modelScores: combinedScores,
          consensus: Math.round(combinedConsensus * 10) / 10,
          disagreement: this.hasDisagreement(combinedScores),
          escalated: true,
          costUsd: Math.round((evaluation.costUsd + stage2Cost) * 10000) / 10000,
        });
      }
    }

    return results;
  }

  /**
   * Evaluates with a specific set of models
   */
  private async evaluateWithModels(
    prompt: string,
    models: ModelConfig[]
  ): Promise<ModelScore[]> {
    const results: ModelScore[] = [];

    for (const model of models) {
      try {
        const response = await this.callLLM(prompt, model);
        results.push({
          provider: model.provider,
          model: model.model,
          score: response.score,
          reasoning: response.reasoning,
        });
      } catch (error) {
        // On failure, use neutral score
        results.push({
          provider: model.provider,
          model: model.model,
          score: 50,
          reasoning: `Evaluation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        });
      }
    }

    return results;
  }

  /**
   * Calls an LLM provider API
   */
  private async callLLM(
    prompt: string,
    model: ModelConfig
  ): Promise<{ score: number; reasoning: string }> {
    switch (model.provider) {
      case 'openai':
        return this.callOpenAI(prompt, model.model);
      case 'anthropic':
        return this.callAnthropic(prompt, model.model);
      case 'google':
        return this.callGoogle(prompt, model.model);
      default:
        throw new Error(`Unknown provider: ${model.provider}`);
    }
  }

  /**
   * Calls OpenAI API
   */
  private async callOpenAI(
    prompt: string,
    model: string
  ): Promise<{ score: number; reasoning: string }> {
    if (!this.config.openaiApiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.openaiApiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: 'You are an advertising strategist evaluating ad concepts. Respond only with valid JSON.',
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

    return this.parseResponse(content);
  }

  /**
   * Calls Anthropic API
   */
  private async callAnthropic(
    prompt: string,
    model: string
  ): Promise<{ score: number; reasoning: string }> {
    if (!this.config.anthropicApiKey) {
      throw new Error('ANTHROPIC_API_KEY not configured');
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.config.anthropicApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 500,
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an advertising strategist evaluating ad concepts. Respond only with valid JSON.',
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

    return this.parseResponse(content);
  }

  /**
   * Calls Google Gemini API
   */
  private async callGoogle(
    prompt: string,
    model: string
  ): Promise<{ score: number; reasoning: string }> {
    if (!this.config.googleApiKey) {
      throw new Error('GOOGLE_API_KEY not configured');
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.config.googleApiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `System: You are an advertising strategist evaluating ad concepts. Respond only with valid JSON.\n\n${prompt}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 500,
          },
        }),
      }
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Google API error: ${error}`);
    }

    const data = (await response.json()) as {
      candidates: Array<{
        content: {
          parts: Array<{ text: string }>;
        };
      }>;
    };
    const content = data.candidates[0]?.content?.parts[0]?.text ?? '{}';

    return this.parseResponse(content);
  }

  /**
   * Parses LLM response into structured format
   */
  private parseResponse(content: string): { score: number; reasoning: string } {
    try {
      // Extract JSON from potential markdown code blocks
      const jsonMatch =
        content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;

      const parsed = JSON.parse(jsonStr) as { score?: number; reasoning?: string };

      return {
        score: typeof parsed.score === 'number' ? Math.min(100, Math.max(0, parsed.score)) : 50,
        reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '',
      };
    } catch {
      return {
        score: 50,
        reasoning: 'Failed to parse response',
      };
    }
  }

  /**
   * Calculates weighted consensus score
   */
  private calculateConsensus(scores: ModelScore[]): number {
    if (scores.length === 0) return 50;

    // Find matching weights from config
    const allModels = [...this.config.stage1Models, ...this.config.stage2Models];

    let totalWeight = 0;
    let weightedSum = 0;

    for (const score of scores) {
      const modelConfig = allModels.find(
        (m) => m.provider === score.provider && m.model === score.model
      );
      const weight = modelConfig?.weight ?? 1 / scores.length;

      weightedSum += score.score * weight;
      totalWeight += weight;
    }

    return totalWeight > 0 ? weightedSum / totalWeight : 50;
  }

  /**
   * Checks if there is significant disagreement between models
   */
  private hasDisagreement(scores: ModelScore[]): boolean {
    if (scores.length < 2) return false;

    for (let i = 0; i < scores.length; i++) {
      for (let j = i + 1; j < scores.length; j++) {
        const diff = Math.abs(scores[i]!.score - scores[j]!.score);
        if (diff > this.config.disagreementThreshold) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Calculates cost for a set of models
   */
  private calculateCost(models: ModelConfig[]): number {
    let total = 0;

    for (const model of models) {
      const costPer1K = MODEL_COSTS[model.model] ?? 0.001;
      total += costPer1K * (ESTIMATED_TOKENS_PER_EVAL / 1000);
    }

    return total;
  }

  /**
   * Gets total cost accumulated
   */
  getTotalCost(): number {
    return Math.round(this.totalCost * 10000) / 10000;
  }

  /**
   * Resets total cost tracking
   */
  resetCost(): void {
    this.totalCost = 0;
  }

  /**
   * Updates configuration
   */
  configure(config: Partial<LLMJuryConfig>): this {
    this.config = { ...this.config, ...config };
    return this;
  }
}

/**
 * Creates an LLM Jury instance with default configuration
 */
export function createLLMJury(config?: Partial<LLMJuryConfig>): LLMJury {
  return new LLMJury(config);
}
