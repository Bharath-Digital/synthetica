/**
 * Ad Reception Analyzer
 *
 * Aggregates ad reception data from YouTube and Reddit scrapers
 * to produce comprehensive AdReceptionProfile with format preferences,
 * trust hierarchy, fatigue signals, and cultural notes.
 */

import type { AdReceptionSignal as YouTubeSignal } from './youtube-ads.js';
import type { RedditAdSignal } from './reddit-ads.js';

/** Combined signal from any source */
export type AdSignal = YouTubeSignal | RedditAdSignal;

/** Source data for analysis */
export interface AdReceptionSource {
  /** Platform identifier */
  platform: 'youtube' | 'reddit';
  /** Array of signals from this source */
  signals: AdSignal[];
  /** When the data was scraped */
  scrapedAt: string;
}

/** Format preference with trust and fatigue scores */
export interface FormatPreference {
  /** Ad format type */
  format: string;
  /** Trust score: 0-1 */
  trustScore: number;
  /** Fatigue score: 0-1 (higher = more fatigue) */
  fatigueScore: number;
  /** Number of data points */
  sampleSize: number;
  /** Average sentiment */
  avgSentiment: number;
}

/** Trust hierarchy entry */
export interface TrustSource {
  /** Source type (e.g., 'influencer', 'brand', 'celebrity', 'UGC') */
  source: string;
  /** Trust level: 0-1 */
  trustLevel: number;
  /** Number of data points */
  sampleSize: number;
}

/** Fatigue signal entry */
export interface FatigueSignal {
  /** Pattern description */
  pattern: string;
  /** Frequency of occurrence */
  frequency: number;
  /** Recency indicator */
  recency: 'recent' | 'moderate' | 'old';
  /** Average sentiment (usually negative) */
  avgSentiment: number;
}

/** Cultural note entry */
export interface CulturalNote {
  /** Insight description */
  insight: string;
  /** Sentiment associated with this insight */
  sentiment: 'positive' | 'negative' | 'neutral';
  /** Importance level */
  importance: 'high' | 'medium' | 'low';
  /** Number of supporting data points */
  sampleSize: number;
}

/** Complete ad reception profile */
export interface AdReceptionProfile {
  /** Brand name (if analyzed for specific brand) */
  brand: string | null;
  /** Format preferences analysis */
  formatPreferences: FormatPreference[];
  /** Trust hierarchy from most to least trusted */
  trustHierarchy: TrustSource[];
  /** Identified fatigue signals */
  fatigueSignals: FatigueSignal[];
  /** Cultural notes and insights */
  culturalNotes: CulturalNote[];
  /** Overall sentiment score: -1 to 1 */
  overallSentiment: number;
  /** Total signals analyzed */
  totalSignals: number;
  /** Analysis timestamp */
  analyzedAt: string;
  /** Source platforms included */
  platforms: string[];
}

/** Ad format categories for classification */
const FORMAT_CATEGORIES: Record<string, string[]> = {
  'video_short': ['reel', 'short', 'tiktok', 'story', '15s', 'seconds'],
  'video_long': ['youtube', 'video', 'tvc', 'commercial', 'film', '30s', '60s'],
  'influencer': ['influencer', 'creator', 'collab', 'sponsored', 'partnership'],
  'celebrity': ['celebrity', 'celeb', 'brand ambassador', 'endorsement', 'star'],
  'ugc': ['ugc', 'user generated', 'real people', 'testimonial', 'review'],
  'static': ['static', 'image', 'banner', 'display', 'poster'],
  'carousel': ['carousel', 'swipe', 'multiple images'],
  'interactive': ['interactive', 'gamified', 'quiz', 'poll', 'ar', 'filter'],
};

/** Trust source categories */
const TRUST_CATEGORIES: Record<string, string[]> = {
  'family': ['family', 'parent', 'mother', 'father', 'relative'],
  'friends': ['friend', 'peer', 'colleague', 'buddy'],
  'micro_influencer': ['micro', 'small creator', 'nano', 'authentic creator'],
  'influencer': ['influencer', 'creator', 'youtuber', 'blogger'],
  'expert': ['expert', 'doctor', 'professional', 'specialist'],
  'celebrity': ['celebrity', 'actor', 'actress', 'cricketer', 'star'],
  'brand': ['brand', 'company', 'official', 'corporate'],
};

/** Fatigue pattern categories */
const FATIGUE_PATTERNS: Record<string, string[]> = {
  'repetition': ['same', 'again', 'repetitive', 'over and over', 'everywhere'],
  'frequency': ['too many', 'too often', 'constant', 'non-stop', 'bombarded'],
  'duration': ['too long', 'unskippable', 'forced', 'cant skip'],
  'relevance': ['irrelevant', 'not for me', 'wrong audience', 'dont care'],
  'authenticity': ['fake', 'paid', 'scripted', 'not genuine', 'forced'],
  'celebrity_overuse': ['same celebrity', 'every brand', 'selling out'],
};

/** Cultural insight patterns for Indian market */
const CULTURAL_PATTERNS: Record<string, { keywords: string[]; importance: CulturalNote['importance'] }> = {
  'family_values': { keywords: ['family', 'parents', 'joint family', 'values', 'tradition'], importance: 'high' },
  'festival_relevance': { keywords: ['diwali', 'holi', 'eid', 'pongal', 'onam', 'festival'], importance: 'high' },
  'regional_identity': { keywords: ['south indian', 'north indian', 'marathi', 'tamil', 'bengali', 'gujarati'], importance: 'medium' },
  'price_sensitivity': { keywords: ['value', 'affordable', 'expensive', 'worth', 'price'], importance: 'high' },
  'aspiration': { keywords: ['aspire', 'dream', 'success', 'achieve', 'goal'], importance: 'medium' },
  'humor_style': { keywords: ['funny', 'humor', 'joke', 'comedy', 'relatable'], importance: 'medium' },
  'gender_portrayal': { keywords: ['women', 'men', 'gender', 'stereotype', 'progressive'], importance: 'high' },
  'youth_appeal': { keywords: ['youth', 'young', 'gen z', 'millennial', 'cool'], importance: 'medium' },
};

/**
 * Classifies a signal into a format category
 */
function classifyFormat(text: string): string | null {
  const lowerText = text.toLowerCase();

  for (const [category, keywords] of Object.entries(FORMAT_CATEGORIES)) {
    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        return category;
      }
    }
  }

  return null;
}

/**
 * Classifies a signal into a trust source category
 */
function classifyTrustSource(text: string): string | null {
  const lowerText = text.toLowerCase();

  for (const [category, keywords] of Object.entries(TRUST_CATEGORIES)) {
    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        return category;
      }
    }
  }

  return null;
}

/**
 * Classifies a signal into a fatigue pattern
 */
function classifyFatiguePattern(text: string): string | null {
  const lowerText = text.toLowerCase();

  for (const [category, keywords] of Object.entries(FATIGUE_PATTERNS)) {
    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        return category;
      }
    }
  }

  return null;
}

/**
 * Extracts cultural insights from a signal
 */
function extractCulturalInsights(
  text: string,
  sentiment: number
): Array<{ pattern: string; importance: CulturalNote['importance'] }> {
  const lowerText = text.toLowerCase();
  const insights: Array<{ pattern: string; importance: CulturalNote['importance'] }> = [];

  for (const [pattern, config] of Object.entries(CULTURAL_PATTERNS)) {
    for (const keyword of config.keywords) {
      if (lowerText.includes(keyword)) {
        insights.push({ pattern, importance: config.importance });
        break;
      }
    }
  }

  return insights;
}

/**
 * Determines recency category from timestamp
 */
function getRecency(scrapedAt: string): FatigueSignal['recency'] {
  const scraped = new Date(scrapedAt);
  const now = new Date();
  const daysDiff = (now.getTime() - scraped.getTime()) / (1000 * 60 * 60 * 24);

  if (daysDiff < 7) return 'recent';
  if (daysDiff < 30) return 'moderate';
  return 'old';
}

/**
 * Ad Reception Analyzer
 *
 * Aggregates and analyzes ad reception signals from multiple sources
 * to produce actionable insights for advertising strategy.
 */
export class AdReceptionAnalyzer {
  private sources: AdReceptionSource[] = [];
  private brand: string | null = null;

  /**
   * Creates a new analyzer instance
   *
   * @param brand - Optional brand name for brand-specific analysis
   */
  constructor(brand?: string) {
    this.brand = brand ?? null;
  }

  /**
   * Adds a source to the analysis
   *
   * @param source - Source data to add
   * @returns this for chaining
   */
  addSource(source: AdReceptionSource): this {
    this.sources.push(source);
    return this;
  }

  /**
   * Adds multiple sources to the analysis
   *
   * @param sources - Array of sources to add
   * @returns this for chaining
   */
  addSources(sources: AdReceptionSource[]): this {
    this.sources.push(...sources);
    return this;
  }

  /**
   * Clears all sources
   *
   * @returns this for chaining
   */
  clear(): this {
    this.sources = [];
    return this;
  }

  /**
   * Performs analysis and produces AdReceptionProfile
   *
   * @returns Complete ad reception profile
   */
  analyze(): AdReceptionProfile {
    const allSignals: Array<AdSignal & { scrapedAt: string; platform: string }> = [];

    // Flatten all signals with metadata
    for (const source of this.sources) {
      for (const signal of source.signals) {
        allSignals.push({
          ...signal,
          scrapedAt: source.scrapedAt,
          platform: source.platform,
        });
      }
    }

    // Analyze format preferences
    const formatPreferences = this.analyzeFormatPreferences(allSignals);

    // Analyze trust hierarchy
    const trustHierarchy = this.analyzeTrustHierarchy(allSignals);

    // Analyze fatigue signals
    const fatigueSignals = this.analyzeFatigueSignals(allSignals);

    // Extract cultural notes
    const culturalNotes = this.analyzeCulturalNotes(allSignals);

    // Calculate overall sentiment
    const overallSentiment = this.calculateOverallSentiment(allSignals);

    // Get unique platforms
    const platforms = [...new Set(this.sources.map((s) => s.platform))];

    return {
      brand: this.brand,
      formatPreferences,
      trustHierarchy,
      fatigueSignals,
      culturalNotes,
      overallSentiment,
      totalSignals: allSignals.length,
      analyzedAt: new Date().toISOString(),
      platforms,
    };
  }

  /**
   * Analyzes format preferences from signals
   */
  private analyzeFormatPreferences(
    signals: Array<AdSignal & { scrapedAt: string }>
  ): FormatPreference[] {
    const formatData: Record<
      string,
      { sentiments: number[]; trustSignals: number[]; fatigueSignals: number[] }
    > = {};

    for (const signal of signals) {
      const format = classifyFormat(signal.text);
      if (!format) continue;

      if (!formatData[format]) {
        formatData[format] = { sentiments: [], trustSignals: [], fatigueSignals: [] };
      }

      formatData[format].sentiments.push(signal.sentiment);

      // Classify as trust or fatigue signal
      if (signal.sentiment > 0.3) {
        formatData[format].trustSignals.push(signal.sentiment);
      } else if (signal.sentiment < -0.3) {
        formatData[format].fatigueSignals.push(Math.abs(signal.sentiment));
      }
    }

    const preferences: FormatPreference[] = [];

    for (const [format, data] of Object.entries(formatData)) {
      const sampleSize = data.sentiments.length;
      if (sampleSize === 0) continue;

      const avgSentiment = data.sentiments.reduce((a, b) => a + b, 0) / sampleSize;

      // Calculate trust score (0-1)
      const trustScore =
        data.trustSignals.length > 0
          ? data.trustSignals.reduce((a, b) => a + b, 0) / data.trustSignals.length
          : 0.5;

      // Calculate fatigue score (0-1)
      const fatigueScore =
        data.fatigueSignals.length > 0
          ? data.fatigueSignals.reduce((a, b) => a + b, 0) / data.fatigueSignals.length
          : 0;

      preferences.push({
        format,
        trustScore: Math.round(trustScore * 100) / 100,
        fatigueScore: Math.round(fatigueScore * 100) / 100,
        sampleSize,
        avgSentiment: Math.round(avgSentiment * 100) / 100,
      });
    }

    // Sort by trust score descending
    return preferences.sort((a, b) => b.trustScore - a.trustScore);
  }

  /**
   * Analyzes trust hierarchy from signals
   */
  private analyzeTrustHierarchy(signals: AdSignal[]): TrustSource[] {
    const trustData: Record<string, { scores: number[] }> = {};

    for (const signal of signals) {
      const source = classifyTrustSource(signal.text);
      if (!source) continue;

      if (!trustData[source]) {
        trustData[source] = { scores: [] };
      }

      // Convert sentiment to trust score
      // Positive sentiment about a source = higher trust
      const trustScore = (signal.sentiment + 1) / 2; // Normalize -1,1 to 0,1
      trustData[source].scores.push(trustScore);
    }

    const hierarchy: TrustSource[] = [];

    for (const [source, data] of Object.entries(trustData)) {
      const sampleSize = data.scores.length;
      if (sampleSize === 0) continue;

      const avgTrust = data.scores.reduce((a, b) => a + b, 0) / sampleSize;

      hierarchy.push({
        source,
        trustLevel: Math.round(avgTrust * 100) / 100,
        sampleSize,
      });
    }

    // Sort by trust level descending
    return hierarchy.sort((a, b) => b.trustLevel - a.trustLevel);
  }

  /**
   * Analyzes fatigue signals
   */
  private analyzeFatigueSignals(
    signals: Array<AdSignal & { scrapedAt: string }>
  ): FatigueSignal[] {
    const fatigueData: Record<
      string,
      { count: number; sentiments: number[]; recencies: FatigueSignal['recency'][] }
    > = {};

    for (const signal of signals) {
      // Only consider negative signals
      if (signal.sentiment > -0.2) continue;

      const pattern = classifyFatiguePattern(signal.text);
      if (!pattern) continue;

      if (!fatigueData[pattern]) {
        fatigueData[pattern] = { count: 0, sentiments: [], recencies: [] };
      }

      fatigueData[pattern].count++;
      fatigueData[pattern].sentiments.push(signal.sentiment);
      fatigueData[pattern].recencies.push(getRecency(signal.scrapedAt));
    }

    const fatigueSignals: FatigueSignal[] = [];

    for (const [pattern, data] of Object.entries(fatigueData)) {
      if (data.count === 0) continue;

      const avgSentiment = data.sentiments.reduce((a, b) => a + b, 0) / data.sentiments.length;

      // Determine dominant recency
      const recencyCounts = { recent: 0, moderate: 0, old: 0 };
      for (const r of data.recencies) {
        recencyCounts[r]++;
      }
      const recency =
        recencyCounts.recent >= recencyCounts.moderate && recencyCounts.recent >= recencyCounts.old
          ? 'recent'
          : recencyCounts.moderate >= recencyCounts.old
            ? 'moderate'
            : 'old';

      fatigueSignals.push({
        pattern,
        frequency: data.count,
        recency,
        avgSentiment: Math.round(avgSentiment * 100) / 100,
      });
    }

    // Sort by frequency descending
    return fatigueSignals.sort((a, b) => b.frequency - a.frequency);
  }

  /**
   * Analyzes cultural notes from signals
   */
  private analyzeCulturalNotes(signals: AdSignal[]): CulturalNote[] {
    const culturalData: Record<
      string,
      { sentiments: number[]; importance: CulturalNote['importance'] }
    > = {};

    for (const signal of signals) {
      const insights = extractCulturalInsights(signal.text, signal.sentiment);

      for (const insight of insights) {
        if (!culturalData[insight.pattern]) {
          culturalData[insight.pattern] = { sentiments: [], importance: insight.importance };
        }

        culturalData[insight.pattern]!.sentiments.push(signal.sentiment);
      }
    }

    const notes: CulturalNote[] = [];

    for (const [pattern, data] of Object.entries(culturalData)) {
      const sampleSize = data.sentiments.length;
      if (sampleSize === 0) continue;

      const avgSentiment = data.sentiments.reduce((a, b) => a + b, 0) / sampleSize;

      // Classify sentiment
      let sentiment: CulturalNote['sentiment'];
      if (avgSentiment > 0.2) {
        sentiment = 'positive';
      } else if (avgSentiment < -0.2) {
        sentiment = 'negative';
      } else {
        sentiment = 'neutral';
      }

      // Format pattern name for display
      const insight = pattern.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

      notes.push({
        insight,
        sentiment,
        importance: data.importance,
        sampleSize,
      });
    }

    // Sort by importance (high > medium > low) then by sample size
    const importanceOrder: Record<CulturalNote['importance'], number> = {
      high: 3,
      medium: 2,
      low: 1,
    };

    return notes.sort((a, b) => {
      const importanceDiff = importanceOrder[b.importance] - importanceOrder[a.importance];
      if (importanceDiff !== 0) return importanceDiff;
      return b.sampleSize - a.sampleSize;
    });
  }

  /**
   * Calculates overall sentiment from all signals
   */
  private calculateOverallSentiment(signals: AdSignal[]): number {
    if (signals.length === 0) return 0;

    const total = signals.reduce((sum, s) => sum + s.sentiment, 0);
    return Math.round((total / signals.length) * 100) / 100;
  }
}

/**
 * Creates and runs an ad reception analysis
 *
 * @param sources - Array of ad reception sources
 * @param brand - Optional brand name
 * @returns AdReceptionProfile
 *
 * @example
 * ```ts
 * const profile = analyzeAdReception([
 *   { platform: 'youtube', signals: youtubeSignals, scrapedAt: '2024-01-15' },
 *   { platform: 'reddit', signals: redditSignals, scrapedAt: '2024-01-15' },
 * ], 'Tata Motors');
 *
 * console.log(profile.formatPreferences);
 * console.log(profile.trustHierarchy);
 * ```
 */
export function analyzeAdReception(
  sources: AdReceptionSource[],
  brand?: string
): AdReceptionProfile {
  const analyzer = new AdReceptionAnalyzer(brand);
  return analyzer.addSources(sources).analyze();
}

/**
 * Merges multiple ad reception profiles
 *
 * @param profiles - Array of profiles to merge
 * @returns Merged profile
 */
export function mergeProfiles(profiles: AdReceptionProfile[]): AdReceptionProfile {
  if (profiles.length === 0) {
    throw new Error('Cannot merge empty array of profiles');
  }

  if (profiles.length === 1) {
    return profiles[0]!;
  }

  // Merge format preferences
  const formatMap = new Map<string, { total: number; count: number; trust: number; fatigue: number }>();
  for (const profile of profiles) {
    for (const pref of profile.formatPreferences) {
      const existing = formatMap.get(pref.format);
      if (existing) {
        existing.total += pref.avgSentiment * pref.sampleSize;
        existing.count += pref.sampleSize;
        existing.trust += pref.trustScore * pref.sampleSize;
        existing.fatigue += pref.fatigueScore * pref.sampleSize;
      } else {
        formatMap.set(pref.format, {
          total: pref.avgSentiment * pref.sampleSize,
          count: pref.sampleSize,
          trust: pref.trustScore * pref.sampleSize,
          fatigue: pref.fatigueScore * pref.sampleSize,
        });
      }
    }
  }

  const formatPreferences: FormatPreference[] = [];
  for (const [format, data] of formatMap.entries()) {
    formatPreferences.push({
      format,
      trustScore: Math.round((data.trust / data.count) * 100) / 100,
      fatigueScore: Math.round((data.fatigue / data.count) * 100) / 100,
      sampleSize: data.count,
      avgSentiment: Math.round((data.total / data.count) * 100) / 100,
    });
  }

  // Merge trust hierarchy (similar approach)
  const trustMap = new Map<string, { total: number; count: number }>();
  for (const profile of profiles) {
    for (const trust of profile.trustHierarchy) {
      const existing = trustMap.get(trust.source);
      if (existing) {
        existing.total += trust.trustLevel * trust.sampleSize;
        existing.count += trust.sampleSize;
      } else {
        trustMap.set(trust.source, {
          total: trust.trustLevel * trust.sampleSize,
          count: trust.sampleSize,
        });
      }
    }
  }

  const trustHierarchy: TrustSource[] = [];
  for (const [source, data] of trustMap.entries()) {
    trustHierarchy.push({
      source,
      trustLevel: Math.round((data.total / data.count) * 100) / 100,
      sampleSize: data.count,
    });
  }

  // Merge fatigue signals
  const fatigueMap = new Map<string, { frequency: number; sentiment: number; recency: FatigueSignal['recency'] }>();
  for (const profile of profiles) {
    for (const fatigue of profile.fatigueSignals) {
      const existing = fatigueMap.get(fatigue.pattern);
      if (existing) {
        existing.frequency += fatigue.frequency;
        existing.sentiment += fatigue.avgSentiment;
        // Keep more recent recency
        if (fatigue.recency === 'recent') existing.recency = 'recent';
        else if (fatigue.recency === 'moderate' && existing.recency === 'old')
          existing.recency = 'moderate';
      } else {
        fatigueMap.set(fatigue.pattern, {
          frequency: fatigue.frequency,
          sentiment: fatigue.avgSentiment,
          recency: fatigue.recency,
        });
      }
    }
  }

  const fatigueSignals: FatigueSignal[] = [];
  for (const [pattern, data] of fatigueMap.entries()) {
    fatigueSignals.push({
      pattern,
      frequency: data.frequency,
      recency: data.recency,
      avgSentiment: Math.round(data.sentiment * 100) / 100,
    });
  }

  // Merge cultural notes
  const culturalMap = new Map<string, { sentiment: number; sampleSize: number; importance: CulturalNote['importance'] }>();
  for (const profile of profiles) {
    for (const note of profile.culturalNotes) {
      const existing = culturalMap.get(note.insight);
      if (existing) {
        existing.sampleSize += note.sampleSize;
        // Keep higher importance
        const importanceOrder: Record<CulturalNote['importance'], number> = { high: 3, medium: 2, low: 1 };
        if (importanceOrder[note.importance] > importanceOrder[existing.importance]) {
          existing.importance = note.importance;
        }
      } else {
        culturalMap.set(note.insight, {
          sentiment: note.sentiment === 'positive' ? 1 : note.sentiment === 'negative' ? -1 : 0,
          sampleSize: note.sampleSize,
          importance: note.importance,
        });
      }
    }
  }

  const culturalNotes: CulturalNote[] = [];
  for (const [insight, data] of culturalMap.entries()) {
    culturalNotes.push({
      insight,
      sentiment: data.sentiment > 0.2 ? 'positive' : data.sentiment < -0.2 ? 'negative' : 'neutral',
      importance: data.importance,
      sampleSize: data.sampleSize,
    });
  }

  // Calculate merged overall sentiment
  const totalSignals = profiles.reduce((sum, p) => sum + p.totalSignals, 0);
  const overallSentiment =
    totalSignals > 0
      ? profiles.reduce((sum, p) => sum + p.overallSentiment * p.totalSignals, 0) / totalSignals
      : 0;

  // Get unique platforms
  const platforms = [...new Set(profiles.flatMap((p) => p.platforms))];

  return {
    brand: profiles[0]!.brand,
    formatPreferences: formatPreferences.sort((a, b) => b.trustScore - a.trustScore),
    trustHierarchy: trustHierarchy.sort((a, b) => b.trustLevel - a.trustLevel),
    fatigueSignals: fatigueSignals.sort((a, b) => b.frequency - a.frequency),
    culturalNotes: culturalNotes,
    overallSentiment: Math.round(overallSentiment * 100) / 100,
    totalSignals,
    analyzedAt: new Date().toISOString(),
    platforms,
  };
}
