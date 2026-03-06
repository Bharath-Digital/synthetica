/**
 * Angle Generator
 *
 * Generates creative angles for each theme, considering persona
 * preferences and ad reception fatigue signals.
 * Uses LLM to create novel, non-fatigued approaches.
 */

import type { PersonaConfig, CISEPackData, LanguagePattern } from '@synthetica/shared';
import type { Theme } from './theme-extractor.js';
import type { AdReceptionProfile, FatigueSignal } from '../cise/ad-reception/analyzer.js';

/** A creative angle for advertising */
export interface Angle {
  /** Unique identifier */
  id: string;
  /** Associated theme ID */
  themeId: string;
  /** Angle name */
  name: string;
  /** Hook text (opening line/concept) */
  hook: string;
  /** Tone of the angle */
  tone: AngleTone;
  /** Target persona IDs this angle is best suited for */
  targetPersonaIds: string[];
  /** Rationale for this angle */
  rationale: string;
  /** Language examples from CISE data */
  languageExamples: string[];
  /** Novelty score: 0-1 (higher = more novel) */
  noveltyScore: number;
}

/** Possible tones for an angle */
export type AngleTone =
  | 'aspirational'
  | 'empathetic'
  | 'humorous'
  | 'educational'
  | 'urgent'
  | 'nostalgic'
  | 'rebellious'
  | 'premium'
  | 'value_focused'
  | 'family_oriented'
  | 'youth_centric';

/** Configuration for angle generation */
export interface AngleGeneratorConfig {
  /** Number of angles to generate per theme */
  anglesPerTheme: number;
  /** Minimum novelty score threshold */
  minNoveltyScore: number;
  /** LLM provider for angle generation */
  llmProvider?: 'openai' | 'anthropic' | 'google';
}

const DEFAULT_CONFIG: AngleGeneratorConfig = {
  anglesPerTheme: 4,
  minNoveltyScore: 0.4,
  llmProvider: 'anthropic',
};

/** Fatigued patterns to avoid */
const FATIGUED_APPROACHES: Record<string, string[]> = {
  celebrity_endorsement: ['celebrity', 'brand ambassador', 'star power', 'famous face'],
  discount_focus: ['sale', 'discount', '% off', 'offer', 'deal'],
  fear_mongering: ['dont miss', 'last chance', 'hurry', 'before its too late'],
  generic_aspiration: ['live your dream', 'be the best', 'achieve greatness'],
  over_promising: ['guaranteed', '100%', 'never fail', 'always works'],
};

/** Tone mapping based on persona characteristics */
const TONE_PERSONA_MAP: Record<string, AngleTone[]> = {
  'A1': ['premium', 'aspirational', 'educational'],
  'A2': ['aspirational', 'premium', 'educational'],
  'A3': ['aspirational', 'value_focused', 'educational'],
  'B1': ['value_focused', 'family_oriented', 'empathetic'],
  'B2': ['value_focused', 'empathetic', 'family_oriented'],
  'C1': ['empathetic', 'urgent', 'value_focused'],
  'C2': ['value_focused', 'urgent', 'empathetic'],
  'D': ['empathetic', 'value_focused', 'urgent'],
  'E1': ['family_oriented', 'empathetic', 'educational'],
  'E2': ['family_oriented', 'empathetic', 'value_focused'],
};

/**
 * Generates a unique ID for an angle
 */
function generateAngleId(): string {
  return `angle_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Calculates novelty score based on fatigue signals
 */
function calculateNoveltyScore(
  angleText: string,
  fatigueSignals: FatigueSignal[]
): number {
  const lowerText = angleText.toLowerCase();
  let penaltyTotal = 0;

  // Check against known fatigued approaches
  for (const [pattern, keywords] of Object.entries(FATIGUED_APPROACHES)) {
    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        penaltyTotal += 0.15;
        break;
      }
    }
  }

  // Check against specific fatigue signals
  for (const signal of fatigueSignals) {
    if (lowerText.includes(signal.pattern.toLowerCase())) {
      // Recent fatigue = higher penalty
      const recencyMultiplier =
        signal.recency === 'recent' ? 1.0 : signal.recency === 'moderate' ? 0.6 : 0.3;
      penaltyTotal += 0.1 * recencyMultiplier;
    }
  }

  return Math.max(0, 1 - penaltyTotal);
}

/**
 * Selects best tone for a persona
 */
function selectToneForPersona(persona: PersonaConfig): AngleTone {
  const nccs = persona.personaJson.nccs;
  const tones = TONE_PERSONA_MAP[nccs] ?? TONE_PERSONA_MAP['B1']!;
  return tones[0]!;
}

/**
 * Extracts relevant language examples for a theme
 */
function extractLanguageExamples(
  theme: Theme,
  languagePatterns: LanguagePattern[]
): string[] {
  const themeWords = new Set(
    theme.name
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );

  const relevantPatterns = languagePatterns.filter((lp) => {
    const patternWords = lp.pattern.toLowerCase().split(/\s+/);
    return patternWords.some((w) => themeWords.has(w));
  });

  // Get examples from relevant patterns
  const examples: string[] = [];
  for (const pattern of relevantPatterns.slice(0, 3)) {
    examples.push(...pattern.examples.slice(0, 2));
  }

  // Add evidence from theme if not enough examples
  if (examples.length < 3) {
    examples.push(...theme.evidence.slice(0, 3 - examples.length));
  }

  return examples.slice(0, 5);
}

/**
 * Generates angles for a single theme
 *
 * @remarks
 * This is a placeholder that should be enhanced with actual LLM calls.
 */
async function generateAnglesForTheme(
  theme: Theme,
  personas: PersonaConfig[],
  languagePatterns: LanguagePattern[],
  fatigueSignals: FatigueSignal[],
  config: AngleGeneratorConfig
): Promise<Angle[]> {
  const angles: Angle[] = [];
  const languageExamples = extractLanguageExamples(theme, languagePatterns);

  // Group personas by preferred tone
  const toneGroups = new Map<AngleTone, PersonaConfig[]>();
  for (const persona of personas) {
    const tone = selectToneForPersona(persona);
    const group = toneGroups.get(tone) ?? [];
    group.push(persona);
    toneGroups.set(tone, group);
  }

  // Generate angles for top tone groups
  const topTones = [...toneGroups.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, config.anglesPerTheme);

  const angleTemplates: Record<AngleTone, { prefix: string; hookStyle: string }> = {
    aspirational: { prefix: 'Dream', hookStyle: 'Imagine a world where...' },
    empathetic: { prefix: 'Understood', hookStyle: 'We get it...' },
    humorous: { prefix: 'Real Talk', hookStyle: 'Lets be honest...' },
    educational: { prefix: 'Discover', hookStyle: 'Did you know...' },
    urgent: { prefix: 'Now', hookStyle: 'Its time to...' },
    nostalgic: { prefix: 'Remember', hookStyle: 'Remember when...' },
    rebellious: { prefix: 'Break Free', hookStyle: 'Why settle for...' },
    premium: { prefix: 'Elevate', hookStyle: 'Experience the difference...' },
    value_focused: { prefix: 'Smart Choice', hookStyle: 'Get more for less...' },
    family_oriented: { prefix: 'Together', hookStyle: 'For you and your loved ones...' },
    youth_centric: { prefix: 'Level Up', hookStyle: 'Your move...' },
  };

  for (const [tone, personasForTone] of topTones) {
    const template = angleTemplates[tone];
    const themeWord = theme.name.split(' ')[0]!;

    const name = `${template.prefix} ${themeWord}`;
    const hook = `${template.hookStyle} ${theme.evidence[0] ?? theme.description}`;

    const noveltyScore = calculateNoveltyScore(
      `${name} ${hook}`,
      fatigueSignals
    );

    // Skip low novelty angles
    if (noveltyScore < config.minNoveltyScore) continue;

    angles.push({
      id: generateAngleId(),
      themeId: theme.id,
      name,
      hook: hook.slice(0, 200),
      tone,
      targetPersonaIds: personasForTone.map((p) => p.id),
      rationale: `This ${tone} approach addresses "${theme.name}" using language patterns from real buyers. ` +
        `It resonates with ${personasForTone.length} persona(s) in the target audience.`,
      languageExamples,
      noveltyScore,
    });
  }

  return angles;
}

/**
 * Angle Generator
 *
 * Generates creative angles for each theme, considering persona
 * preferences, ad reception data, and fatigue signals.
 *
 * @example
 * ```ts
 * const generator = new AngleGenerator();
 * const angles = await generator.generate(themes, personas, adReception);
 *
 * console.log(angles.filter(a => a.noveltyScore > 0.7));
 * ```
 */
export class AngleGenerator {
  private config: AngleGeneratorConfig;

  /**
   * Creates a new AngleGenerator instance
   *
   * @param config - Configuration options
   */
  constructor(config: Partial<AngleGeneratorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Generates angles for themes
   *
   * @param themes - Themes to generate angles for
   * @param personas - Target personas
   * @param adReception - Ad reception profile with fatigue data
   * @param packData - Optional CISE pack data for language patterns
   * @returns Array of generated angles
   */
  async generate(
    themes: Theme[],
    personas: PersonaConfig[],
    adReception: AdReceptionProfile,
    packData?: CISEPackData
  ): Promise<Angle[]> {
    const allAngles: Angle[] = [];
    const languagePatterns = packData?.languagePatterns ?? [];

    for (const theme of themes) {
      const themeAngles = await generateAnglesForTheme(
        theme,
        personas,
        languagePatterns,
        adReception.fatigueSignals,
        this.config
      );
      allAngles.push(...themeAngles);
    }

    // Sort by novelty score
    allAngles.sort((a, b) => b.noveltyScore - a.noveltyScore);

    return allAngles;
  }

  /**
   * Updates configuration
   *
   * @param config - Partial configuration to merge
   * @returns this for chaining
   */
  configure(config: Partial<AngleGeneratorConfig>): this {
    this.config = { ...this.config, ...config };
    return this;
  }
}

/**
 * Convenience function to generate angles
 *
 * @param themes - Themes to generate angles for
 * @param personas - Target personas
 * @param adReception - Ad reception profile
 * @param packData - Optional CISE pack data
 * @returns Array of generated angles
 *
 * @example
 * ```ts
 * const angles = await generateAngles(themes, personas, adReception, cisePackData);
 * const topAngles = angles.slice(0, 10);
 * ```
 */
export async function generateAngles(
  themes: Theme[],
  personas: PersonaConfig[],
  adReception: AdReceptionProfile,
  packData?: CISEPackData
): Promise<Angle[]> {
  const generator = new AngleGenerator();
  return generator.generate(themes, personas, adReception, packData);
}
