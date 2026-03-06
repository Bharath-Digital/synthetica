/**
 * Demographics Service
 * Parsers and ETL for Indian demographic data sources
 */

// HCES Parser
export {
  parseHCES,
  INDIAN_STATES,
  NSSO_STATE_CODES,
  NCCS_CATEGORIES,
  HCES_CATEGORY_MAP,
  type IndianState,
  type NCCSCategory,
  type SyntheticaCategory,
  type HCESParseResult,
} from './hces-parser';

// TRAI Parser
export {
  parseTRAI,
  TELECOM_CIRCLE_MAP,
  TELECOM_CIRCLES,
  getStatesForCircle,
  getCircleForState,
  type TRAIParseResult,
} from './trai-parser';

// RBI Parser
export { parseRBI, SURVEY_MONTHS, type RBIParseResult } from './rbi-parser';

// ETL
export {
  DemographicETL,
  createDemographicETL,
  type ETLConfig,
  type ETLProgress,
  type ETLResult,
  type RefreshAllResult,
  type ProgressCallback,
} from './etl';
