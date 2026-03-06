/**
 * Recommendation Service
 *
 * Exports all recommendation-related services including the main engine,
 * anomaly detection, fatigue prediction, and budget optimization.
 */

// Recommendation Engine
export {
  RecommendationEngine,
  createRecommendationEngine,
} from './engine.js';

// Types
export type {
  // Enums/Unions
  AnomalySeverity,
  RecommendationPriority,
  RecommendationCategory,
  AnomalyType,
  CampaignStatus,
  AdFormat,

  // Core Types
  MetricsWindow,
  CampaignMetrics,
  Creative,
  ActiveCampaign,
  Anomaly,
  FatigueAnalysis,
  BudgetPlan,
  BudgetAllocation,
  DaypartingRecommendation,
  GeoAdjustment,
  RefreshBrief,
  Recommendation,
  RecommendationSet,
  TAFPCell,
  TAFPMatrix,
  RecommendationEngineConfig,
} from './engine.js';
