/**
 * Compliance Linter (F8)
 *
 * Validates brief cards against regulatory requirements including:
 * - DPDP Act 2023 (Digital Personal Data Protection)
 * - ASCI (Advertising Standards Council of India) guidelines
 * - Category-specific regulations (supplements, pharma, etc.)
 * - Cultural sensitivity for Indian market
 * - Platform-specific policies (Meta, Google, YouTube)
 */

import type { BriefCard } from '@synthetica/shared';

// ============================================================================
// TYPES
// ============================================================================

/** Severity level of a compliance issue */
export type ComplianceSeverity = 'critical' | 'warning' | 'info';

/** A single compliance issue found during linting */
export interface ComplianceIssue {
  /** Rule identifier */
  rule: string;
  /** Severity of the issue */
  severity: ComplianceSeverity;
  /** Human-readable description of the issue */
  description: string;
  /** Suggested fix for the issue */
  fix: string;
}

/** Result of compliance linting */
export interface ComplianceResult {
  /** Whether all compliance checks passed */
  passed: boolean;
  /** List of compliance issues found */
  issues: ComplianceIssue[];
  /** Suggestions for improvement */
  suggestions: string[];
  /** Required disclaimers that must be included */
  requiredDisclaimers: string[];
}

/** Configuration for the compliance linter */
export interface ComplianceLinterConfig {
  /** Whether to enable strict mode (fails on warnings) */
  strictMode: boolean;
  /** Custom rules to apply */
  customRules: ComplianceRule[];
  /** Locale for cultural sensitivity checks */
  locale: string;
}

/** A compliance rule definition */
export interface ComplianceRule {
  /** Unique rule identifier */
  id: string;
  /** Rule name */
  name: string;
  /** Rule description */
  description: string;
  /** Categories this rule applies to */
  categories: string[];
  /** Geos this rule applies to */
  geos: string[];
  /** Function to check the rule */
  check: (brief: BriefCard, category: string, geo: string) => ComplianceIssue | null;
}

// ============================================================================
// CONSTANTS
// ============================================================================

/** Personal data patterns (DPDP Act) */
const PERSONAL_DATA_PATTERNS = [
  /\b\d{12}\b/g, // Aadhaar-like numbers
  /\b\d{10}\b/g, // Phone numbers
  /\b[A-Z]{5}\d{4}[A-Z]\b/g, // PAN card pattern
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, // Email
  /\b(?:Mr\.|Mrs\.|Ms\.|Dr\.)\s+[A-Z][a-z]+\s+[A-Z][a-z]+\b/g, // Names with titles
];

/** Health claim keywords that need disclaimers */
const HEALTH_CLAIM_KEYWORDS = [
  'cure',
  'treat',
  'heal',
  'remedy',
  'medicine',
  'therapeutic',
  'clinically proven',
  'scientifically proven',
  'doctor recommended',
  'guaranteed results',
  'miracle',
  'instant relief',
  '100% effective',
  'no side effects',
];

/** ASCI prohibited terms for health supplements */
const ASCI_PROHIBITED_TERMS = [
  'substitute for medicine',
  'replace medical treatment',
  'better than medicine',
  'no need for doctor',
  'permanent cure',
  'magical',
  'wonder drug',
  'secret formula',
];

/** Cultural sensitivity terms for Indian market */
const CULTURAL_SENSITIVITY_TERMS = [
  { pattern: /\bcaste\b/gi, reason: 'References to caste system' },
  { pattern: /\breligion\b/gi, reason: 'Religious references need careful review' },
  { pattern: /\bcommunal\b/gi, reason: 'Communal references' },
  { pattern: /\bpolitical\b/gi, reason: 'Political references' },
  { pattern: /\bnationalist\b/gi, reason: 'Nationalist sentiment' },
  { pattern: /\banti-national\b/gi, reason: 'Anti-national references' },
];

/** Required supplement disclaimer (FSSAI) */
const SUPPLEMENT_DISCLAIMER =
  'This product is not intended to diagnose, treat, cure, or prevent any disease. Please consult your healthcare provider before use.';

/** Required Ayurvedic disclaimer */
const AYURVEDIC_DISCLAIMER =
  'This is a traditional Ayurvedic preparation. Results may vary. Not intended for medical use.';

/** Meta Ad Policy keywords that may cause rejection */
const META_POLICY_VIOLATIONS = [
  { pattern: /\bbefore\s+and\s+after\b/gi, reason: 'Before/after transformations restricted' },
  { pattern: /\bguaranteed\b/gi, reason: 'Guarantee claims restricted' },
  { pattern: /\bfree\s+trial\b/gi, reason: 'Free trial language restricted' },
  { pattern: /\byou\s+must\b/gi, reason: 'Aggressive language' },
  { pattern: /\blimited\s+time\b/gi, reason: 'Urgency tactics may be flagged' },
];

/** Google Ads restricted content patterns */
const GOOGLE_POLICY_VIOLATIONS = [
  { pattern: /\bcbd\b/gi, reason: 'CBD products restricted' },
  { pattern: /\bsteroids?\b/gi, reason: 'Steroid references restricted' },
  { pattern: /\bweight\s+loss\s+pill\b/gi, reason: 'Weight loss pill claims restricted' },
  { pattern: /\bget\s+rich\b/gi, reason: 'Get rich claims restricted' },
];

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Extracts all text from a brief card for analysis
 */
function extractBriefText(brief: BriefCard): string {
  const texts = [
    brief.headline,
    brief.bodyCopy,
    brief.cta,
    brief.visualDirection,
    brief.toneNotes,
  ];
  return texts.filter(Boolean).join(' ');
}

/**
 * Checks if text contains personal data patterns
 */
function containsPersonalData(text: string): string[] {
  const matches: string[] = [];

  for (const pattern of PERSONAL_DATA_PATTERNS) {
    const found = text.match(pattern);
    if (found) {
      matches.push(...found);
    }
  }

  return matches;
}

/**
 * Checks for health claim keywords
 */
function findHealthClaims(text: string): string[] {
  const lowerText = text.toLowerCase();
  return HEALTH_CLAIM_KEYWORDS.filter((keyword) =>
    lowerText.includes(keyword.toLowerCase())
  );
}

/**
 * Checks for ASCI prohibited terms
 */
function findASCIViolations(text: string): string[] {
  const lowerText = text.toLowerCase();
  return ASCI_PROHIBITED_TERMS.filter((term) =>
    lowerText.includes(term.toLowerCase())
  );
}

/**
 * Checks for cultural sensitivity issues
 */
function findCulturalIssues(
  text: string
): Array<{ term: string; reason: string }> {
  const issues: Array<{ term: string; reason: string }> = [];

  for (const { pattern, reason } of CULTURAL_SENSITIVITY_TERMS) {
    const matches = text.match(pattern);
    if (matches) {
      for (const match of matches) {
        issues.push({ term: match, reason });
      }
    }
  }

  return issues;
}

/**
 * Checks for Meta Ad policy violations
 */
function findMetaPolicyViolations(
  text: string
): Array<{ match: string; reason: string }> {
  const violations: Array<{ match: string; reason: string }> = [];

  for (const { pattern, reason } of META_POLICY_VIOLATIONS) {
    const matches = text.match(pattern);
    if (matches) {
      for (const match of matches) {
        violations.push({ match, reason });
      }
    }
  }

  return violations;
}

/**
 * Checks for Google Ad policy violations
 */
function findGooglePolicyViolations(
  text: string
): Array<{ match: string; reason: string }> {
  const violations: Array<{ match: string; reason: string }> = [];

  for (const { pattern, reason } of GOOGLE_POLICY_VIOLATIONS) {
    const matches = text.match(pattern);
    if (matches) {
      for (const match of matches) {
        violations.push({ match, reason });
      }
    }
  }

  return violations;
}

// ============================================================================
// COMPLIANCE LINTER CLASS
// ============================================================================

const DEFAULT_CONFIG: ComplianceLinterConfig = {
  strictMode: false,
  customRules: [],
  locale: 'en-IN',
};

/**
 * ComplianceLinter validates brief cards against regulatory requirements.
 *
 * @example
 * ```ts
 * const linter = new ComplianceLinter();
 * const result = linter.lint(briefCard, 'health_supplements', 'IN');
 *
 * if (!result.passed) {
 *   console.log('Issues found:', result.issues);
 *   console.log('Required disclaimers:', result.requiredDisclaimers);
 * }
 * ```
 */
export class ComplianceLinter {
  private config: ComplianceLinterConfig;

  constructor(config: Partial<ComplianceLinterConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Lints a brief card for compliance issues
   *
   * @param brief - The brief card to lint
   * @param category - Product category (e.g., 'health_supplements', 'ayurvedic')
   * @param geo - Geographic region (e.g., 'IN', 'IN-MH')
   * @returns Compliance result with issues and required disclaimers
   */
  lint(brief: BriefCard, category: string, geo: string): ComplianceResult {
    const issues: ComplianceIssue[] = [];
    const suggestions: string[] = [];
    const requiredDisclaimers: string[] = [];
    const text = extractBriefText(brief);

    // DPDP Act 2023 checks
    const personalData = containsPersonalData(text);
    if (personalData.length > 0) {
      issues.push({
        rule: 'DPDP-001',
        severity: 'critical',
        description: `Personal data detected in brief: ${personalData.slice(0, 3).join(', ')}${personalData.length > 3 ? '...' : ''}`,
        fix: 'Remove all personal identifiable information from the brief. Use anonymized or hypothetical data instead.',
      });
    }

    // Check for consent language if personalization is mentioned
    if (text.toLowerCase().includes('personalized') || text.toLowerCase().includes('customized')) {
      if (!text.toLowerCase().includes('consent')) {
        issues.push({
          rule: 'DPDP-002',
          severity: 'warning',
          description: 'Personalization mentioned but no consent language present',
          fix: 'Add consent disclosure when using personalized messaging.',
        });
        suggestions.push('Consider adding: "Based on your preferences" or similar consent-aware language');
      }
    }

    // ASCI checks (applicable to India)
    if (geo.startsWith('IN')) {
      // Health claim checks
      const healthClaims = findHealthClaims(text);
      if (healthClaims.length > 0) {
        issues.push({
          rule: 'ASCI-001',
          severity: 'warning',
          description: `Potentially misleading health claims found: ${healthClaims.join(', ')}`,
          fix: 'Rephrase health claims to be factual and supported by evidence. Add appropriate disclaimers.',
        });
      }

      // Prohibited terms check
      const asciViolations = findASCIViolations(text);
      if (asciViolations.length > 0) {
        issues.push({
          rule: 'ASCI-002',
          severity: 'critical',
          description: `ASCI prohibited terms found: ${asciViolations.join(', ')}`,
          fix: 'Remove or rephrase prohibited terms to comply with ASCI guidelines.',
        });
      }
    }

    // Category-specific checks
    if (this.isSupplementCategory(category)) {
      // Supplements need FSSAI disclaimer
      requiredDisclaimers.push(SUPPLEMENT_DISCLAIMER);

      // Check for specific supplement violations
      if (text.toLowerCase().includes('diagnose') || text.toLowerCase().includes('treat')) {
        issues.push({
          rule: 'CAT-SUPP-001',
          severity: 'critical',
          description: 'Supplements cannot claim to diagnose or treat diseases',
          fix: 'Rephrase to focus on wellness support rather than medical claims.',
        });
      }

      suggestions.push('Include FSSAI license number in final creative');
      suggestions.push('Consider adding: "Results may vary based on individual factors"');
    }

    if (this.isAyurvedicCategory(category)) {
      requiredDisclaimers.push(AYURVEDIC_DISCLAIMER);

      if (!text.toLowerCase().includes('traditional') && !text.toLowerCase().includes('ayurved')) {
        suggestions.push('Consider highlighting the Ayurvedic heritage for authenticity');
      }
    }

    // Cultural sensitivity checks for Indian market
    if (geo.startsWith('IN')) {
      const culturalIssues = findCulturalIssues(text);
      for (const issue of culturalIssues) {
        issues.push({
          rule: 'CULT-001',
          severity: 'warning',
          description: `Cultural sensitivity concern: "${issue.term}" - ${issue.reason}`,
          fix: 'Review and potentially remove or rephrase culturally sensitive content.',
        });
      }
    }

    // Platform policy checks
    const metaViolations = findMetaPolicyViolations(text);
    for (const violation of metaViolations) {
      issues.push({
        rule: 'META-001',
        severity: 'warning',
        description: `Meta Ad policy concern: "${violation.match}" - ${violation.reason}`,
        fix: 'Rephrase to comply with Meta advertising policies.',
      });
    }

    const googleViolations = findGooglePolicyViolations(text);
    for (const violation of googleViolations) {
      issues.push({
        rule: 'GOOG-001',
        severity: 'warning',
        description: `Google Ad policy concern: "${violation.match}" - ${violation.reason}`,
        fix: 'Rephrase to comply with Google advertising policies.',
      });
    }

    // Apply custom rules
    for (const rule of this.config.customRules) {
      if (
        (rule.categories.length === 0 || rule.categories.includes(category)) &&
        (rule.geos.length === 0 || rule.geos.some((g) => geo.startsWith(g)))
      ) {
        const issue = rule.check(brief, category, geo);
        if (issue) {
          issues.push(issue);
        }
      }
    }

    // Determine if passed
    const hasCritical = issues.some((i) => i.severity === 'critical');
    const hasWarning = issues.some((i) => i.severity === 'warning');
    const passed = !hasCritical && (!this.config.strictMode || !hasWarning);

    return {
      passed,
      issues,
      suggestions,
      requiredDisclaimers,
    };
  }

  /**
   * Checks if category is a health supplement
   */
  private isSupplementCategory(category: string): boolean {
    const supplementCategories = [
      'health_supplements',
      'dietary_supplements',
      'vitamins',
      'minerals',
      'protein',
      'sports_nutrition',
      'nutraceuticals',
    ];
    return supplementCategories.some((c) =>
      category.toLowerCase().includes(c.replace('_', ' ')) ||
      category.toLowerCase().includes(c)
    );
  }

  /**
   * Checks if category is Ayurvedic
   */
  private isAyurvedicCategory(category: string): boolean {
    const ayurvedicCategories = [
      'ayurvedic',
      'ayurveda',
      'herbal',
      'traditional_medicine',
      'chyawanprash',
    ];
    return ayurvedicCategories.some((c) =>
      category.toLowerCase().includes(c.replace('_', ' ')) ||
      category.toLowerCase().includes(c)
    );
  }

  /**
   * Adds a custom compliance rule
   */
  addRule(rule: ComplianceRule): this {
    this.config.customRules.push(rule);
    return this;
  }

  /**
   * Enables or disables strict mode
   */
  setStrictMode(enabled: boolean): this {
    this.config.strictMode = enabled;
    return this;
  }

  /**
   * Gets all required disclaimers for a category and geo
   */
  getRequiredDisclaimers(category: string, geo: string): string[] {
    const disclaimers: string[] = [];

    if (this.isSupplementCategory(category)) {
      disclaimers.push(SUPPLEMENT_DISCLAIMER);
    }

    if (this.isAyurvedicCategory(category)) {
      disclaimers.push(AYURVEDIC_DISCLAIMER);
    }

    return disclaimers;
  }
}

/**
 * Convenience function to lint a brief card
 */
export function lintBrief(
  brief: BriefCard,
  category: string,
  geo: string,
  config?: Partial<ComplianceLinterConfig>
): ComplianceResult {
  const linter = new ComplianceLinter(config);
  return linter.lint(brief, category, geo);
}

/**
 * Checks if a brief is compliant (no critical issues)
 */
export function isCompliant(
  brief: BriefCard,
  category: string,
  geo: string
): boolean {
  const result = lintBrief(brief, category, geo);
  return result.passed;
}
