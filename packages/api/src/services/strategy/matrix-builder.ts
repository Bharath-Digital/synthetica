/**
 * Strategy Matrix Builder
 *
 * Combines Theme × Angle × Format × Persona (TAFP) into a ranked matrix.
 * Each cell receives a preliminary score and is pruned by percentile gating.
 */

import type { StrategySession, PersonaConfig } from '@synthetica/shared';
import type { Theme } from './theme-extractor.js';
import type { Angle } from './angle-generator.js';
import type { FormatRecommendation, AdFormat } from './format-recommender.js';

/** A cell in the TAFP strategy matrix */
export interface TAFPCell {
  /** Unique identifier */
  id: string;
  /** Session this cell belongs to */
  sessionId: string;
  /** Theme component */
  theme: {
    id: string;
    name: string;
    liftPotential: number;
  };
  /** Angle component */
  angle: {
    id: string;
    name: string;
    hook: string;
    tone: string;
    noveltyScore: number;
  };
  /** Format component */
  format: {
    type: AdFormat;
    trustScore: number;
    fatigueRisk: number;
    estimatedCPM: number;
  };
  /** Persona component */
  persona: {
    id: string;
    name: string;
    nccs: string;
    relevanceScore: number;
  };
  /** Preliminary score before jury evaluation */
  prelimScore: number;
  /** Rank within the matrix */
  rank: number;
  /** Whether this cell passed percentile gating */
  passedGating: boolean;
  /** Funnel stage */
  stage: 'awareness' | 'consideration' | 'conversion';
}

/** Configuration for matrix building */
export interface MatrixBuilderConfig {
  /** Percentile threshold for gating (0-1, e.g., 0.4 = top 40%) */
  percentileGate: number;
  /** Weight for theme lift potential */
  themeLiftWeight: number;
  /** Weight for angle novelty */
  angleNoveltyWeight: number;
  /** Weight for format trust */
  formatTrustWeight: number;
  /** Weight for persona relevance */
  personaRelevanceWeight: number;
}

const DEFAULT_CONFIG: MatrixBuilderConfig = {
  percentileGate: 0.4,
  themeLiftWeight: 0.25,
  angleNoveltyWeight: 0.25,
  formatTrustWeight: 0.25,
  personaRelevanceWeight: 0.25,
};

/**
 * Generates a unique ID for a cell
 */
function generateCellId(): string {
  return `cell_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Calculates persona relevance to an angle
 */
function calculatePersonaRelevance(
  persona: PersonaConfig,
  angle: Angle
): number {
  // Check if persona is in target list
  if (angle.targetPersonaIds.includes(persona.id)) {
    return 1.0;
  }

  // Check NCCS alignment with tone
  const toneNCCSAffinity: Record<string, string[]> = {
    premium: ['A1', 'A2'],
    aspirational: ['A1', 'A2', 'A3', 'B1'],
    value_focused: ['B1', 'B2', 'C1', 'C2'],
    empathetic: ['B2', 'C1', 'C2', 'D', 'E1', 'E2'],
    family_oriented: ['B1', 'B2', 'E1', 'E2'],
    youth_centric: ['A2', 'A3', 'B1'],
    humorous: ['A3', 'B1', 'B2', 'C1'],
    educational: ['A1', 'A2', 'A3', 'B1'],
    urgent: ['C1', 'C2', 'D'],
    nostalgic: ['B1', 'B2', 'E1', 'E2'],
    rebellious: ['A3', 'B1', 'C1'],
  };

  const affinityClasses = toneNCCSAffinity[angle.tone] ?? [];
  const nccs = persona.personaJson.nccs;

  if (affinityClasses.includes(nccs)) {
    return 0.8;
  }

  // Check psychographic alignment
  const personaPainPoints = persona.personaJson.psychographics.painPoints;
  const angleEvidence = angle.languageExamples.join(' ').toLowerCase();

  let matchCount = 0;
  for (const painPoint of personaPainPoints) {
    if (angleEvidence.includes(painPoint.toLowerCase().slice(0, 10))) {
      matchCount++;
    }
  }

  const psychoMatch = Math.min(matchCount / 3, 1) * 0.3;

  return Math.max(0.3, psychoMatch + 0.3);
}

/**
 * Determines funnel stage based on angle tone and format
 */
function determineFunnelStage(
  tone: string,
  format: AdFormat
): 'awareness' | 'consideration' | 'conversion' {
  // Awareness-focused combinations
  if (
    ['aspirational', 'humorous', 'nostalgic', 'rebellious', 'youth_centric'].includes(tone) &&
    ['short_video_15s', 'meme_format', 'influencer_collab'].includes(format)
  ) {
    return 'awareness';
  }

  // Conversion-focused combinations
  if (
    ['urgent', 'value_focused'].includes(tone) &&
    ['static_single', 'carousel'].includes(format)
  ) {
    return 'conversion';
  }

  // Default to consideration
  return 'consideration';
}

/**
 * Calculates preliminary score for a cell
 */
function calculatePrelimScore(
  themeLift: number,
  angleNovelty: number,
  formatTrust: number,
  formatFatigue: number,
  personaRelevance: number,
  config: MatrixBuilderConfig
): number {
  // Format score combines trust and inverse fatigue
  const formatScore = formatTrust * 0.6 + (1 - formatFatigue) * 0.4;

  const weightedScore =
    themeLift * config.themeLiftWeight +
    angleNovelty * config.angleNoveltyWeight +
    formatScore * config.formatTrustWeight +
    personaRelevance * config.personaRelevanceWeight;

  // Normalize to 0-100
  return Math.round(weightedScore * 100);
}

/**
 * Strategy Matrix Builder
 *
 * Combines T×A×F×P into a ranked, percentile-gated matrix.
 *
 * @example
 * ```ts
 * const builder = new StrategyMatrixBuilder();
 * const cells = builder.build(session, themes, angles, formats, personas);
 *
 * // Get top performers that passed gating
 * const topCells = cells.filter(c => c.passedGating && c.rank <= 10);
 * ```
 */
export class StrategyMatrixBuilder {
  private config: MatrixBuilderConfig;

  /**
   * Creates a new StrategyMatrixBuilder instance
   *
   * @param config - Configuration options
   */
  constructor(config: Partial<MatrixBuilderConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Builds the TAFP strategy matrix
   *
   * @param session - Strategy session
   * @param themes - Extracted themes
   * @param angles - Generated angles
   * @param formats - Format recommendations
   * @param personas - Target personas
   * @returns Array of TAFP cells, ranked and gated
   */
  build(
    session: StrategySession,
    themes: Theme[],
    angles: Angle[],
    formats: FormatRecommendation[],
    personas: PersonaConfig[]
  ): TAFPCell[] {
    const cells: TAFPCell[] = [];

    // Create angle-to-theme map
    const angleThemeMap = new Map<string, Theme>();
    for (const angle of angles) {
      const theme = themes.find((t) => t.id === angle.themeId);
      if (theme) {
        angleThemeMap.set(angle.id, theme);
      }
    }

    // Create angle-to-formats map
    const angleFormatsMap = new Map<string, FormatRecommendation[]>();
    for (const format of formats) {
      const existing = angleFormatsMap.get(format.angleId) ?? [];
      existing.push(format);
      angleFormatsMap.set(format.angleId, existing);
    }

    // Generate all combinations
    for (const angle of angles) {
      const theme = angleThemeMap.get(angle.id);
      if (!theme) continue;

      const angleFormats = angleFormatsMap.get(angle.id) ?? [];
      if (angleFormats.length === 0) continue;

      for (const format of angleFormats) {
        for (const persona of personas) {
          const relevanceScore = calculatePersonaRelevance(persona, angle);

          const prelimScore = calculatePrelimScore(
            theme.liftPotential,
            angle.noveltyScore,
            format.trustScore,
            format.fatigueRisk,
            relevanceScore,
            this.config
          );

          const stage = determineFunnelStage(angle.tone, format.format);

          cells.push({
            id: generateCellId(),
            sessionId: session.id,
            theme: {
              id: theme.id,
              name: theme.name,
              liftPotential: theme.liftPotential,
            },
            angle: {
              id: angle.id,
              name: angle.name,
              hook: angle.hook,
              tone: angle.tone,
              noveltyScore: angle.noveltyScore,
            },
            format: {
              type: format.format,
              trustScore: format.trustScore,
              fatigueRisk: format.fatigueRisk,
              estimatedCPM: format.estimatedCPM,
            },
            persona: {
              id: persona.id,
              name: persona.personaJson.name,
              nccs: persona.personaJson.nccs,
              relevanceScore,
            },
            prelimScore,
            rank: 0, // Will be set after sorting
            passedGating: false, // Will be set after percentile calculation
            stage,
          });
        }
      }
    }

    // Sort by preliminary score (descending)
    cells.sort((a, b) => b.prelimScore - a.prelimScore);

    // Assign ranks and apply percentile gating
    const gateIndex = Math.ceil(cells.length * this.config.percentileGate);

    for (let i = 0; i < cells.length; i++) {
      cells[i]!.rank = i + 1;
      cells[i]!.passedGating = i < gateIndex;
    }

    return cells;
  }

  /**
   * Gets cells that passed gating
   *
   * @param cells - All cells
   * @returns Cells that passed percentile gating
   */
  getGatedCells(cells: TAFPCell[]): TAFPCell[] {
    return cells.filter((c) => c.passedGating);
  }

  /**
   * Groups cells by theme
   *
   * @param cells - Cells to group
   * @returns Map of theme ID to cells
   */
  groupByTheme(cells: TAFPCell[]): Map<string, TAFPCell[]> {
    const groups = new Map<string, TAFPCell[]>();

    for (const cell of cells) {
      const existing = groups.get(cell.theme.id) ?? [];
      existing.push(cell);
      groups.set(cell.theme.id, existing);
    }

    return groups;
  }

  /**
   * Groups cells by persona
   *
   * @param cells - Cells to group
   * @returns Map of persona ID to cells
   */
  groupByPersona(cells: TAFPCell[]): Map<string, TAFPCell[]> {
    const groups = new Map<string, TAFPCell[]>();

    for (const cell of cells) {
      const existing = groups.get(cell.persona.id) ?? [];
      existing.push(cell);
      groups.set(cell.persona.id, existing);
    }

    return groups;
  }

  /**
   * Groups cells by funnel stage
   *
   * @param cells - Cells to group
   * @returns Map of stage to cells
   */
  groupByStage(cells: TAFPCell[]): Map<string, TAFPCell[]> {
    const groups = new Map<string, TAFPCell[]>();

    for (const cell of cells) {
      const existing = groups.get(cell.stage) ?? [];
      existing.push(cell);
      groups.set(cell.stage, existing);
    }

    return groups;
  }

  /**
   * Updates configuration
   *
   * @param config - Partial configuration to merge
   * @returns this for chaining
   */
  configure(config: Partial<MatrixBuilderConfig>): this {
    this.config = { ...this.config, ...config };
    return this;
  }
}

/**
 * Convenience function to build strategy matrix
 *
 * @param session - Strategy session
 * @param themes - Extracted themes
 * @param angles - Generated angles
 * @param formats - Format recommendations
 * @param personas - Target personas
 * @returns Array of TAFP cells
 *
 * @example
 * ```ts
 * const cells = buildStrategyMatrix(
 *   session, themes, angles, formats, personas
 * );
 * const topCells = cells.filter(c => c.passedGating).slice(0, 20);
 * ```
 */
export function buildStrategyMatrix(
  session: StrategySession,
  themes: Theme[],
  angles: Angle[],
  formats: FormatRecommendation[],
  personas: PersonaConfig[]
): TAFPCell[] {
  const builder = new StrategyMatrixBuilder();
  return builder.build(session, themes, angles, formats, personas);
}
