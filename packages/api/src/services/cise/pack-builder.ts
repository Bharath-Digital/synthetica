import type {
  CISEExtraction,
  CISEPack,
  CISEPackData,
  CISEInsight,
  LanguagePattern,
  CompetitorMention,
  ExtractionType,
} from '@synthetica/shared';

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
