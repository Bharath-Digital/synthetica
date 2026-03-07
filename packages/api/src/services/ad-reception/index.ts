/**
 * Ad Reception Services
 *
 * Exports all ad reception analysis services including:
 * - Fatigue detection and rotation suggestions
 * - Format preference analysis
 * - Trust hierarchy analysis
 * - Cultural sensitivity insights
 */

// Fatigue Detector
export { FatigueDetector, createFatigueDetector } from './fatigue-detector.js';
export type {
  FatigueResult,
  FatigueMapEntry,
  FatigueMap,
  AdRotationSuggestion,
  CurrentAd,
} from './fatigue-detector.js';
