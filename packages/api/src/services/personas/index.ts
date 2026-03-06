/**
 * Personas Service
 *
 * Exports all persona-related services including generation,
 * population weighting, calibration, and jury assembly.
 */

// Generator
export { PersonaGenerator } from './generator.js';
export type {
  GeneratedPersona,
  DigitalBehavior,
  GeneratorOptions,
} from './generator.js';

// Weighting
export { PopulationWeightCalculator } from './weighting.js';
export type {
  WeightEntry,
  WeightMatrix,
  BiasCorrection,
  WeightInputData,
} from './weighting.js';

// Calibrator
export {
  PersonaCalibrator,
  createCalibratedPersona,
  calculatePredictionAccuracy,
} from './calibrator.js';
export type {
  CampaignResult,
  CalibrationHistoryEntry,
  CalibratedPersonaConfig,
  CalibrationStats,
  CalibrationResult,
} from './calibrator.js';

// Jury Manager
export {
  JuryManager,
  assembleJury,
  calculateDiversityScore,
} from './jury.js';
export type {
  JurySessionType,
  CityTier,
  AgeBracket,
  DiversityRequirements,
  JuryAssemblyResult,
  DiversityBreakdown,
} from './jury.js';

// Multilingual
export { MultilingualPersonaManager } from './multilingual.js';
export type {
  IndianLanguage,
  LanguageProfile,
  CodeSwitchPattern,
  CulturalEvent,
  CulturalProfile,
  MultilingualPersona,
  MediaDiet,
  TranslatedEvaluation,
  MultilingualDemographics,
  MultilingualOptions,
} from './multilingual.js';
