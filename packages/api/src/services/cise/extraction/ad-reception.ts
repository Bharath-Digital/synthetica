/**
 * Ad Reception Intelligence Extraction Service
 *
 * Specialized extraction for analyzing how audiences receive advertising.
 * Processes YouTube ad comments, Reddit ad discussion threads, and social
 * media reactions to extract format preferences, fatigue signals, trust
 * hierarchy, and cultural sensitivities.
 */

import type { CISESource, CISEExtraction } from '@synthetica/shared';
import { generateId } from '@synthetica/shared';
import type { LLMConfig, TokenUsage } from './product-intelligence';

/** Raw ad reception extraction from LLM */
export interface AdReceptionRaw {
  formatPreferences: Array<{
    format: string;
    sentiment: number;
    trustLevel: number;
    reasons: string[];
    verbatimQuotes: string[];
  }>;
  fatigueSignals: Array<{
    trigger: string;
    severity: number;
    context: string;
    verbatimQuotes: string[];
  }>;
  trustHierarchy: Array<{
    source: string;
    trustScore: number;
    reasons: string[];
  }>;
  culturalSensitivities: Array<{
    topic: string;
    severity: number;
    context: string;
    recommendations: string[];
    verbatimQuotes: string[];
  }>;
  engagementPatterns: Array<{
    pattern: string;
    effectiveness: number;
    context: string;
  }>;
}

/** Ad reception extraction result */
export interface AdReceptionExtractionResult {
  extractions: CISEExtraction[];
  adReception: AdReceptionRaw;
  tokenUsage: TokenUsage;
  modelUsed: string;
}

/** Token costs (same as product-intelligence) */
const TOKEN_COSTS: Record<string, { input: number; output: number }> = {
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'claude-sonnet-4-20250514': { input: 3, output: 15 },
  'claude-haiku-3-5-20241022': { input: 0.8, output: 4 },
  'gemini-1.5-pro': { input: 1.25, output: 5 },
  'gemini-1.5-flash': { input: 0.075, output: 0.3 },
};

const DEFAULT_MODELS: Record<string, string> = {
  openai: 'gpt-4o',
  anthropic: 'claude-sonnet-4-20250514',
  google: 'gemini-1.5-pro',
};

/**
 * Builds the extraction prompt for ad reception intelligence
 */
function buildAdReceptionPrompt(rawText: string, platform: string | null): string {
  const platformContext = platform
    ? `This content is from ${platform}.`
    : 'Source platform is unknown.';

  return `You are an expert advertising researcher analyzing how Indian audiences react to advertising. ${platformContext}

Analyze the following comments/discussion about ads and extract insights about audience reception. Focus on Indian cultural context, regional sensitivities, and evolving media consumption patterns.

TEXT TO ANALYZE:
"""
${rawText}
"""

Extract the following categories. Include verbatim quotes as evidence.

RESPOND WITH VALID JSON ONLY (no markdown, no explanation):
{
  "formatPreferences": [
    {
      "format": "Ad format type (e.g., 'Influencer reviews', 'Celebrity endorsements', 'UGC-style', 'Testimonials', 'Skippable pre-roll', 'Short-form reels')",
      "sentiment": -1.0 to 1.0,
      "trustLevel": 0.0-1.0,
      "reasons": ["Why they like/dislike this format"],
      "verbatimQuotes": ["exact quote"]
    }
  ],
  "fatigueSignals": [
    {
      "trigger": "What causes ad fatigue (e.g., 'same celebrity everywhere', 'fake reviews', 'too long')",
      "severity": 0.0-1.0,
      "context": "Situation where fatigue occurs",
      "verbatimQuotes": ["exact quote"]
    }
  ],
  "trustHierarchy": [
    {
      "source": "Trust source (e.g., 'Family recommendation', 'Micro-influencer', 'Brand official', 'Celebrity', 'Friend on social media')",
      "trustScore": 0.0-1.0,
      "reasons": ["Why they trust/distrust this source"]
    }
  ],
  "culturalSensitivities": [
    {
      "topic": "Sensitive topic/approach",
      "severity": 0.0-1.0 (how offensive/problematic),
      "context": "Why this is sensitive in Indian context",
      "recommendations": ["How to handle better"],
      "verbatimQuotes": ["exact quote"]
    }
  ],
  "engagementPatterns": [
    {
      "pattern": "What makes people engage (comment, share, save)",
      "effectiveness": 0.0-1.0,
      "context": "When/why this works"
    }
  ]
}

Guidelines:
- Pay attention to generational differences (Gen Z vs Millennials vs older)
- Note regional/linguistic preferences (South Indian vs North Indian attitudes)
- Capture festival/occasion-specific ad reception
- Include Hindi/Hinglish phrases exactly as written
- Trust hierarchy: Family > Friends > Micro-influencers > Experts > Celebrities > Brands (typical, but note variations)
- Cultural sensitivities: religious symbols, family portrayals, gender dynamics, economic assumptions
- If a category has no relevant data, return empty array []`;
}

/**
 * Calls LLM API based on provider
 */
async function callLLM(
  prompt: string,
  config: LLMConfig
): Promise<{ content: string; usage: { input: number; output: number } }> {
  const model = config.model ?? DEFAULT_MODELS[config.provider];

  switch (config.provider) {
    case 'openai': {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.3,
          response_format: { type: 'json_object' },
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenAI API error: ${response.status} - ${error}`);
      }

      const data = (await response.json()) as {
        choices: Array<{ message: { content: string } }>;
        usage: { prompt_tokens: number; completion_tokens: number };
      };

      return {
        content: data.choices[0]?.message?.content ?? '{}',
        usage: {
          input: data.usage.prompt_tokens,
          output: data.usage.completion_tokens,
        },
      };
    }

    case 'anthropic': {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.3,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Anthropic API error: ${response.status} - ${error}`);
      }

      const data = (await response.json()) as {
        content: Array<{ type: string; text: string }>;
        usage: { input_tokens: number; output_tokens: number };
      };

      const textContent = data.content.find((c) => c.type === 'text');
      return {
        content: textContent?.text ?? '{}',
        usage: {
          input: data.usage.input_tokens,
          output: data.usage.output_tokens,
        },
      };
    }

    case 'google': {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.apiKey}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Google API error: ${response.status} - ${error}`);
      }

      const data = (await response.json()) as {
        candidates: Array<{ content: { parts: Array<{ text: string }> } }>;
        usageMetadata: { promptTokenCount: number; candidatesTokenCount: number };
      };

      return {
        content: data.candidates[0]?.content?.parts?.[0]?.text ?? '{}',
        usage: {
          input: data.usageMetadata?.promptTokenCount ?? 0,
          output: data.usageMetadata?.candidatesTokenCount ?? 0,
        },
      };
    }

    default:
      throw new Error(`Unsupported LLM provider: ${config.provider}`);
  }
}

/**
 * Calculates estimated cost based on token usage
 */
function calculateCost(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const costs = TOKEN_COSTS[model] ?? { input: 5, output: 15 };
  const inputCost = (inputTokens / 1_000_000) * costs.input;
  const outputCost = (outputTokens / 1_000_000) * costs.output;
  return Math.round((inputCost + outputCost) * 10000) / 10000;
}

/**
 * Converts ad reception raw data to CISEExtraction records
 * Uses special extraction types to mark ad reception data
 */
function rawToExtractions(
  raw: AdReceptionRaw,
  sourceId: string,
  modelUsed: string
): CISEExtraction[] {
  const now = new Date().toISOString();
  const extractions: CISEExtraction[] = [];

  // Format preferences (stored as desires with ad_format context)
  for (const item of raw.formatPreferences) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'desire',
      data: {
        adReception: true,
        subtype: 'format_preference',
        format: item.format,
        sentiment: item.sentiment,
        trustLevel: item.trustLevel,
        reasons: item.reasons,
        verbatimQuotes: item.verbatimQuotes,
      },
      modelUsed,
      confidence: item.trustLevel,
      createdAt: now,
    });
  }

  // Fatigue signals (stored as pain_points with fatigue context)
  for (const item of raw.fatigueSignals) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'pain_point',
      data: {
        adReception: true,
        subtype: 'fatigue_signal',
        trigger: item.trigger,
        severity: item.severity,
        context: item.context,
        verbatimQuotes: item.verbatimQuotes,
      },
      modelUsed,
      confidence: item.severity,
      createdAt: now,
    });
  }

  // Trust hierarchy (stored as triggers with trust context)
  for (const item of raw.trustHierarchy) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'trigger',
      data: {
        adReception: true,
        subtype: 'trust_source',
        source: item.source,
        trustScore: item.trustScore,
        reasons: item.reasons,
      },
      modelUsed,
      confidence: item.trustScore,
      createdAt: now,
    });
  }

  // Cultural sensitivities (stored as objections with sensitivity context)
  for (const item of raw.culturalSensitivities) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'objection',
      data: {
        adReception: true,
        subtype: 'cultural_sensitivity',
        topic: item.topic,
        severity: item.severity,
        context: item.context,
        recommendations: item.recommendations,
        verbatimQuotes: item.verbatimQuotes,
      },
      modelUsed,
      confidence: item.severity,
      createdAt: now,
    });
  }

  // Engagement patterns (stored as language_patterns with engagement context)
  for (const item of raw.engagementPatterns) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'language_pattern',
      data: {
        adReception: true,
        subtype: 'engagement_pattern',
        pattern: item.pattern,
        effectiveness: item.effectiveness,
        context: item.context,
      },
      modelUsed,
      confidence: item.effectiveness,
      createdAt: now,
    });
  }

  return extractions;
}

/**
 * Extracts ad reception intelligence from a single CISE source
 */
export async function extractAdReception(
  source: CISESource,
  config: LLMConfig
): Promise<AdReceptionExtractionResult> {
  if (!source.rawText || source.rawText.trim().length === 0) {
    return {
      extractions: [],
      adReception: {
        formatPreferences: [],
        fatigueSignals: [],
        trustHierarchy: [],
        culturalSensitivities: [],
        engagementPatterns: [],
      },
      tokenUsage: { inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
      modelUsed: '',
    };
  }

  const model = config.model ?? DEFAULT_MODELS[config.provider] ?? 'gpt-4o';
  const prompt = buildAdReceptionPrompt(source.rawText ?? null, source.platform ?? null);

  const result = await callLLM(prompt, config);

  // Parse LLM response
  let raw: AdReceptionRaw;
  try {
    raw = JSON.parse(result.content) as AdReceptionRaw;
  } catch {
    console.error('Failed to parse ad reception LLM response:', result.content);
    raw = {
      formatPreferences: [],
      fatigueSignals: [],
      trustHierarchy: [],
      culturalSensitivities: [],
      engagementPatterns: [],
    };
  }

  // Convert to CISEExtraction records
  const extractions = rawToExtractions(raw, source.id, model);

  // Calculate costs
  const tokenUsage: TokenUsage = {
    inputTokens: result.usage.input,
    outputTokens: result.usage.output,
    estimatedCostUsd: calculateCost(model, result.usage.input, result.usage.output),
  };

  return {
    extractions,
    adReception: raw,
    tokenUsage,
    modelUsed: model,
  };
}

/**
 * Batch extract ad reception intelligence from multiple sources
 */
export async function extractAdReceptionBatch(
  sources: CISESource[],
  config: LLMConfig,
  options: { concurrency?: number; onProgress?: (completed: number, total: number) => void } = {}
): Promise<{
  results: AdReceptionExtractionResult[];
  totalTokenUsage: TokenUsage;
}> {
  const { concurrency = 5, onProgress } = options;
  const results: AdReceptionExtractionResult[] = [];
  let completed = 0;

  const totalTokenUsage: TokenUsage = {
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
  };

  // Process in batches with concurrency limit
  for (let i = 0; i < sources.length; i += concurrency) {
    const batch = sources.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((source) => extractAdReception(source, config))
    );

    for (const result of batchResults) {
      results.push(result);
      totalTokenUsage.inputTokens += result.tokenUsage.inputTokens;
      totalTokenUsage.outputTokens += result.tokenUsage.outputTokens;
      totalTokenUsage.estimatedCostUsd += result.tokenUsage.estimatedCostUsd;
      completed++;
      onProgress?.(completed, sources.length);
    }
  }

  return { results, totalTokenUsage };
}

/**
 * Aggregates ad reception data from multiple extractions
 */
export function aggregateAdReception(results: AdReceptionExtractionResult[]): {
  formatPreferences: Map<string, { sentiment: number; trustLevel: number; count: number }>;
  fatigueSignals: Map<string, { severity: number; count: number }>;
  trustHierarchy: Array<{ source: string; trustScore: number; count: number }>;
  culturalSensitivities: Array<{ topic: string; severity: number; count: number }>;
} {
  const formatMap = new Map<string, { sentiment: number; trustLevel: number; count: number }>();
  const fatigueMap = new Map<string, { severity: number; count: number }>();
  const trustMap = new Map<string, { trustScore: number; count: number }>();
  const sensitivityMap = new Map<string, { severity: number; count: number }>();

  for (const result of results) {
    // Aggregate format preferences
    for (const pref of result.adReception.formatPreferences) {
      const existing = formatMap.get(pref.format);
      if (existing) {
        existing.sentiment = (existing.sentiment * existing.count + pref.sentiment) / (existing.count + 1);
        existing.trustLevel = (existing.trustLevel * existing.count + pref.trustLevel) / (existing.count + 1);
        existing.count++;
      } else {
        formatMap.set(pref.format, {
          sentiment: pref.sentiment,
          trustLevel: pref.trustLevel,
          count: 1,
        });
      }
    }

    // Aggregate fatigue signals
    for (const signal of result.adReception.fatigueSignals) {
      const existing = fatigueMap.get(signal.trigger);
      if (existing) {
        existing.severity = (existing.severity * existing.count + signal.severity) / (existing.count + 1);
        existing.count++;
      } else {
        fatigueMap.set(signal.trigger, { severity: signal.severity, count: 1 });
      }
    }

    // Aggregate trust hierarchy
    for (const trust of result.adReception.trustHierarchy) {
      const existing = trustMap.get(trust.source);
      if (existing) {
        existing.trustScore = (existing.trustScore * existing.count + trust.trustScore) / (existing.count + 1);
        existing.count++;
      } else {
        trustMap.set(trust.source, { trustScore: trust.trustScore, count: 1 });
      }
    }

    // Aggregate cultural sensitivities
    for (const sens of result.adReception.culturalSensitivities) {
      const existing = sensitivityMap.get(sens.topic);
      if (existing) {
        existing.severity = (existing.severity * existing.count + sens.severity) / (existing.count + 1);
        existing.count++;
      } else {
        sensitivityMap.set(sens.topic, { severity: sens.severity, count: 1 });
      }
    }
  }

  return {
    formatPreferences: formatMap,
    fatigueSignals: fatigueMap,
    trustHierarchy: Array.from(trustMap.entries())
      .map(([source, data]) => ({ source, ...data }))
      .sort((a, b) => b.trustScore - a.trustScore),
    culturalSensitivities: Array.from(sensitivityMap.entries())
      .map(([topic, data]) => ({ topic, ...data }))
      .sort((a, b) => b.severity - a.severity),
  };
}
