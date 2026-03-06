/**
 * Strategy Service
 *
 * Exports all strategy-related services including theme extraction,
 * angle generation, format recommendation, matrix building, and LLM jury.
 */

// Theme Extractor
export { ThemeExtractor, extractThemes } from './theme-extractor.js';
export type { Theme, ThemeExtractorConfig } from './theme-extractor.js';

// Angle Generator
export { AngleGenerator, generateAngles } from './angle-generator.js';
export type { Angle, AngleTone, AngleGeneratorConfig } from './angle-generator.js';

// Format Recommender
export { FormatRecommender, recommendFormats } from './format-recommender.js';
export type {
  AdFormat,
  FormatRecommendation,
  FormatRecommenderConfig,
} from './format-recommender.js';

// Strategy Matrix Builder
export { StrategyMatrixBuilder, buildStrategyMatrix } from './matrix-builder.js';
export type { TAFPCell, MatrixBuilderConfig } from './matrix-builder.js';

// LLM Jury
export { LLMJury, createLLMJury } from './llm-jury.js';
export type {
  LLMProvider,
  ModelConfig,
  ModelScore,
  JuryEvaluation,
  LLMJuryConfig,
} from './llm-jury.js';
