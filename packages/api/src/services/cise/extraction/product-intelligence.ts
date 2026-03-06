/**
 * Product Intelligence Extraction Service
 *
 * Takes raw scraped text (reviews, forum posts, comments) and extracts
 * structured CISE data using LLM providers (OpenAI, Anthropic, Google).
 */

import type {
  CISESource,
  CISEExtraction,
  ExtractionType,
} from '@synthetica/shared';
import { generateId } from '@synthetica/shared';

/** Supported LLM providers */
export type LLMProvider = 'openai' | 'anthropic' | 'google';

/** LLM configuration from environment */
export interface LLMConfig {
  provider: LLMProvider;
  apiKey: string;
  model?: string;
}

/** Token usage and cost tracking */
export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

/** Raw extraction result from LLM */
export interface ProductIntelligenceRaw {
  painPoints: Array<{
    text: string;
    severity: number;
    verbatimQuotes: string[];
  }>;
  desires: Array<{
    text: string;
    intensity: number;
    verbatimQuotes: string[];
  }>;
  objections: Array<{
    text: string;
    weight: number;
    verbatimQuotes: string[];
  }>;
  purchaseTriggers: Array<{
    text: string;
    effectiveness: number;
    verbatimQuotes: string[];
  }>;
  languagePatterns: Array<{
    pattern: string;
    examples: string[];
    context: string;
  }>;
  competitorMentions: Array<{
    name: string;
    sentiment: number;
    context: string;
  }>;
}

/** Result of a single extraction */
export interface ExtractionResult {
  extractions: CISEExtraction[];
  tokenUsage: TokenUsage;
  modelUsed: string;
}

/** Cost per 1M tokens by provider and model */
const TOKEN_COSTS: Record<string, { input: number; output: number }> = {
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'claude-sonnet-4-20250514': { input: 3, output: 15 },
  'claude-haiku-3-5-20241022': { input: 0.8, output: 4 },
  'gemini-1.5-pro': { input: 1.25, output: 5 },
  'gemini-1.5-flash': { input: 0.075, output: 0.3 },
};

/** Default models per provider */
const DEFAULT_MODELS: Record<LLMProvider, string> = {
  openai: 'gpt-4o',
  anthropic: 'claude-sonnet-4-20250514',
  google: 'gemini-1.5-pro',
};

/** Maximum batch size for concurrent extraction requests */
const MAX_BATCH_SIZE = 10;

/**
 * Validates and sanitizes ProductIntelligenceRaw from LLM response.
 * Throws if required structure is missing.
 */
function validateProductIntelligenceRaw(data: unknown): ProductIntelligenceRaw {
  if (typeof data !== 'object' || data === null) {
    throw new Error('Response must be an object');
  }

  const obj = data as Record<string, unknown>;

  const validateArray = <T>(
    arr: unknown,
    name: string,
    itemValidator: (item: unknown) => T
  ): T[] => {
    if (!Array.isArray(arr)) {
      return [];
    }
    return arr.filter((item): item is T => {
      try {
        itemValidator(item);
        return true;
      } catch {
        return false;
      }
    }).map(itemValidator);
  };

  const validatePainPoint = (item: unknown) => {
    if (typeof item !== 'object' || item === null) throw new Error('Invalid item');
    const i = item as Record<string, unknown>;
    return {
      text: String(i.text ?? ''),
      severity: typeof i.severity === 'number' ? Math.max(0, Math.min(1, i.severity)) : 0.5,
      verbatimQuotes: Array.isArray(i.verbatimQuotes) ? i.verbatimQuotes.filter((q): q is string => typeof q === 'string') : [],
    };
  };

  const validateDesire = (item: unknown) => {
    if (typeof item !== 'object' || item === null) throw new Error('Invalid item');
    const i = item as Record<string, unknown>;
    return {
      text: String(i.text ?? ''),
      intensity: typeof i.intensity === 'number' ? Math.max(0, Math.min(1, i.intensity)) : 0.5,
      verbatimQuotes: Array.isArray(i.verbatimQuotes) ? i.verbatimQuotes.filter((q): q is string => typeof q === 'string') : [],
    };
  };

  const validateObjection = (item: unknown) => {
    if (typeof item !== 'object' || item === null) throw new Error('Invalid item');
    const i = item as Record<string, unknown>;
    return {
      text: String(i.text ?? ''),
      weight: typeof i.weight === 'number' ? Math.max(0, Math.min(1, i.weight)) : 0.5,
      verbatimQuotes: Array.isArray(i.verbatimQuotes) ? i.verbatimQuotes.filter((q): q is string => typeof q === 'string') : [],
    };
  };

  const validateTrigger = (item: unknown) => {
    if (typeof item !== 'object' || item === null) throw new Error('Invalid item');
    const i = item as Record<string, unknown>;
    return {
      text: String(i.text ?? ''),
      effectiveness: typeof i.effectiveness === 'number' ? Math.max(0, Math.min(1, i.effectiveness)) : 0.5,
      verbatimQuotes: Array.isArray(i.verbatimQuotes) ? i.verbatimQuotes.filter((q): q is string => typeof q === 'string') : [],
    };
  };

  const validateLanguagePattern = (item: unknown) => {
    if (typeof item !== 'object' || item === null) throw new Error('Invalid item');
    const i = item as Record<string, unknown>;
    return {
      pattern: String(i.pattern ?? ''),
      examples: Array.isArray(i.examples) ? i.examples.filter((e): e is string => typeof e === 'string') : [],
      context: String(i.context ?? ''),
    };
  };

  const validateCompetitor = (item: unknown) => {
    if (typeof item !== 'object' || item === null) throw new Error('Invalid item');
    const i = item as Record<string, unknown>;
    return {
      name: String(i.name ?? ''),
      sentiment: typeof i.sentiment === 'number' ? Math.max(-1, Math.min(1, i.sentiment)) : 0,
      context: String(i.context ?? ''),
    };
  };

  return {
    painPoints: validateArray(obj.painPoints, 'painPoints', validatePainPoint),
    desires: validateArray(obj.desires, 'desires', validateDesire),
    objections: validateArray(obj.objections, 'objections', validateObjection),
    purchaseTriggers: validateArray(obj.purchaseTriggers, 'purchaseTriggers', validateTrigger),
    languagePatterns: validateArray(obj.languagePatterns, 'languagePatterns', validateLanguagePattern),
    competitorMentions: validateArray(obj.competitorMentions, 'competitorMentions', validateCompetitor),
  };
}

/**
 * Builds the extraction prompt for product intelligence
 */
function buildExtractionPrompt(rawText: string, category: string): string {
  return `You are an expert market researcher analyzing consumer feedback for the "${category}" category in India.

Analyze the following text and extract structured intelligence. Be thorough and capture nuances specific to Indian consumers (language mixing, cultural references, regional preferences).

TEXT TO ANALYZE:
"""
${rawText}
"""

Extract the following categories. For each item, include verbatim quotes from the text as evidence.

RESPOND WITH VALID JSON ONLY (no markdown, no explanation):
{
  "painPoints": [
    {
      "text": "Clear description of the pain point",
      "severity": 0.0-1.0,
      "verbatimQuotes": ["exact quote from text"]
    }
  ],
  "desires": [
    {
      "text": "What the consumer wants",
      "intensity": 0.0-1.0,
      "verbatimQuotes": ["exact quote from text"]
    }
  ],
  "objections": [
    {
      "text": "Reason not to buy/barrier",
      "weight": 0.0-1.0,
      "verbatimQuotes": ["exact quote from text"]
    }
  ],
  "purchaseTriggers": [
    {
      "text": "What made them decide to buy",
      "effectiveness": 0.0-1.0,
      "verbatimQuotes": ["exact quote from text"]
    }
  ],
  "languagePatterns": [
    {
      "pattern": "Common phrase or expression used",
      "examples": ["exact usage 1", "exact usage 2"],
      "context": "When/how this phrase is used"
    }
  ],
  "competitorMentions": [
    {
      "name": "Competitor brand name",
      "sentiment": -1.0 to 1.0,
      "context": "How they mentioned the competitor"
    }
  ]
}

Guidelines:
- Include Hindi/Hinglish phrases as-is (don't translate)
- Capture regional/cultural nuances (festivals, family dynamics, value-for-money focus)
- Severity/intensity/weight are confidence scores (0.0 = uncertain, 1.0 = very clear)
- Sentiment: -1.0 = very negative, 0 = neutral, 1.0 = very positive
- If a category has no relevant data, return empty array []
- Return ONLY the JSON object, no other text`;
}

/**
 * Calls OpenAI API for extraction
 */
async function callOpenAI(
  prompt: string,
  apiKey: string,
  model: string
): Promise<{ content: string; usage: { input: number; output: number } }> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API error: ${response.status}`);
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

/**
 * Calls Anthropic API for extraction
 */
async function callAnthropic(
  prompt: string,
  apiKey: string,
  model: string
): Promise<{ content: string; usage: { input: number; output: number } }> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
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
    throw new Error(`Anthropic API error: ${response.status}`);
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

/**
 * Calls Google Gemini API for extraction
 */
async function callGoogle(
  prompt: string,
  apiKey: string,
  model: string
): Promise<{ content: string; usage: { input: number; output: number } }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Google API error: ${response.status}`);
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
 * Converts raw extraction to CISEExtraction records
 */
function rawToExtractions(
  raw: ProductIntelligenceRaw,
  sourceId: string,
  modelUsed: string
): CISEExtraction[] {
  const now = new Date().toISOString();
  const extractions: CISEExtraction[] = [];

  // Pain points
  for (const item of raw.painPoints) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'pain_point' as ExtractionType,
      data: {
        text: item.text,
        severity: item.severity,
        verbatimQuotes: item.verbatimQuotes,
      },
      modelUsed,
      confidence: item.severity,
      createdAt: now,
    });
  }

  // Desires
  for (const item of raw.desires) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'desire' as ExtractionType,
      data: {
        text: item.text,
        intensity: item.intensity,
        verbatimQuotes: item.verbatimQuotes,
      },
      modelUsed,
      confidence: item.intensity,
      createdAt: now,
    });
  }

  // Objections
  for (const item of raw.objections) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'objection' as ExtractionType,
      data: {
        text: item.text,
        weight: item.weight,
        verbatimQuotes: item.verbatimQuotes,
      },
      modelUsed,
      confidence: item.weight,
      createdAt: now,
    });
  }

  // Purchase triggers
  for (const item of raw.purchaseTriggers) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'trigger' as ExtractionType,
      data: {
        text: item.text,
        effectiveness: item.effectiveness,
        verbatimQuotes: item.verbatimQuotes,
      },
      modelUsed,
      confidence: item.effectiveness,
      createdAt: now,
    });
  }

  // Language patterns
  for (const item of raw.languagePatterns) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'language_pattern' as ExtractionType,
      data: {
        pattern: item.pattern,
        examples: item.examples,
        context: item.context,
      },
      modelUsed,
      confidence: 0.8,
      createdAt: now,
    });
  }

  // Competitor mentions
  for (const item of raw.competitorMentions) {
    extractions.push({
      id: generateId(),
      sourceId,
      extractionType: 'competitor_mention' as ExtractionType,
      data: {
        name: item.name,
        sentiment: item.sentiment,
        context: item.context,
      },
      modelUsed,
      confidence: 0.9,
      createdAt: now,
    });
  }

  return extractions;
}

/**
 * Extracts product intelligence from a single CISE source
 */
export async function extractProductIntelligence(
  source: CISESource,
  config: LLMConfig
): Promise<ExtractionResult> {
  if (!source.rawText || source.rawText.trim().length === 0) {
    return {
      extractions: [],
      tokenUsage: { inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
      modelUsed: '',
    };
  }

  const model = config.model ?? DEFAULT_MODELS[config.provider];
  const prompt = buildExtractionPrompt(source.rawText, source.category);

  let result: { content: string; usage: { input: number; output: number } };

  switch (config.provider) {
    case 'openai':
      result = await callOpenAI(prompt, config.apiKey, model);
      break;
    case 'anthropic':
      result = await callAnthropic(prompt, config.apiKey, model);
      break;
    case 'google':
      result = await callGoogle(prompt, config.apiKey, model);
      break;
    default:
      throw new Error(`Unsupported LLM provider: ${config.provider}`);
  }

  // Parse and validate LLM response
  let raw: ProductIntelligenceRaw;
  try {
    const parsed = JSON.parse(result.content);
    raw = validateProductIntelligenceRaw(parsed);
  } catch (error) {
    // Log only error type, not full response content which may contain sensitive data
    console.error('Failed to parse LLM response:', error instanceof Error ? error.message : 'Invalid JSON');
    throw new Error('LLM returned invalid JSON structure');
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
    tokenUsage,
    modelUsed: model,
  };
}

/**
 * Batch extract product intelligence from multiple sources
 */
export async function extractProductIntelligenceBatch(
  sources: CISESource[],
  config: LLMConfig,
  options: { concurrency?: number; onProgress?: (completed: number, total: number) => void } = {}
): Promise<{
  results: ExtractionResult[];
  totalTokenUsage: TokenUsage;
}> {
  // Enforce max batch size to prevent API quota exhaustion
  if (sources.length > MAX_BATCH_SIZE) {
    throw new Error(`Batch size ${sources.length} exceeds maximum of ${MAX_BATCH_SIZE}. Process in smaller batches.`);
  }

  const { concurrency = 5, onProgress } = options;
  const results: ExtractionResult[] = [];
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
      batch.map((source) => extractProductIntelligence(source, config))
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
