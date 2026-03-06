/**
 * Shadow Mode Services
 *
 * Shadow mode allows brands to validate Synthetica's prediction accuracy
 * by running historical campaigns through the prediction pipeline and
 * comparing results against actual performance.
 */

// CSV Importer
export { CSVImporter } from './csv-importer.js';
export type {
  CSVCampaignRow,
  ParsedCampaign,
  ImportError,
  ImportSummary,
} from './csv-importer.js';

// Campaign Ingester
export { CampaignIngester } from './campaign-ingester.js';
export type {
  AdPlatform,
  MediaType,
  AdFormat,
  HistoricalCampaign,
  ValidationResult,
  NormalizedMetrics,
  IngestedCampaign,
} from './campaign-ingester.js';

// Retroactive Predictor
export { RetroactivePredictor } from './retroactive-predictor.js';
export type {
  CISEPackData,
  CISETheme,
  CompetitorInsight,
  CulturalSignal,
  CategoryBenchmarks,
  JuryVerdict,
  ShadowPrediction,
  PredictionError,
} from './retroactive-predictor.js';

// Accuracy Tracker
export { AccuracyTracker } from './accuracy-tracker.js';
export type {
  AccuracyBreakdown,
  DimensionAccuracy,
  ConfidenceInterval,
  AccuracyReport,
  ErrorDistribution,
} from './accuracy-tracker.js';

// Calibration Loop
export { CalibrationLoop } from './calibration-loop.js';
export type {
  CompositeWeights,
  CategoryWeightAdjustment,
  CalibrationLoopResult,
} from './calibration-loop.js';

// Self-Competition Detector
export { SelfCompetitionDetector } from './self-competition.js';
export type {
  BrandCampaign,
  NewCell,
  RiskLevel,
  CompetitionResult,
} from './self-competition.js';
