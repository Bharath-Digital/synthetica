/**
 * Brief Card Generator
 *
 * Generates actionable creative briefs from TAFP cells,
 * predictions, and CISE pack data.
 */

import type { CISEPackData, LanguagePattern } from '@synthetica/shared';
import type { TAFPCell } from '../strategy/matrix-builder.js';
import type { ConceptPrediction } from './concept-predictor.js';

/** Creative brief card output */
export interface BriefCard {
  /** Brief title */
  title: string;
  /** Theme from TAFP cell */
  theme: string;
  /** Angle from TAFP cell */
  angle: string;
  /** Recommended format */
  format: string;
  /** Target persona name */
  targetPersona: string;
  /** Opening hook */
  hook: string;
  /** Key messages to convey */
  keyMessages: string[];
  /** Tone guidance */
  toneGuidance: string;
  /** Visual direction */
  visualDirection: string;
  /** Things to do */
  doList: string[];
  /** Things to avoid */
  dontList: string[];
  /** Language tips from CISE data */
  languageTips: string[];
  /** Estimated CPM in INR */
  estimatedCPM: number;
  /** Composite score from prediction */
  compositeScore: number;
  /** Confidence in the prediction */
  confidence: number;
  /** Recommendation */
  recommendation: 'produce' | 'revise' | 'kill';
}

/** Configuration for brief generation */
export interface BriefGeneratorConfig {
  /** Maximum key messages */
  maxKeyMessages: number;
  /** Maximum do/don't items */
  maxDoItems: number;
  /** Maximum language tips */
  maxLanguageTips: number;
  /** LLM provider for generation */
  llmProvider?: 'openai' | 'anthropic' | 'google';
  /** API key for LLM provider */
  apiKey?: string;
}

const DEFAULT_CONFIG: BriefGeneratorConfig = {
  maxKeyMessages: 3,
  maxDoItems: 5,
  maxLanguageTips: 4,
  llmProvider: 'anthropic',
};

/** Tone guidance by angle tone */
const TONE_GUIDANCE: Record<string, string> = {
  aspirational:
    'Use uplifting, forward-looking language. Focus on possibilities and dreams. Avoid being preachy or condescending.',
  empathetic:
    'Show understanding of pain points. Use "we understand" language. Be genuine, not performative.',
  humorous:
    'Use relatable humor, not slapstick. Cultural references should be current and appropriate. Avoid punching down.',
  educational:
    'Lead with value, not product. Use simple language. Break complex ideas into digestible chunks.',
  urgent:
    'Create FOMO without being manipulative. Use time-bound language. Clear call-to-action is essential.',
  nostalgic:
    'Reference shared cultural memories. Evoke emotions without being maudlin. Connect past to present.',
  rebellious:
    'Challenge status quo. Bold, confident language. Avoid being offensive or alienating.',
  premium:
    'Understated elegance. Quality over quantity. Let product speak through subtle cues.',
  value_focused:
    'Lead with savings/value. Compare without disparaging. Make the deal clear and simple.',
  family_oriented:
    'Warm, inclusive imagery. Multi-generational appeal. Safety and togetherness themes.',
  youth_centric:
    'Contemporary slang (but not forced). Fast-paced energy. Platform-native aesthetics.',
};

/** Visual direction by format */
const FORMAT_VISUAL_DIRECTION: Record<string, string> = {
  short_video_15s:
    'Hook in first 2 seconds. Fast cuts. Text overlay for sound-off viewing. Vertical format preferred.',
  short_video_30s:
    'Clear 3-act structure. Build to payoff. Sound design matters. Consider sound-off variant.',
  long_video_60s:
    'Emotional storytelling. Character development. Cinematic quality. Clear brand moment.',
  static_single:
    'Single focal point. Bold typography. Minimal text. High contrast for feed scroll.',
  carousel:
    'Story progression across cards. First card must hook. Last card has CTA. Consistent visual thread.',
  ugc_style:
    'Raw, authentic aesthetics. Imperfect is okay. Real people, real settings. Minimal post-production.',
  influencer_collab:
    'Creator-native content. Their voice, your message. Product integration not placement.',
  meme_format:
    'Current template only. Text-driven humor. Brand subtle. Shareable is priority.',
};

/** Do/Don't templates by tone */
const DOS_BY_TONE: Record<string, string[]> = {
  aspirational: [
    'Show transformation journeys',
    'Use real success stories',
    'Connect product to larger goals',
    'Use future-tense language',
    'Include diverse aspirations',
  ],
  empathetic: [
    'Acknowledge specific pain points',
    'Show you understand the struggle',
    'Offer solution, not lecture',
    'Use inclusive language',
    'Be specific about how you help',
  ],
  humorous: [
    'Test humor with target audience',
    'Use self-deprecating brand humor',
    'Keep jokes culturally relevant',
    'Ensure product message survives the joke',
    'Consider regional humor differences',
  ],
  value_focused: [
    'Lead with the deal/savings',
    'Use specific numbers',
    'Show value comparison',
    'Include urgency elements',
    'Make redemption easy',
  ],
  premium: [
    'Focus on craftsmanship details',
    'Use negative space',
    'Subtle brand presence',
    'Quality in every production element',
    'Exclusive tone, not arrogant',
  ],
};

const DONTS_BY_TONE: Record<string, string[]> = {
  aspirational: [
    'Avoid unrealistic promises',
    'Don\'t use guilt or shame',
    'Skip clichéd "dream big" messaging',
    'Avoid showing failure negatively',
    'Don\'t make it about status symbols',
  ],
  empathetic: [
    'Don\'t be condescending',
    'Avoid toxic positivity',
    'Skip "easy fix" messaging',
    'Don\'t dramatize pain points',
    'Avoid performative care',
  ],
  humorous: [
    'Avoid offensive stereotypes',
    'Don\'t punch down',
    'Skip outdated meme formats',
    'Avoid inside jokes',
    'Don\'t force viral moments',
  ],
  value_focused: [
    'Avoid "cheap" associations',
    'Don\'t disparage competitors directly',
    'Skip complicated math',
    'Avoid hidden conditions',
    'Don\'t overpromise savings',
  ],
  premium: [
    'Avoid hard selling',
    'Don\'t use discount language',
    'Skip cluttered visuals',
    'Avoid mass-market cues',
    'Don\'t over-explain',
  ],
};

/**
 * Extracts language tips from CISE pack
 */
function extractLanguageTips(
  packData: CISEPackData,
  tone: string,
  maxTips: number
): string[] {
  const tips: string[] = [];
  const patterns = packData.languagePatterns;

  // Add relevant patterns as tips
  for (const pattern of patterns.slice(0, Math.ceil(maxTips / 2))) {
    tips.push(`Use phrases like: "${pattern.pattern}"`);
  }

  // Add tone-specific tips
  if (tone === 'value_focused') {
    tips.push('Emphasize savings in rupees, not percentages');
  } else if (tone === 'premium') {
    tips.push('Avoid discounting language entirely');
  } else if (tone === 'empathetic') {
    tips.push('Mirror the language of pain points from research');
  }

  // Add regional context if available
  if (packData.painPoints.some((p) => p.text.toLowerCase().includes('hindi'))) {
    tips.push('Consider Hindi-English code-mixing for relatability');
  }

  return tips.slice(0, maxTips);
}

/**
 * Generates key messages from cell and pack data
 */
function generateKeyMessages(
  cell: TAFPCell,
  packData: CISEPackData,
  maxMessages: number
): string[] {
  const messages: string[] = [];

  // Message from theme
  messages.push(`Address: ${cell.theme.name}`);

  // Messages from top desires
  const topDesires = packData.desires.slice(0, 2);
  for (const desire of topDesires) {
    messages.push(`Fulfill: ${desire.text.slice(0, 80)}`);
  }

  // Message from angle
  if (cell.angle.hook) {
    messages.push(`Hook: ${cell.angle.hook.slice(0, 80)}`);
  }

  return messages.slice(0, maxMessages);
}

/**
 * Generates brief title
 */
function generateTitle(cell: TAFPCell): string {
  const themeWord = cell.theme.name.split(' ')[0] ?? 'Theme';
  const toneWord = cell.angle.tone.replace('_', ' ');
  return `${themeWord} × ${toneWord} Brief`;
}

/**
 * Brief Card Generator
 *
 * Generates actionable creative briefs from strategy matrix cells.
 *
 * @example
 * ```ts
 * const generator = new BriefCardGenerator();
 * const brief = await generator.generate(cell, prediction, packData);
 *
 * console.log(brief.title);
 * console.log(brief.keyMessages);
 * console.log(brief.doList);
 * ```
 */
export class BriefCardGenerator {
  private config: BriefGeneratorConfig;

  constructor(config: Partial<BriefGeneratorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Generates a creative brief from a TAFP cell and prediction
   *
   * @param cell - TAFP cell to generate brief for
   * @param prediction - Concept prediction with scores
   * @param packData - CISE pack data for language patterns
   * @returns Generated brief card
   */
  async generate(
    cell: TAFPCell,
    prediction: ConceptPrediction,
    packData: CISEPackData
  ): Promise<BriefCard> {
    const tone = cell.angle.tone;

    // Generate core brief elements
    const title = generateTitle(cell);
    const keyMessages = generateKeyMessages(cell, packData, this.config.maxKeyMessages);
    const languageTips = extractLanguageTips(packData, tone, this.config.maxLanguageTips);

    // Get tone guidance
    const toneGuidance = TONE_GUIDANCE[tone] ?? TONE_GUIDANCE['empathetic']!;

    // Get visual direction
    const visualDirection =
      FORMAT_VISUAL_DIRECTION[cell.format.type] ?? FORMAT_VISUAL_DIRECTION['short_video_15s']!;

    // Get do/don't lists
    const doList = (DOS_BY_TONE[tone] ?? DOS_BY_TONE['empathetic']!).slice(
      0,
      this.config.maxDoItems
    );
    const dontList = (DONTS_BY_TONE[tone] ?? DONTS_BY_TONE['empathetic']!).slice(
      0,
      this.config.maxDoItems
    );

    // Determine recommendation
    let recommendation: 'produce' | 'revise' | 'kill';
    if (prediction.compositeScore >= 70) {
      recommendation = 'produce';
    } else if (prediction.compositeScore >= 50) {
      recommendation = 'revise';
    } else {
      recommendation = 'kill';
    }

    return {
      title,
      theme: cell.theme.name,
      angle: cell.angle.name,
      format: cell.format.type,
      targetPersona: cell.persona.name,
      hook: cell.angle.hook,
      keyMessages,
      toneGuidance,
      visualDirection,
      doList,
      dontList,
      languageTips,
      estimatedCPM: cell.format.estimatedCPM,
      compositeScore: prediction.compositeScore,
      confidence: prediction.confidence,
      recommendation,
    };
  }

  /**
   * Generates briefs for multiple cells
   *
   * @param cells - Array of TAFP cells
   * @param predictions - Map of cell ID to prediction
   * @param packData - CISE pack data
   * @returns Array of generated brief cards
   */
  async generateBatch(
    cells: TAFPCell[],
    predictions: Map<string, ConceptPrediction>,
    packData: CISEPackData
  ): Promise<BriefCard[]> {
    const briefs: BriefCard[] = [];

    for (const cell of cells) {
      const prediction = predictions.get(cell.id);
      if (!prediction) continue;

      const brief = await this.generate(cell, prediction, packData);
      briefs.push(brief);
    }

    // Sort by composite score descending
    briefs.sort((a, b) => b.compositeScore - a.compositeScore);

    return briefs;
  }

  /**
   * Updates configuration
   */
  configure(config: Partial<BriefGeneratorConfig>): this {
    this.config = { ...this.config, ...config };
    return this;
  }
}

/**
 * Convenience function to generate a brief card
 */
export async function generateBriefCard(
  cell: TAFPCell,
  prediction: ConceptPrediction,
  packData: CISEPackData,
  config?: Partial<BriefGeneratorConfig>
): Promise<BriefCard> {
  const generator = new BriefCardGenerator(config);
  return generator.generate(cell, prediction, packData);
}
