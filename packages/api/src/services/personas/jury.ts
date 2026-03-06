/**
 * Jury Manager
 *
 * Assembles diverse jury panels from persona pools for strategy sessions.
 * Ensures demographic diversity across city tiers, ages, NCCS classes,
 * and applies weighted random selection based on calibration scores.
 */

import type { PersonaConfig, PersonaDefinition } from '@synthetica/shared';
import type { NCCSClass } from '@synthetica/shared';
import { NCCS_CLASSES } from '@synthetica/shared';

/**
 * Session type determines jury size
 */
export type JurySessionType = 'strategy' | 'quick';

/**
 * City tier classification
 */
export type CityTier = 'metro' | 'tier2' | 'tier3' | 'rural';

/**
 * Age bracket for diversity tracking
 */
export type AgeBracket = '18-24' | '25-34' | '35-44' | '45-54' | '55+';

/**
 * Diversity requirements for jury assembly
 */
export interface DiversityRequirements {
  /** Minimum rural personas */
  minRural: number;
  /** Minimum metro personas */
  minMetro: number;
  /** Minimum tier-2 city personas */
  minTier2: number;
  /** Minimum distinct age brackets */
  minAgeBrackets: number;
  /** Minimum distinct NCCS classes */
  minNCCSClasses: number;
}

/**
 * Jury assembly result
 */
export interface JuryAssemblyResult {
  /** Selected jury personas */
  jury: PersonaConfig[];
  /** Diversity score for the assembled jury */
  diversityScore: number;
  /** Breakdown of diversity metrics */
  diversityBreakdown: DiversityBreakdown;
  /** Session type used */
  sessionType: JurySessionType;
  /** Target size for the jury */
  targetSize: number;
}

/**
 * Breakdown of diversity metrics
 */
export interface DiversityBreakdown {
  /** Count by city tier */
  cityTiers: Record<CityTier, number>;
  /** Count by age bracket */
  ageBrackets: Record<AgeBracket, number>;
  /** Count by NCCS class */
  nccsClasses: Partial<Record<NCCSClass, number>>;
  /** Gender distribution */
  genderDistribution: Record<string, number>;
  /** Average calibration score */
  avgCalibrationScore: number;
}

/** Jury size for strategy sessions */
const STRATEGY_JURY_SIZE = 15;

/** Jury size for quick sessions */
const QUICK_JURY_SIZE = 7;

/** Default calibration score for selection weighting */
const DEFAULT_CALIBRATION_SCORE = 0.5;

/** Minimum calibration score for jury eligibility */
const MIN_JURY_CALIBRATION_SCORE = 0.3;

/**
 * Default diversity requirements
 */
const DEFAULT_DIVERSITY_REQUIREMENTS: DiversityRequirements = {
  minRural: 1,
  minMetro: 1,
  minTier2: 1,
  minAgeBrackets: 3,
  minNCCSClasses: 3,
};

/**
 * JuryManager assembles diverse persona panels for strategy sessions.
 *
 * @example
 * ```ts
 * const manager = new JuryManager();
 *
 * // Assemble strategy jury (15 personas)
 * const result = manager.assembleJury('consumer_electronics', 'maharashtra', 'strategy');
 *
 * console.log(result.jury.length); // 15
 * console.log(result.diversityScore); // 0.0 - 1.0
 * ```
 */
export class JuryManager {
  private readonly diversityRequirements: DiversityRequirements;

  /**
   * Creates a new JuryManager
   *
   * @param options - Configuration options
   */
  constructor(options?: {
    diversityRequirements?: Partial<DiversityRequirements>;
  }) {
    this.diversityRequirements = {
      ...DEFAULT_DIVERSITY_REQUIREMENTS,
      ...options?.diversityRequirements,
    };
  }

  /**
   * Assembles a jury of personas for a category+geo combination.
   *
   * - Strategy sessions: 15 personas
   * - Quick sessions: 7 personas
   * - Ensures diversity: at least 1 rural, 1 metro, 1 Tier-2, varied ages, varied NCCS
   * - Weighted random selection: higher calibration_score = more likely selected
   *
   * @param personas - Pool of available personas
   * @param category - Product category
   * @param geo - Geographic region
   * @param sessionType - 'strategy' (15) or 'quick' (7)
   * @returns JuryAssemblyResult with selected personas and diversity metrics
   */
  assembleJury(
    personas: PersonaConfig[],
    category: string,
    geo: string,
    sessionType: JurySessionType
  ): JuryAssemblyResult {
    const targetSize = sessionType === 'strategy' ? STRATEGY_JURY_SIZE : QUICK_JURY_SIZE;

    // Filter eligible personas
    const eligiblePersonas = this.filterEligiblePersonas(personas, category, geo);

    if (eligiblePersonas.length === 0) {
      return {
        jury: [],
        diversityScore: 0,
        diversityBreakdown: this.createEmptyBreakdown(),
        sessionType,
        targetSize,
      };
    }

    // If we have fewer personas than target, use all
    if (eligiblePersonas.length <= targetSize) {
      const breakdown = this.calculateDiversityBreakdown(eligiblePersonas);
      return {
        jury: eligiblePersonas,
        diversityScore: this.diversityScore(eligiblePersonas),
        diversityBreakdown: breakdown,
        sessionType,
        targetSize,
      };
    }

    // First, ensure minimum diversity requirements
    const diversitySlots = this.selectDiversitySlots(eligiblePersonas);

    // Calculate remaining slots
    const remainingSlots = targetSize - diversitySlots.length;

    // Fill remaining slots with weighted random selection
    const remainingPool = eligiblePersonas.filter(
      (p) => !diversitySlots.some((d) => d.id === p.id)
    );

    const additionalSelections = this.weightedRandomSelection(
      remainingPool,
      Math.max(0, remainingSlots)
    );

    // Combine and deduplicate
    const jury = [...diversitySlots, ...additionalSelections];

    // Calculate final diversity metrics
    const breakdown = this.calculateDiversityBreakdown(jury);
    const score = this.diversityScore(jury);

    return {
      jury,
      diversityScore: score,
      diversityBreakdown: breakdown,
      sessionType,
      targetSize,
    };
  }

  /**
   * Calculates diversity score for a jury (0-1).
   *
   * Factors considered:
   * - City tier distribution (25%)
   * - Age bracket distribution (25%)
   * - NCCS class distribution (25%)
   * - Gender balance (25%)
   *
   * @param jury - Array of personas to score
   * @returns Diversity score between 0 and 1
   */
  diversityScore(jury: PersonaConfig[]): number {
    if (jury.length === 0) return 0;

    const breakdown = this.calculateDiversityBreakdown(jury);

    // City tier diversity (entropy-based)
    const cityTierScore = this.calculateDistributionScore(
      Object.values(breakdown.cityTiers),
      4 // 4 possible tiers
    );

    // Age bracket diversity
    const ageBracketScore = this.calculateDistributionScore(
      Object.values(breakdown.ageBrackets),
      5 // 5 possible brackets
    );

    // NCCS class diversity
    const nccsValues = Object.values(breakdown.nccsClasses) as number[];
    const nccsScore = this.calculateDistributionScore(nccsValues, 10); // 10 NCCS classes

    // Gender balance (ideal is 50/50)
    const genderValues = Object.values(breakdown.genderDistribution);
    const firstGender = genderValues[0] ?? 0;
    const secondGender = genderValues[1] ?? 0;
    const genderScore =
      genderValues.length >= 2 ? 1 - Math.abs(firstGender - secondGender) / jury.length : 0;

    // Weighted average
    const totalScore =
      cityTierScore * 0.25 + ageBracketScore * 0.25 + nccsScore * 0.25 + genderScore * 0.25;

    return Math.round(totalScore * 100) / 100;
  }

  /**
   * Filters personas eligible for jury selection
   */
  private filterEligiblePersonas(
    personas: PersonaConfig[],
    category: string,
    geo: string
  ): PersonaConfig[] {
    return personas.filter((p) => {
      // Match category and geo
      if (p.category !== category) return false;

      // Geo matching - check if geo matches or is related
      const personaGeo = p.geo.toLowerCase();
      const targetGeo = geo.toLowerCase();
      if (personaGeo !== targetGeo && !personaGeo.includes(targetGeo)) {
        return false;
      }

      // Minimum calibration score
      const score = p.calibrationScore ?? DEFAULT_CALIBRATION_SCORE;
      if (score < MIN_JURY_CALIBRATION_SCORE) return false;

      return true;
    });
  }

  /**
   * Selects personas to fulfill diversity requirements
   */
  private selectDiversitySlots(personas: PersonaConfig[]): PersonaConfig[] {
    const selected: PersonaConfig[] = [];
    const usedIds = new Set<string>();

    // Helper to select best from filtered pool
    const selectBest = (pool: PersonaConfig[]): PersonaConfig | null => {
      const available = pool.filter((p) => !usedIds.has(p.id));
      if (available.length === 0) return null;

      // Sort by calibration score and pick highest
      const sorted = [...available].sort((a, b) => {
        const scoreA = a.calibrationScore ?? DEFAULT_CALIBRATION_SCORE;
        const scoreB = b.calibrationScore ?? DEFAULT_CALIBRATION_SCORE;
        return scoreB - scoreA;
      });

      return sorted[0]!;
    };

    // Ensure at least one rural persona
    const ruralPersonas = personas.filter((p) => this.getCityTier(p) === 'rural');
    for (let i = 0; i < this.diversityRequirements.minRural; i++) {
      const persona = selectBest(ruralPersonas);
      if (persona) {
        selected.push(persona);
        usedIds.add(persona.id);
      }
    }

    // Ensure at least one metro persona
    const metroPersonas = personas.filter((p) => this.getCityTier(p) === 'metro');
    for (let i = 0; i < this.diversityRequirements.minMetro; i++) {
      const persona = selectBest(metroPersonas);
      if (persona) {
        selected.push(persona);
        usedIds.add(persona.id);
      }
    }

    // Ensure at least one tier-2 persona
    const tier2Personas = personas.filter((p) => this.getCityTier(p) === 'tier2');
    for (let i = 0; i < this.diversityRequirements.minTier2; i++) {
      const persona = selectBest(tier2Personas);
      if (persona) {
        selected.push(persona);
        usedIds.add(persona.id);
      }
    }

    // Ensure age diversity
    const ageBrackets: AgeBracket[] = ['18-24', '25-34', '35-44', '45-54', '55+'];
    let ageBracketsSelected = 0;

    for (const bracket of ageBrackets) {
      if (ageBracketsSelected >= this.diversityRequirements.minAgeBrackets) break;

      const bracketPersonas = personas.filter((p) => this.getAgeBracket(p) === bracket);
      const persona = selectBest(bracketPersonas);

      if (persona) {
        selected.push(persona);
        usedIds.add(persona.id);
        ageBracketsSelected++;
      }
    }

    // Ensure NCCS diversity
    let nccsClassesSelected = 0;

    for (const nccs of NCCS_CLASSES) {
      if (nccsClassesSelected >= this.diversityRequirements.minNCCSClasses) break;

      const nccsPersonas = personas.filter((p) => this.getNCCSClass(p) === nccs);
      const persona = selectBest(nccsPersonas);

      if (persona) {
        selected.push(persona);
        usedIds.add(persona.id);
        nccsClassesSelected++;
      }
    }

    return selected;
  }

  /**
   * Performs weighted random selection based on calibration scores
   */
  private weightedRandomSelection(personas: PersonaConfig[], count: number): PersonaConfig[] {
    if (personas.length === 0 || count <= 0) return [];

    const selected: PersonaConfig[] = [];
    const available = [...personas];

    for (let i = 0; i < count && available.length > 0; i++) {
      // Calculate total weight
      const totalWeight = available.reduce((sum, p) => {
        const score = p.calibrationScore ?? DEFAULT_CALIBRATION_SCORE;
        // Square the score to give higher weight to better performers
        return sum + score * score;
      }, 0);

      // Random selection based on weights
      let random = Math.random() * totalWeight;
      let selectedIdx = 0;

      for (let j = 0; j < available.length; j++) {
        const score = available[j]!.calibrationScore ?? DEFAULT_CALIBRATION_SCORE;
        random -= score * score;

        if (random <= 0) {
          selectedIdx = j;
          break;
        }
      }

      // Add selected persona and remove from available pool
      selected.push(available[selectedIdx]!);
      available.splice(selectedIdx, 1);
    }

    return selected;
  }

  /**
   * Gets city tier from persona
   */
  private getCityTier(persona: PersonaConfig): CityTier {
    const definition = persona.personaJson as PersonaDefinition & { cityTier?: CityTier };

    if (definition.cityTier) {
      return definition.cityTier;
    }

    // Infer from location
    const location = definition.location?.toLowerCase() ?? '';

    const metros = ['mumbai', 'delhi', 'bangalore', 'hyderabad', 'chennai', 'kolkata', 'pune', 'ahmedabad'];
    if (metros.some((m) => location.includes(m))) return 'metro';

    const tier2 = ['jaipur', 'lucknow', 'kanpur', 'nagpur', 'indore', 'bhopal', 'patna', 'vadodara', 'coimbatore', 'kochi'];
    if (tier2.some((c) => location.includes(c))) return 'tier2';

    // Check for rural indicators
    if (location.includes('rural') || location.includes('village') || location.includes('district')) {
      return 'rural';
    }

    return 'tier3';
  }

  /**
   * Gets age bracket from persona
   */
  private getAgeBracket(persona: PersonaConfig): AgeBracket {
    const age = (persona.personaJson as PersonaDefinition).age;

    if (age < 25) return '18-24';
    if (age < 35) return '25-34';
    if (age < 45) return '35-44';
    if (age < 55) return '45-54';
    return '55+';
  }

  /**
   * Gets NCCS class from persona
   */
  private getNCCSClass(persona: PersonaConfig): NCCSClass | null {
    const nccs = (persona.personaJson as PersonaDefinition).nccs;

    if (NCCS_CLASSES.includes(nccs as NCCSClass)) {
      return nccs as NCCSClass;
    }

    return null;
  }

  /**
   * Calculates diversity breakdown for a jury
   */
  private calculateDiversityBreakdown(jury: PersonaConfig[]): DiversityBreakdown {
    const cityTiers: Record<CityTier, number> = { metro: 0, tier2: 0, tier3: 0, rural: 0 };
    const ageBrackets: Record<AgeBracket, number> = {
      '18-24': 0,
      '25-34': 0,
      '35-44': 0,
      '45-54': 0,
      '55+': 0,
    };
    const nccsClasses: Partial<Record<NCCSClass, number>> = {};
    const genderDistribution: Record<string, number> = {};

    let totalCalibrationScore = 0;

    for (const persona of jury) {
      // City tier
      const tier = this.getCityTier(persona);
      cityTiers[tier]++;

      // Age bracket
      const age = this.getAgeBracket(persona);
      ageBrackets[age]++;

      // NCCS class
      const nccs = this.getNCCSClass(persona);
      if (nccs) {
        nccsClasses[nccs] = (nccsClasses[nccs] ?? 0) + 1;
      }

      // Gender
      const gender = (persona.personaJson as PersonaDefinition).gender ?? 'Unknown';
      genderDistribution[gender] = (genderDistribution[gender] ?? 0) + 1;

      // Calibration score
      totalCalibrationScore += persona.calibrationScore ?? DEFAULT_CALIBRATION_SCORE;
    }

    return {
      cityTiers,
      ageBrackets,
      nccsClasses,
      genderDistribution,
      avgCalibrationScore:
        jury.length > 0 ? Math.round((totalCalibrationScore / jury.length) * 100) / 100 : 0,
    };
  }

  /**
   * Creates empty diversity breakdown
   */
  private createEmptyBreakdown(): DiversityBreakdown {
    return {
      cityTiers: { metro: 0, tier2: 0, tier3: 0, rural: 0 },
      ageBrackets: { '18-24': 0, '25-34': 0, '35-44': 0, '45-54': 0, '55+': 0 },
      nccsClasses: {},
      genderDistribution: {},
      avgCalibrationScore: 0,
    };
  }

  /**
   * Calculates normalized distribution score (entropy-based)
   */
  private calculateDistributionScore(values: number[], maxCategories: number): number {
    const total = values.reduce((sum, v) => sum + v, 0);
    if (total === 0) return 0;

    // Count non-zero categories
    const nonZeroCategories = values.filter((v) => v > 0).length;

    // Base score from category coverage
    const coverageScore = nonZeroCategories / maxCategories;

    // Entropy-based evenness score
    let entropy = 0;
    for (const value of values) {
      if (value > 0) {
        const p = value / total;
        entropy -= p * Math.log2(p);
      }
    }

    const maxEntropy = Math.log2(nonZeroCategories || 1);
    const evennessScore = maxEntropy > 0 ? entropy / maxEntropy : 0;

    // Combined score (coverage + evenness)
    return coverageScore * 0.5 + evennessScore * 0.5;
  }
}

/**
 * Assembles a jury using default configuration
 *
 * @param personas - Pool of available personas
 * @param category - Product category
 * @param geo - Geographic region
 * @param sessionType - 'strategy' or 'quick'
 * @returns JuryAssemblyResult with selected personas
 */
export function assembleJury(
  personas: PersonaConfig[],
  category: string,
  geo: string,
  sessionType: JurySessionType
): JuryAssemblyResult {
  const manager = new JuryManager();
  return manager.assembleJury(personas, category, geo, sessionType);
}

/**
 * Calculates diversity score for an array of personas
 *
 * @param personas - Array of personas to score
 * @returns Diversity score between 0 and 1
 */
export function calculateDiversityScore(personas: PersonaConfig[]): number {
  const manager = new JuryManager();
  return manager.diversityScore(personas);
}
