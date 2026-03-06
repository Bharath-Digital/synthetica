/**
 * Compliance Services
 *
 * Provides regulatory compliance tools including:
 * - ASCI (Advertising Standards Council of India) compliance
 * - DPDP (Digital Personal Data Protection) Act 2023 compliance
 * - Platform-specific policy checks
 */

// Compliance Linter (ASCI, platform policies)
export {
  ComplianceLinter,
  lintBrief,
  isCompliant,
} from './linter.js';
export type {
  ComplianceSeverity,
  ComplianceIssue,
  ComplianceResult,
  ComplianceLinterConfig,
  ComplianceRule,
} from './linter.js';

// DPDP Compliance
export { DPDPCompliance } from './dpdp.js';
export type {
  AuditResult,
  DataMinimizationResult,
  ErasureResult,
} from './dpdp.js';
