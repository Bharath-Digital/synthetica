/**
 * CISE Extraction Pipeline
 *
 * Orchestrates the extraction of product intelligence and ad reception
 * data from raw CISE sources using LLM providers.
 */

import type { CISESource, CISEExtraction } from '@synthetica/shared';
import {
  extractProductIntelligence,
  extractProductIntelligenceBatch,
  type LLMConfig,
  type LLMProvider,
  type TokenUsage,
  type ExtractionResult,
} from './product-intelligence';
import {
  extractAdReception,
  extractAdReceptionBatch,
  aggregateAdReception,
  type AdReceptionRaw,
  type AdReceptionExtractionResult,
} from './ad-reception';

// Re-export types
export type { LLMConfig, LLMProvider, TokenUsage, ExtractionResult };
export type { AdReceptionRaw, AdReceptionExtractionResult };

// Re-export functions
export {
  extractProductIntelligence,
  extractProductIntelligenceBatch,
  extractAdReception,
  extractAdReceptionBatch,
  aggregateAdReception,
};

/** Pipeline progress callback */
export type ProgressCallback = (progress: PipelineProgress) => void;

/** Pipeline progress state */
export interface PipelineProgress {
  stage: 'product_intelligence' | 'ad_reception' | 'completed';
  completed: number;
  total: number;
  currentSource?: string;
}

/** Pipeline result */
export interface PipelineResult {
  extractions: CISEExtraction[];
  productIntelligenceResults: ExtractionResult[];
  adReceptionResults: AdReceptionExtractionResult[];
  totalTokenUsage: TokenUsage;
  duration: number;
}

/** Pipeline options */
export interface PipelineOptions {
  /** Max concurrent LLM calls (default: 5) */
  concurrency?: number;
  /** Progress callback */
  onProgress?: ProgressCallback;
  /** Skip ad reception extraction */
  skipAdReception?: boolean;
  /** Platforms to treat as ad reception sources */
  adReceptionPlatforms?: string[];
}

/** Default platforms for ad reception analysis */
const DEFAULT_AD_RECEPTION_PLATFORMS = [
  'youtube',
  'reddit',
  'twitter',
  'instagram',
  'facebook',
];

/**
 * CISE Extraction Pipeline
 *
 * Processes raw CISE sources through LLM extraction to produce
 * structured intelligence data.
 */
export class ExtractionPipeline {
  private config: LLMConfig;
  private options: Required<PipelineOptions>;

  constructor(config: LLMConfig, options: PipelineOptions = {}) {
    this.config = config;
    this.options = {
      concurrency: options.concurrency ?? 5,
      onProgress: options.onProgress ?? (() => {}),
      skipAdReception: options.skipAdReception ?? false,
      adReceptionPlatforms: options.adReceptionPlatforms ?? DEFAULT_AD_RECEPTION_PLATFORMS,
    };
  }

  /**
   * Process an array of CISE sources
   *
   * Automatically routes sources to appropriate extractors based on
   * source type and platform.
   */
  async process(sources: CISESource[]): Promise<PipelineResult> {
    const startTime = Date.now();
    const allExtractions: CISEExtraction[] = [];
    const productResults: ExtractionResult[] = [];
    const adReceptionResults: AdReceptionExtractionResult[] = [];

    const totalTokenUsage: TokenUsage = {
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };

    // Separate sources into product intelligence and ad reception
    const productSources: CISESource[] = [];
    const adReceptionSources: CISESource[] = [];

    for (const source of sources) {
      const platform = source.platform?.toLowerCase() ?? '';
      const isAdReceptionSource = this.options.adReceptionPlatforms.some(
        (p) => platform.includes(p)
      );

      if (!this.options.skipAdReception && isAdReceptionSource) {
        adReceptionSources.push(source);
      } else {
        productSources.push(source);
      }
    }

    const totalSources = productSources.length + adReceptionSources.length;
    let processedCount = 0;

    // Process product intelligence sources
    if (productSources.length > 0) {
      const { results, totalTokenUsage: productTokens } =
        await extractProductIntelligenceBatch(productSources, this.config, {
          concurrency: this.options.concurrency,
          onProgress: (completed, total) => {
            processedCount = completed;
            this.options.onProgress({
              stage: 'product_intelligence',
              completed: processedCount,
              total: totalSources,
              currentSource: productSources[completed - 1]?.id,
            });
          },
        });

      for (const result of results) {
        productResults.push(result);
        allExtractions.push(...result.extractions);
      }

      totalTokenUsage.inputTokens += productTokens.inputTokens;
      totalTokenUsage.outputTokens += productTokens.outputTokens;
      totalTokenUsage.estimatedCostUsd += productTokens.estimatedCostUsd;
    }

    // Process ad reception sources
    if (adReceptionSources.length > 0) {
      const { results, totalTokenUsage: adReceptionTokens } =
        await extractAdReceptionBatch(adReceptionSources, this.config, {
          concurrency: this.options.concurrency,
          onProgress: (completed, _total) => {
            processedCount = productSources.length + completed;
            this.options.onProgress({
              stage: 'ad_reception',
              completed: processedCount,
              total: totalSources,
              currentSource: adReceptionSources[completed - 1]?.id,
            });
          },
        });

      for (const result of results) {
        adReceptionResults.push(result);
        allExtractions.push(...result.extractions);
      }

      totalTokenUsage.inputTokens += adReceptionTokens.inputTokens;
      totalTokenUsage.outputTokens += adReceptionTokens.outputTokens;
      totalTokenUsage.estimatedCostUsd += adReceptionTokens.estimatedCostUsd;
    }

    // Signal completion
    this.options.onProgress({
      stage: 'completed',
      completed: totalSources,
      total: totalSources,
    });

    return {
      extractions: allExtractions,
      productIntelligenceResults: productResults,
      adReceptionResults,
      totalTokenUsage,
      duration: Date.now() - startTime,
    };
  }

  /**
   * Process a single source
   */
  async processOne(source: CISESource): Promise<ExtractionResult | AdReceptionExtractionResult> {
    const platform = source.platform?.toLowerCase() ?? '';
    const isAdReceptionSource = this.options.adReceptionPlatforms.some(
      (p) => platform.includes(p)
    );

    if (!this.options.skipAdReception && isAdReceptionSource) {
      return extractAdReception(source, this.config);
    }

    return extractProductIntelligence(source, this.config);
  }

  /**
   * Get aggregated ad reception insights
   */
  getAggregatedAdReception(results: AdReceptionExtractionResult[]) {
    return aggregateAdReception(results);
  }

  /**
   * Estimate cost for processing sources
   */
  estimateCost(sources: CISESource[]): {
    estimatedInputTokens: number;
    estimatedOutputTokens: number;
    estimatedCostUsd: number;
  } {
    // Rough estimates based on typical source sizes
    const AVG_INPUT_TOKENS_PER_SOURCE = 1500;
    const AVG_OUTPUT_TOKENS_PER_SOURCE = 800;

    const totalInputTokens = sources.length * AVG_INPUT_TOKENS_PER_SOURCE;
    const totalOutputTokens = sources.length * AVG_OUTPUT_TOKENS_PER_SOURCE;

    // Use GPT-4o pricing as baseline
    const inputCost = (totalInputTokens / 1_000_000) * 2.5;
    const outputCost = (totalOutputTokens / 1_000_000) * 10;

    return {
      estimatedInputTokens: totalInputTokens,
      estimatedOutputTokens: totalOutputTokens,
      estimatedCostUsd: Math.round((inputCost + outputCost) * 100) / 100,
    };
  }
}

/**
 * Create an extraction pipeline from environment variables
 */
export function createPipelineFromEnv(env: {
  LLM_PROVIDER?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  GOOGLE_API_KEY?: string;
}): ExtractionPipeline {
  const provider = (env.LLM_PROVIDER ?? 'openai') as LLMProvider;

  let apiKey: string;
  switch (provider) {
    case 'openai':
      apiKey = env.OPENAI_API_KEY ?? '';
      break;
    case 'anthropic':
      apiKey = env.ANTHROPIC_API_KEY ?? '';
      break;
    case 'google':
      apiKey = env.GOOGLE_API_KEY ?? '';
      break;
    default:
      throw new Error(`Unsupported LLM_PROVIDER: ${provider}`);
  }

  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error(`Missing or empty API key for provider: ${provider}. Check your environment variables.`);
  }

  return new ExtractionPipeline({ provider, apiKey });
}
