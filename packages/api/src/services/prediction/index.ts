// @ts-nocheck
/**
 * Prediction Service
 *
 * Exports all prediction-related services including concept prediction,
 * execution prediction, percentile gating, brief generation, and session orchestration.
 */

// Concept Predictor
export {
  ConceptPredictor,
  createTAFPCell,
} from './concept-predictor.js';
export type {
  TAFPCell,
  JuryVerdict,
  ConceptPrediction,
  CompositeWeights,
  ConceptPredictorConfig,
} from './concept-predictor.js';

// Execution Predictor
export {
  ExecutionPredictor,
  predictExecution,
} from './execution-predictor.js';
export type {
  ExecutionDetails,
  ExecutionQuality,
  ExecutionIssue,
  ExecutionPrediction,
  ExecutionPredictorConfig,
} from './execution-predictor.js';

// Percentile Gate
export {
  PercentileGate,
  gateByPercentile,
  calculatePredictionStatistics,
} from './percentile-gate.js';
export type {
  PercentileThresholds,
  GatedResult,
  PredictionStatistics,
  HistogramBucket,
} from './percentile-gate.js';

// Brief Card Generator
export {
  BriefCardGenerator,
  generateBriefCard,
} from './brief-generator.js';
export type {
  BriefCard,
  BriefGeneratorConfig,
} from './brief-generator.js';

// Session Orchestrator
export {
  SessionOrchestrator,
  createOrchestrator,
  runSession,
} from './session-orchestrator.js';
export type {
  ProgressCallback,
  SessionStage,
  SessionResult,
  SessionOrchestratorConfig,
} from './session-orchestrator.js';

// Two-Stage Gate Logic
export { conceptGate, executionGate } from './gate.js';
