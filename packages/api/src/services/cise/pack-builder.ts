import type { D1Database } from '@cloudflare/workers-types';
import type {
  CISEExtraction,
  CISEPack,
  CISEPackData,
  CISEInsight,
  LanguagePattern,
  CompetitorMention,
  ExtractionType,
  CISESource,
} from '@synthetica/shared';
import {
  getCISEPackById,
  getCISESourcesByPackId,
  getCISEExtractionsByPackId,
  insertCISESources,
  insertCISEExtractions,
  updateCISEPack,
} from '../../db/d1.js';
import {
  scrapeReddit,
  getSearchTermsForCategory,
  getSubredditsForCategory,
} from './apis/reddit.js';
import {
  scrapeYouTube,
  getYouTubeSearchTerms,
} from './apis/youtube.js';
import {
  searchAds,
  type MetaAdRecord,
} from './apis/meta-adlib.js';
import { scrapeQuoraMultiple } from './scrapers/quora.js';
import { createPipelineFromEnv } from './extraction/index.js';
import {
  ProxyManager,
  createProxyManagerFromEnv,
  type ProxyConfig,
  type ProxyManagerEnv,
} from './proxy-manager.js';
import {
  RateLimiter,
  createRateLimiter,
  type DomainRateLimits,
} from './rate-limiter.js';

interface ExtractedPainPoint {
  text: string;
  sentiment: number;
  sourceId: string;
  confidence: number;
}

interface ExtractedDesire {
  text: string;
  sentiment: number;
  sourceId: string;
  confidence: number;
}

interface ExtractedObjection {
  text: string;
  sentiment: number;
  severity: 'high' | 'medium' | 'low';
  sourceId: string;
  confidence: number;
}

interface ExtractedTrigger {
  text: string;
  sentiment: number;
  sourceId: string;
  confidence: number;
}

interface ExtractedLanguagePattern {
  pattern: string;
  example: string;
  context: string;
  sourceId: string;
  confidence: number;
}

interface ExtractedCompetitor {
  name: string;
  sentiment: number;
  strength?: string;
  weakness?: string;
  sourceId: string;
  confidence: number;
}

type ExtractedData =
  | ExtractedPainPoint
  | ExtractedDesire
  | ExtractedObjection
  | ExtractedTrigger
  | ExtractedLanguagePattern
  | ExtractedCompetitor;

function computeContentHash(text: string): string {
  const normalized = text.toLowerCase().trim().replace(/\s+/g, ' ');
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(36);
}

function calculateSimilarity(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().split(/\s+/));
  const wordsB = new Set(b.toLowerCase().split(/\s+/));
  const intersection = new Set([...wordsA].filter(x => wordsB.has(x)));
  const union = new Set([...wordsA, ...wordsB]);
  return intersection.size / union.size;
}

export function deduplicateInsights<T extends { text: string; sourceId: string }>(
  items: T[]
): Map<string, T[]> {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const hash = computeContentHash(item.text);
    const existing = groups.get(hash);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(hash, [item]);
    }
  }

  return groups;
}

export function rankByFrequency<T extends { text: string; confidence: number }>(
  groups: Map<string, T[]>
): Array<{ item: T; frequency: number; avgConfidence: number }> {
  const ranked: Array<{ item: T; frequency: number; avgConfidence: number }> = [];

  for (const [, items] of groups) {
    const frequency = items.length;
    const avgConfidence = items.reduce((sum, i) => sum + i.confidence, 0) / items.length;
    const bestItem = items.reduce((best, current) =>
      current.confidence > best.confidence ? current : best
    );
    ranked.push({ item: bestItem, frequency, avgConfidence });
  }

  ranked.sort((a, b) => {
    const freqDiff = b.frequency - a.frequency;
    if (freqDiff !== 0) return freqDiff;
    return b.avgConfidence - a.avgConfidence;
  });

  return ranked;
}

export function mergeSimilarInsights<T extends { text: string }>(
  items: T[],
  similarityThreshold = 0.7
): T[][] {
  const merged: T[][] = [];
  const used = new Set<number>();

  for (let i = 0; i < items.length; i++) {
    if (used.has(i)) continue;

    const currentItem = items[i]!;
    const group: T[] = [currentItem];
    used.add(i);

    for (let j = i + 1; j < items.length; j++) {
      if (used.has(j)) continue;

      const similarity = calculateSimilarity(currentItem.text, items[j]!.text);
      if (similarity >= similarityThreshold) {
        group.push(items[j]!);
        used.add(j);
      }
    }

    merged.push(group);
  }

  return merged;
}

/**
 * Validates and extracts typed data from CISEExtraction.
 * Returns null if validation fails.
 */
function validateExtractedData(data: Record<string, unknown>, type: ExtractionType): ExtractedData | null {
  if (typeof data !== 'object' || data === null) return null;

  const hasText = typeof data.text === 'string';
  const hasPattern = typeof data.pattern === 'string';
  const hasName = typeof data.name === 'string';

  switch (type) {
    case 'pain_point':
    case 'desire':
    case 'trigger':
      if (!hasText) return null;
      return {
        text: String(data.text),
        sentiment: typeof data.sentiment === 'number' ? data.sentiment : 0,
        sourceId: typeof data.sourceId === 'string' ? data.sourceId : '',
        confidence: typeof data.confidence === 'number' ? data.confidence : 0.5,
      } as ExtractedPainPoint;
    case 'objection':
      if (!hasText) return null;
      return {
        text: String(data.text),
        sentiment: typeof data.sentiment === 'number' ? data.sentiment : 0,
        severity: data.severity === 'high' || data.severity === 'medium' || data.severity === 'low' ? data.severity : 'medium',
        sourceId: typeof data.sourceId === 'string' ? data.sourceId : '',
        confidence: typeof data.confidence === 'number' ? data.confidence : 0.5,
      } as ExtractedObjection;
    case 'language_pattern':
      if (!hasPattern) return null;
      return {
        pattern: String(data.pattern),
        example: typeof data.example === 'string' ? data.example : '',
        context: typeof data.context === 'string' ? data.context : '',
        sourceId: typeof data.sourceId === 'string' ? data.sourceId : '',
        confidence: typeof data.confidence === 'number' ? data.confidence : 0.5,
      } as ExtractedLanguagePattern;
    case 'competitor_mention':
      if (!hasName) return null;
      return {
        name: String(data.name),
        sentiment: typeof data.sentiment === 'number' ? data.sentiment : 0,
        strength: typeof data.strength === 'string' ? data.strength : undefined,
        weakness: typeof data.weakness === 'string' ? data.weakness : undefined,
        sourceId: typeof data.sourceId === 'string' ? data.sourceId : '',
        confidence: typeof data.confidence === 'number' ? data.confidence : 0.5,
      } as ExtractedCompetitor;
    default:
      return null;
  }
}

function extractDataByType(
  extractions: CISEExtraction[],
  type: ExtractionType
): Array<CISEExtraction & { typedData: ExtractedData }> {
  return extractions
    .filter(e => e.extractionType === type)
    .map(e => {
      const typedData = validateExtractedData(e.data as Record<string, unknown>, type);
      return typedData ? { ...e, typedData } : null;
    })
    .filter((e): e is CISEExtraction & { typedData: ExtractedData } => e !== null);
}

function buildPainPoints(extractions: CISEExtraction[]): CISEInsight[] {
  const painPointExtractions = extractDataByType(extractions, 'pain_point');

  const items: ExtractedPainPoint[] = painPointExtractions.map(e => {
    const data = e.typedData as ExtractedPainPoint;
    return {
      text: data.text ?? '',
      sentiment: data.sentiment ?? 0,
      sourceId: e.sourceId,
      confidence: e.confidence ?? 0.5,
    };
  });

  const groups = deduplicateInsights(items);
  const ranked = rankByFrequency(groups);

  return ranked.slice(0, 20).map(({ item, frequency }) => {
    const sourceGroup = groups.get(computeContentHash(item.text)) ?? [];
    return {
      text: item.text,
      frequency,
      sentiment: item.sentiment,
      sources: [...new Set(sourceGroup.map(i => i.sourceId))],
    };
  });
}

function buildDesires(extractions: CISEExtraction[]): CISEInsight[] {
  const desireExtractions = extractDataByType(extractions, 'desire');

  const items: ExtractedDesire[] = desireExtractions.map(e => {
    const data = e.typedData as ExtractedDesire;
    return {
      text: data.text ?? '',
      sentiment: data.sentiment ?? 0,
      sourceId: e.sourceId,
      confidence: e.confidence ?? 0.5,
    };
  });

  const groups = deduplicateInsights(items);
  const ranked = rankByFrequency(groups);

  return ranked.slice(0, 15).map(({ item, frequency }) => {
    const sourceGroup = groups.get(computeContentHash(item.text)) ?? [];
    return {
      text: item.text,
      frequency,
      sentiment: item.sentiment,
      sources: [...new Set(sourceGroup.map(i => i.sourceId))],
    };
  });
}

function buildObjections(extractions: CISEExtraction[]): CISEInsight[] {
  const objectionExtractions = extractDataByType(extractions, 'objection');

  const items: Array<ExtractedObjection & { sourceId: string }> = objectionExtractions.map(e => {
    const data = e.typedData as ExtractedObjection;
    return {
      text: data.text ?? '',
      sentiment: data.sentiment ?? 0,
      severity: data.severity ?? 'medium',
      sourceId: e.sourceId,
      confidence: e.confidence ?? 0.5,
    };
  });

  const severityOrder = { high: 0, medium: 1, low: 2 };
  items.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const groups = deduplicateInsights(items);
  const ranked = rankByFrequency(groups);

  return ranked.slice(0, 15).map(({ item, frequency }) => {
    const sourceGroup = groups.get(computeContentHash(item.text)) ?? [];
    return {
      text: item.text,
      frequency,
      sentiment: item.sentiment,
      sources: [...new Set(sourceGroup.map(i => i.sourceId))],
    };
  });
}

function buildTriggers(extractions: CISEExtraction[]): CISEInsight[] {
  const triggerExtractions = extractDataByType(extractions, 'trigger');

  const items: ExtractedTrigger[] = triggerExtractions.map(e => {
    const data = e.typedData as ExtractedTrigger;
    return {
      text: data.text ?? '',
      sentiment: data.sentiment ?? 0,
      sourceId: e.sourceId,
      confidence: e.confidence ?? 0.5,
    };
  });

  const groups = deduplicateInsights(items);
  const ranked = rankByFrequency(groups);

  return ranked.slice(0, 10).map(({ item, frequency }) => {
    const sourceGroup = groups.get(computeContentHash(item.text)) ?? [];
    return {
      text: item.text,
      frequency,
      sentiment: item.sentiment,
      sources: [...new Set(sourceGroup.map(i => i.sourceId))],
    };
  });
}

function buildLanguagePatterns(extractions: CISEExtraction[]): LanguagePattern[] {
  const patternExtractions = extractDataByType(extractions, 'language_pattern');

  const items: Array<ExtractedLanguagePattern & { sourceId: string }> = patternExtractions.map(e => {
    const data = e.typedData as ExtractedLanguagePattern;
    return {
      pattern: data.pattern ?? '',
      example: data.example ?? '',
      context: data.context ?? '',
      sourceId: e.sourceId,
      confidence: e.confidence ?? 0.5,
    };
  });

  const patternGroups = new Map<string, typeof items>();
  for (const item of items) {
    const hash = computeContentHash(item.pattern);
    const existing = patternGroups.get(hash);
    if (existing) {
      existing.push(item);
    } else {
      patternGroups.set(hash, [item]);
    }
  }

  const patterns: LanguagePattern[] = [];
  for (const [, group] of patternGroups) {
    const examples = [...new Set(group.map(i => i.example).filter(Boolean))];
    const contexts = group.map(i => i.context).filter(Boolean);
    const bestContext = contexts[0] ?? '';

    patterns.push({
      pattern: group[0]!.pattern,
      examples: examples.slice(0, 5),
      context: bestContext,
    });
  }

  patterns.sort((a, b) => b.examples.length - a.examples.length);
  return patterns.slice(0, 20);
}

function buildCompetitors(extractions: CISEExtraction[]): CompetitorMention[] {
  const competitorExtractions = extractDataByType(extractions, 'competitor_mention');

  const items: ExtractedCompetitor[] = competitorExtractions.map(e => {
    const data = e.typedData as ExtractedCompetitor;
    return {
      name: data.name ?? '',
      sentiment: data.sentiment ?? 0,
      strength: data.strength,
      weakness: data.weakness,
      sourceId: e.sourceId,
      confidence: e.confidence ?? 0.5,
    };
  });

  const competitorGroups = new Map<string, typeof items>();
  for (const item of items) {
    const normalizedName = item.name.toLowerCase().trim();
    const existing = competitorGroups.get(normalizedName);
    if (existing) {
      existing.push(item);
    } else {
      competitorGroups.set(normalizedName, [item]);
    }
  }

  const competitors: CompetitorMention[] = [];
  for (const [, group] of competitorGroups) {
    const mentions = group.length;
    const avgSentiment = group.reduce((sum, i) => sum + i.sentiment, 0) / mentions;
    const strengths = [...new Set(group.map(i => i.strength).filter((s): s is string => !!s))];
    const weaknesses = [...new Set(group.map(i => i.weakness).filter((w): w is string => !!w))];

    competitors.push({
      name: group[0]!.name,
      sentiment: Math.round(avgSentiment * 100) / 100,
      mentions,
      strengths: strengths.slice(0, 5),
      weaknesses: weaknesses.slice(0, 5),
    });
  }

  competitors.sort((a, b) => b.mentions - a.mentions);
  return competitors.slice(0, 10);
}

function generatePackId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 8);
  return `pack_${timestamp}_${randomPart}`;
}

export function buildPack(
  category: string,
  geo: string,
  extractions: CISEExtraction[]
): CISEPack {
  const packData: CISEPackData = {
    painPoints: buildPainPoints(extractions),
    desires: buildDesires(extractions),
    objections: buildObjections(extractions),
    triggers: buildTriggers(extractions),
    languagePatterns: buildLanguagePatterns(extractions),
    competitors: buildCompetitors(extractions),
  };

  const sourceIds = new Set(extractions.map(e => e.sourceId));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const pack: CISEPack = {
    id: generatePackId(),
    category,
    geo,
    packData,
    sourcesCount: sourceIds.size,
    builtAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  return pack;
}

export type CISEScrapeSource = 'reddit' | 'youtube' | 'meta' | 'quora';

export interface CISEPackBuilderEnv extends ProxyManagerEnv {
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  LLM_PROVIDER?: string;
  YOUTUBE_API_KEY?: string;
  META_ACCESS_TOKEN?: string;
  META_AD_LIBRARY_TOKEN?: string;
  SYNTHETICA_ASSETS?: any;
  /** D1 database for rate limiting persistence */
  DB?: D1Database;
  /** Custom rate limits per domain (JSON string) */
  CISE_RATE_LIMITS?: string;
}

export interface CISEPackBuildRequest {
  packId: string;
  brandName: string;
  category: string;
  geo: string;
  sourceTypes?: CISEScrapeSource[];
}

export interface CISEPackBuildProgress {
  stage: 'scraping' | 'extracting' | 'packing';
  totalRequestedSources: number;
  completedScrapers: number;
  extractedSources: number;
  latestSource?: CISEScrapeSource;
}

export interface CISEPackBuildResult {
  pack: CISEPack;
  sources: CISESource[];
  extractions: CISEExtraction[];
  sourceCounts: Record<string, number>;
}

const DEFAULT_CISE_SCRAPE_SOURCES: CISEScrapeSource[] = [
  'reddit',
  'youtube',
  'meta',
  'quora',
];

function getDefaultPackData(): CISEPackData {
  return {
    painPoints: [],
    desires: [],
    objections: [],
    triggers: [],
    languagePatterns: [],
    competitors: [],
  };
}

export function normalizeCISEScrapeSources(
  sourceTypes?: readonly string[]
): CISEScrapeSource[] {
  if (!sourceTypes || sourceTypes.length === 0) {
    return [...DEFAULT_CISE_SCRAPE_SOURCES];
  }

  const normalized: CISEScrapeSource[] = [];

  for (const sourceType of sourceTypes) {
    const value = sourceType.toLowerCase().trim();
    let resolved: CISEScrapeSource | null = null;

    switch (value) {
      case 'reddit':
        resolved = 'reddit';
        break;
      case 'youtube':
        resolved = 'youtube';
        break;
      case 'meta':
      case 'meta-adlib':
      case 'meta_adlib':
      case 'facebook':
      case 'instagram':
        resolved = 'meta';
        break;
      case 'quora':
        resolved = 'quora';
        break;
      default:
        resolved = null;
    }

    if (resolved && !normalized.includes(resolved)) {
      normalized.push(resolved);
    }
  }

  return normalized.length > 0
    ? normalized
    : [...DEFAULT_CISE_SCRAPE_SOURCES];
}

function buildSourceFingerprint(source: Pick<CISESource, 'platform' | 'url' | 'rawText'>): string {
  const platform = source.platform?.toLowerCase().trim() ?? '';
  const url = source.url?.trim() ?? '';
  const rawText = source.rawText?.trim().slice(0, 500) ?? '';
  return `${platform}|${url}|${rawText}`;
}

function deriveSourceType(source: Pick<CISESource, 'platform' | 'sourceType'>): CISEScrapeSource | null {
  const platform = source.platform?.toLowerCase() ?? '';

  if (platform.includes('reddit')) return 'reddit';
  if (platform.includes('youtube')) return 'youtube';
  if (platform.includes('meta') || platform.includes('facebook') || platform.includes('instagram')) {
    return 'meta';
  }
  if (platform.includes('quora')) return 'quora';

  if (source.sourceType === 'forum') {
    if (platform.includes('quora')) return 'quora';
    if (platform.includes('reddit')) return 'reddit';
  }

  if (source.sourceType === 'social' && platform.includes('youtube')) {
    return 'youtube';
  }

  return null;
}

function buildSourceCounts(
  sources: CISESource[],
  requestedSources: readonly CISEScrapeSource[]
): Record<string, number> {
  const counts = Object.fromEntries(
    requestedSources.map((sourceType) => [sourceType, 0])
  ) as Record<string, number>;

  for (const source of sources) {
    const sourceType = deriveSourceType(source);
    if (!sourceType) {
      continue;
    }

    counts[sourceType] = (counts[sourceType] ?? 0) + 1;
  }

  return counts;
}

function getGeoCountryCode(geo: string): string {
  const normalized = geo.trim().toUpperCase();

  if (normalized.length === 2) {
    return normalized;
  }

  if (normalized === 'INDIA' || normalized === 'IN') {
    return 'IN';
  }

  return 'IN';
}

function uniqueValues(values: readonly string[]): string[] {
  const normalized = new Set<string>();

  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed.length > 0) {
      normalized.add(trimmed);
    }
  }

  return [...normalized];
}

function mapMetaAdToSource(category: string, ad: MetaAdRecord): Omit<CISESource, 'id'> {
  return {
    category,
    sourceType: 'social',
    platform: 'meta-adlib',
    rawText: [
      `[AD] ${ad.pageName}`,
      `Ad ID: ${ad.adId}`,
      `Media: ${ad.mediaType} | Active: ${ad.isActive}`,
      `Started: ${ad.startDate}`,
      `Est. Spend: ${ad.estimatedSpend.lowerBound}-${ad.estimatedSpend.upperBound} ${ad.estimatedSpend.currency}`,
      `Platforms: ${ad.platforms.join(', ')}`,
      '',
      '=== AD COPY ===',
      ad.adText,
      ad.landingUrl ? `\nLanding: ${ad.landingUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    url: ad.adLibraryUrl || undefined,
    scrapedAt: new Date().toISOString(),
    language: 'en',
  };
}

export class CISEPackBuilderService {
  private readonly db: D1Database;
  private readonly env: CISEPackBuilderEnv;
  private readonly proxyManager: ProxyManager;
  private readonly rateLimiter: RateLimiter;

  constructor(db: D1Database, env: CISEPackBuilderEnv) {
    this.db = db;
    this.env = env;
    this.proxyManager = createProxyManagerFromEnv(env);

    // Parse custom rate limits if provided
    let customRateLimits: Partial<DomainRateLimits> | undefined;
    if (env.CISE_RATE_LIMITS) {
      try {
        customRateLimits = JSON.parse(env.CISE_RATE_LIMITS);
      } catch {
        console.warn('[CISEPackBuilder] Invalid CISE_RATE_LIMITS JSON, using defaults');
      }
    }
    this.rateLimiter = createRateLimiter(env.DB ?? null, customRateLimits);
  }

  /**
   * Gets the proxy manager instance for external use.
   */
  getProxyManager(): ProxyManager {
    return this.proxyManager;
  }

  /**
   * Gets the rate limiter instance for external use.
   */
  getRateLimiter(): RateLimiter {
    return this.rateLimiter;
  }

  async build(
    request: CISEPackBuildRequest,
    options: {
      onProgress?: (progress: CISEPackBuildProgress) => void | Promise<void>;
    } = {}
  ): Promise<CISEPackBuildResult> {
    const packRecord = await getCISEPackById(this.db, request.packId);
    if (!packRecord) {
      throw new Error(`CISE pack ${request.packId} was not found`);
    }

    const sourceTypes = normalizeCISEScrapeSources(request.sourceTypes);
    const progress = options.onProgress ?? (() => {});
    const existingSources = await getCISESourcesByPackId(this.db, request.packId);
    const existingSourceKeys = new Set(existingSources.map(buildSourceFingerprint));

    await updateCISEPack(this.db, request.packId, {
      status: 'running',
      requestedSources: sourceTypes,
      error: null,
      completedAt: null,
    });

    const insertedSources: CISESource[] = [];
    const scrapeErrors: string[] = [];
    let completedScrapers = 0;

    for (const sourceType of sourceTypes) {
      try {
        const scrapedSources = await this.scrapeOneSource(request, sourceType);
        const dedupedSources = scrapedSources.filter((source) => {
          const fingerprint = buildSourceFingerprint(source);
          if (existingSourceKeys.has(fingerprint)) {
            return false;
          }

          existingSourceKeys.add(fingerprint);
          return true;
        });

        if (dedupedSources.length > 0) {
          const savedSources = await insertCISESources(this.db, request.packId, dedupedSources);
          insertedSources.push(...savedSources);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown scraper error';
        console.error(`CISE scraper "${sourceType}" failed for pack ${request.packId}:`, error);
        scrapeErrors.push(`${sourceType}: ${message}`);
      }

      completedScrapers += 1;
      await progress({
        stage: 'scraping',
        totalRequestedSources: sourceTypes.length,
        completedScrapers,
        extractedSources: 0,
        latestSource: sourceType,
      });
    }

    const sources = await getCISESourcesByPackId(this.db, request.packId);
    if (sources.length === 0) {
      if (scrapeErrors.length > 0) {
        throw new Error(scrapeErrors.join('; '));
      }

      throw new Error('No CISE sources were collected for this pack');
    }

    let extractedSources = 0;

    if (insertedSources.length > 0) {
      const pipeline = this.createExtractionPipeline();
      const pipelineResult = await pipeline.process(insertedSources);
      extractedSources = insertedSources.length;

      if (pipelineResult.extractions.length > 0) {
        await insertCISEExtractions(this.db, request.packId, pipelineResult.extractions);
      }
    }

    await progress({
      stage: 'extracting',
      totalRequestedSources: sourceTypes.length,
      completedScrapers,
      extractedSources,
    });

    const extractions = await getCISEExtractionsByPackId(this.db, request.packId);
    const aggregatedPack = buildPack(request.category, request.geo, extractions);
    const sourceCounts = buildSourceCounts(sources, sourceTypes);
    const now = new Date().toISOString();
    const pack: CISEPack = {
      ...aggregatedPack,
      id: request.packId,
      category: request.category,
      geo: request.geo,
      sourcesCount: sources.length,
      packData: aggregatedPack.packData ?? getDefaultPackData(),
    };

    await updateCISEPack(this.db, request.packId, {
      status: 'completed',
      sourceCounts,
      sourcesCount: sources.length,
      packData: pack.packData,
      builtAt: pack.builtAt,
      expiresAt: pack.expiresAt ?? null,
      completedAt: now,
      error: null,
    });

    await progress({
      stage: 'packing',
      totalRequestedSources: sourceTypes.length,
      completedScrapers,
      extractedSources,
    });

    return {
      pack,
      sources,
      extractions,
      sourceCounts,
    };
  }

  private createExtractionPipeline() {
    const provider = this.env.LLM_PROVIDER
      ?? (this.env.OPENAI_API_KEY
        ? 'openai'
        : this.env.ANTHROPIC_API_KEY
          ? 'anthropic'
          : this.env.GOOGLE_API_KEY
            ? 'google'
            : undefined);

    if (!provider) {
      throw new Error('CISE extraction requires an OPENAI_API_KEY, ANTHROPIC_API_KEY, or GOOGLE_API_KEY');
    }

    return createPipelineFromEnv({
      LLM_PROVIDER: provider,
      OPENAI_API_KEY: this.env.OPENAI_API_KEY,
      ANTHROPIC_API_KEY: this.env.ANTHROPIC_API_KEY,
      GOOGLE_API_KEY: this.env.GOOGLE_API_KEY,
    });
  }

  private async scrapeOneSource(
    request: CISEPackBuildRequest,
    sourceType: CISEScrapeSource
  ): Promise<Array<CISESource | Omit<CISESource, 'id'>>> {
    // Get proxy for this source type (domain-specific assignment)
    const proxy = this.proxyManager.getProxy(sourceType);
    const proxyInfo = proxy
      ? { host: proxy.host, port: proxy.port }
      : null;

    // Wait for rate limit slot before scraping
    await this.rateLimiter.waitForSlot(sourceType);

    const startTime = Date.now();
    let success = false;

    try {
      const result = await this.scrapeWithRetry(request, sourceType, proxy);
      success = true;
      return result;
    } finally {
      const latency = Date.now() - startTime;

      // Record rate limit
      await this.rateLimiter.recordRequest(sourceType);

      // Update proxy health
      if (proxy) {
        if (success) {
          this.proxyManager.markSuccess(proxy, latency);
        } else {
          this.proxyManager.markFailed(proxy, latency);
        }
      }

      if (proxyInfo) {
        console.log(
          `[CISEPackBuilder] ${sourceType} scrape ${success ? 'succeeded' : 'failed'} ` +
          `via proxy ${proxyInfo.host}:${proxyInfo.port} in ${latency}ms`
        );
      }
    }
  }

  /**
   * Attempts to scrape with retry on different proxy if initial attempt fails.
   */
  private async scrapeWithRetry(
    request: CISEPackBuildRequest,
    sourceType: CISEScrapeSource,
    proxy: ProxyConfig | null,
    attempt = 1
  ): Promise<Array<CISESource | Omit<CISESource, 'id'>>> {
    const maxRetries = 2;

    try {
      return await this.executeScrape(request, sourceType);
    } catch (error) {
      // Mark proxy as failed if we were using one
      if (proxy) {
        this.proxyManager.markFailed(proxy);
      }

      // Retry with a different proxy if available
      if (attempt < maxRetries && this.proxyManager.hasProxies()) {
        const newProxy = this.proxyManager.getProxy(sourceType);
        if (newProxy && (!proxy || newProxy.host !== proxy.host || newProxy.port !== proxy.port)) {
          console.warn(
            `[CISEPackBuilder] Retrying ${sourceType} scrape with different proxy ` +
            `(attempt ${attempt + 1}/${maxRetries})`
          );
          return this.scrapeWithRetry(request, sourceType, newProxy, attempt + 1);
        }
      }

      throw error;
    }
  }

  /**
   * Executes the actual scraping for a source type.
   */
  private async executeScrape(
    request: CISEPackBuildRequest,
    sourceType: CISEScrapeSource
  ): Promise<Array<CISESource | Omit<CISESource, 'id'>>> {
    switch (sourceType) {
      case 'reddit': {
        const redditResult = await scrapeReddit({
          category: request.category,
          limit: 25,
          subreddits: getSubredditsForCategory(request.category),
          searchTerms: uniqueValues([
            request.brandName,
            `${request.brandName} ${request.category}`,
            ...getSearchTermsForCategory(request.category),
          ]),
          maxCommentsPerPost: 20,
        });

        return redditResult.sources;
      }

      case 'youtube': {
        if (!this.env.YOUTUBE_API_KEY) {
          throw new Error('YOUTUBE_API_KEY is required to scrape YouTube for CISE packs');
        }

        (globalThis as typeof globalThis & { YOUTUBE_API_KEY?: string }).YOUTUBE_API_KEY
          = this.env.YOUTUBE_API_KEY;

        const youtubeResult = await scrapeYouTube({
          category: request.category,
          maxVideos: 10,
          maxCommentsPerVideo: 50,
          regionCode: getGeoCountryCode(request.geo),
          searchTerms: uniqueValues([
            request.brandName,
            `${request.brandName} ${request.category}`,
            ...getYouTubeSearchTerms(request.category),
          ]),
        });

        return youtubeResult.sources;
      }

      case 'meta': {
        const accessToken = this.env.META_ACCESS_TOKEN ?? this.env.META_AD_LIBRARY_TOKEN;
        if (!accessToken) {
          throw new Error('META_ACCESS_TOKEN is required to scrape Meta Ad Library for CISE packs');
        }

        const metaResult = await searchAds(
          {
            category: request.category,
            advertiserName: request.brandName,
            keyword: `${request.brandName} ${request.category}`,
            country: getGeoCountryCode(request.geo),
            limit: 25,
            activeOnly: true,
          },
          {
            META_ACCESS_TOKEN: this.env.META_ACCESS_TOKEN,
            META_AD_LIBRARY_TOKEN: this.env.META_AD_LIBRARY_TOKEN,
            R2_BUCKET: this.env.SYNTHETICA_ASSETS,
          }
        );

        return metaResult.ads.map((ad) => mapMetaAdToSource(request.category, ad));
      }

      case 'quora': {
        const quoraResult = await scrapeQuoraMultiple(
          uniqueValues([
            request.brandName,
            `${request.brandName} ${request.category}`,
            `${request.category} reviews india`,
            `${request.category} recommendations india`,
          ]),
          request.category
        );

        return quoraResult.sources;
      }
    }
  }
}

export class FocusGroupPackBuilder {
  buildPack(
    category: string,
    geo: string,
    extractions: CISEExtraction[]
  ): CISEPack {
    return buildPack(category, geo, extractions);
  }

  deduplicateInsights<T extends { text: string; sourceId: string }>(
    items: T[]
  ): Map<string, T[]> {
    return deduplicateInsights(items);
  }

  rankByFrequency<T extends { text: string; confidence: number }>(
    groups: Map<string, T[]>
  ): Array<{ item: T; frequency: number; avgConfidence: number }> {
    return rankByFrequency(groups);
  }

  mergeSimilarInsights<T extends { text: string }>(
    items: T[],
    similarityThreshold?: number
  ): T[][] {
    return mergeSimilarInsights(items, similarityThreshold);
  }
}
