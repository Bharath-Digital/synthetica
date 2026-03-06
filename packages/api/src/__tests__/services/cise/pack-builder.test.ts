import { describe, it, expect } from 'vitest';
import {
  FocusGroupPackBuilder,
  deduplicateInsights,
  rankByFrequency,
  mergeSimilarInsights,
  buildPack,
} from '../../../services/cise/pack-builder.js';
import type { CISEExtraction, CISEPackData } from '@synthetica/shared';

function createMockExtraction(
  type: CISEExtraction['extractionType'],
  data: Record<string, unknown>,
  sourceId: string,
  confidence = 0.8
): CISEExtraction {
  return {
    id: `ext_${Math.random().toString(36).substring(2)}`,
    sourceId,
    extractionType: type,
    data,
    modelUsed: 'gpt-4o',
    confidence,
    createdAt: new Date().toISOString(),
  };
}

describe('FocusGroupPackBuilder', () => {
  const builder = new FocusGroupPackBuilder();

  describe('deduplicateInsights', () => {
    it('should group identical text items together', () => {
      const items = [
        { text: 'Battery drains fast', sourceId: 'src1', confidence: 0.8 },
        { text: 'Battery drains fast', sourceId: 'src2', confidence: 0.9 },
        { text: 'Screen is too small', sourceId: 'src3', confidence: 0.7 },
      ];

      const groups = builder.deduplicateInsights(items);

      expect(groups.size).toBe(2);
      const batteryGroup = [...groups.values()].find(g => g[0]?.text === 'Battery drains fast');
      expect(batteryGroup?.length).toBe(2);
    });

    it('should treat different cases as same text', () => {
      const items = [
        { text: 'Price is too high', sourceId: 'src1', confidence: 0.8 },
        { text: 'PRICE IS TOO HIGH', sourceId: 'src2', confidence: 0.9 },
        { text: 'price is too high', sourceId: 'src3', confidence: 0.7 },
      ];

      const groups = builder.deduplicateInsights(items);

      expect(groups.size).toBe(1);
      const priceGroup = [...groups.values()][0];
      expect(priceGroup?.length).toBe(3);
    });

    it('should handle empty array', () => {
      const groups = builder.deduplicateInsights([]);
      expect(groups.size).toBe(0);
    });

    it('should handle single item', () => {
      const items = [{ text: 'Single item', sourceId: 'src1', confidence: 0.8 }];
      const groups = builder.deduplicateInsights(items);

      expect(groups.size).toBe(1);
      expect([...groups.values()][0]?.length).toBe(1);
    });

    it('should normalize whitespace when comparing', () => {
      const items = [
        { text: 'Multiple   spaces here', sourceId: 'src1', confidence: 0.8 },
        { text: 'Multiple spaces here', sourceId: 'src2', confidence: 0.9 },
      ];

      const groups = builder.deduplicateInsights(items);

      expect(groups.size).toBe(1);
    });
  });

  describe('rankByFrequency', () => {
    it('should rank by frequency first', () => {
      const items = [
        { text: 'Common issue', sourceId: 'src1', confidence: 0.5 },
        { text: 'Common issue', sourceId: 'src2', confidence: 0.5 },
        { text: 'Common issue', sourceId: 'src3', confidence: 0.5 },
        { text: 'Rare issue', sourceId: 'src4', confidence: 0.9 },
      ];

      const groups = deduplicateInsights(items);
      const ranked = rankByFrequency(groups);

      expect(ranked[0]?.item.text).toBe('Common issue');
      expect(ranked[0]?.frequency).toBe(3);
      expect(ranked[1]?.item.text).toBe('Rare issue');
      expect(ranked[1]?.frequency).toBe(1);
    });

    it('should use confidence as tiebreaker when frequency is equal', () => {
      const items = [
        { text: 'Issue A', sourceId: 'src1', confidence: 0.5 },
        { text: 'Issue B', sourceId: 'src2', confidence: 0.9 },
      ];

      const groups = deduplicateInsights(items);
      const ranked = rankByFrequency(groups);

      expect(ranked[0]?.item.text).toBe('Issue B');
      expect(ranked[0]?.avgConfidence).toBe(0.9);
    });

    it('should calculate average confidence for groups', () => {
      const items = [
        { text: 'Issue', sourceId: 'src1', confidence: 0.6 },
        { text: 'Issue', sourceId: 'src2', confidence: 0.8 },
        { text: 'Issue', sourceId: 'src3', confidence: 1.0 },
      ];

      const groups = deduplicateInsights(items);
      const ranked = rankByFrequency(groups);

      expect(ranked[0]?.avgConfidence).toBe(0.8);
    });

    it('should handle empty groups', () => {
      const groups = new Map<string, Array<{ text: string; confidence: number }>>();
      const ranked = rankByFrequency(groups);

      expect(ranked.length).toBe(0);
    });

    it('should pick best item by confidence from group', () => {
      const items = [
        { text: 'Issue', sourceId: 'src1', confidence: 0.6 },
        { text: 'Issue', sourceId: 'src2', confidence: 0.95 },
        { text: 'Issue', sourceId: 'src3', confidence: 0.7 },
      ];

      const groups = deduplicateInsights(items);
      const ranked = rankByFrequency(groups);

      expect(ranked[0]?.item.confidence).toBe(0.95);
    });
  });

  describe('mergeSimilarInsights', () => {
    it('should merge items with high similarity', () => {
      const items = [
        { text: 'Battery life is very poor' },
        { text: 'Battery life is poor' },
        { text: 'Screen resolution is excellent' },
      ];

      const merged = builder.mergeSimilarInsights(items, 0.6);

      expect(merged.length).toBe(2);
    });

    it('should keep dissimilar items separate', () => {
      const items = [
        { text: 'The camera quality is amazing' },
        { text: 'Shipping was extremely slow' },
        { text: 'Price seems too expensive' },
      ];

      const merged = builder.mergeSimilarInsights(items, 0.7);

      expect(merged.length).toBe(3);
    });

    it('should handle empty array', () => {
      const merged = builder.mergeSimilarInsights([]);
      expect(merged.length).toBe(0);
    });

    it('should handle single item', () => {
      const items = [{ text: 'Only one item here' }];
      const merged = builder.mergeSimilarInsights(items);

      expect(merged.length).toBe(1);
      expect(merged[0]?.length).toBe(1);
    });

    it('should respect custom similarity threshold', () => {
      const items = [
        { text: 'Battery drains fast' },
        { text: 'Battery depletes quickly' },
      ];

      const mergedLow = builder.mergeSimilarInsights(items, 0.3);
      const mergedHigh = builder.mergeSimilarInsights(items, 0.9);

      expect(mergedLow.length).toBeLessThanOrEqual(mergedHigh.length);
    });
  });

  describe('buildPack', () => {
    it('should build pack with all required fields', () => {
      const extractions: CISEExtraction[] = [
        createMockExtraction('pain_point', { text: 'Battery issue', sentiment: -0.7 }, 'src1'),
        createMockExtraction('desire', { text: 'Want longer battery', sentiment: 0.8 }, 'src2'),
        createMockExtraction('objection', { text: 'Too expensive', sentiment: -0.5, severity: 'high' }, 'src3'),
        createMockExtraction('trigger', { text: 'Festival season', sentiment: 0.6 }, 'src4'),
        createMockExtraction('language_pattern', { pattern: 'paisa vasool', example: 'Yeh phone paisa vasool hai', context: 'value' }, 'src5'),
        createMockExtraction('competitor_mention', { name: 'Samsung', sentiment: 0.3 }, 'src6'),
      ];

      const pack = buildPack('consumer_electronics', 'india', extractions);

      expect(pack.id).toMatch(/^pack_/);
      expect(pack.category).toBe('consumer_electronics');
      expect(pack.geo).toBe('india');
      expect(pack.sourcesCount).toBe(6);
      expect(pack.builtAt).toBeDefined();
      expect(pack.expiresAt).toBeDefined();
    });

    it('should build packData with correct structure', () => {
      const extractions: CISEExtraction[] = [
        createMockExtraction('pain_point', { text: 'Issue 1', sentiment: -0.5 }, 'src1'),
        createMockExtraction('pain_point', { text: 'Issue 2', sentiment: -0.3 }, 'src2'),
      ];

      const pack = builder.buildPack('beauty', 'mumbai', extractions);
      const packData: CISEPackData = pack.packData;

      expect(packData).toHaveProperty('painPoints');
      expect(packData).toHaveProperty('desires');
      expect(packData).toHaveProperty('objections');
      expect(packData).toHaveProperty('triggers');
      expect(packData).toHaveProperty('languagePatterns');
      expect(packData).toHaveProperty('competitors');
    });

    it('should handle empty extractions', () => {
      const pack = builder.buildPack('fashion', 'delhi', []);

      expect(pack.packData.painPoints.length).toBe(0);
      expect(pack.packData.desires.length).toBe(0);
      expect(pack.sourcesCount).toBe(0);
    });

    it('should deduplicate pain points from same content', () => {
      const extractions: CISEExtraction[] = [
        createMockExtraction('pain_point', { text: 'Battery drains fast', sentiment: -0.7 }, 'src1'),
        createMockExtraction('pain_point', { text: 'Battery drains fast', sentiment: -0.6 }, 'src2'),
        createMockExtraction('pain_point', { text: 'Battery drains fast', sentiment: -0.8 }, 'src3'),
      ];

      const pack = builder.buildPack('consumer_electronics', 'india', extractions);

      expect(pack.packData.painPoints.length).toBe(1);
      expect(pack.packData.painPoints[0]?.frequency).toBe(3);
    });

    it('should set expiration date 30 days from build', () => {
      const pack = builder.buildPack('retail', 'bangalore', []);

      const builtAt = new Date(pack.builtAt);
      const expiresAt = new Date(pack.expiresAt!);
      const diffDays = Math.round((expiresAt.getTime() - builtAt.getTime()) / (1000 * 60 * 60 * 24));

      expect(diffDays).toBe(30);
    });
  });

  describe('CISEPackData structure validation', () => {
    it('should have painPoints with correct structure', () => {
      const extractions: CISEExtraction[] = [
        createMockExtraction('pain_point', { text: 'Issue text', sentiment: -0.5 }, 'src1', 0.9),
      ];

      const pack = builder.buildPack('tech', 'india', extractions);
      const painPoint = pack.packData.painPoints[0];

      expect(painPoint).toHaveProperty('text');
      expect(painPoint).toHaveProperty('frequency');
      expect(painPoint).toHaveProperty('sentiment');
      expect(painPoint).toHaveProperty('sources');
      expect(Array.isArray(painPoint?.sources)).toBe(true);
    });

    it('should have languagePatterns with correct structure', () => {
      const extractions: CISEExtraction[] = [
        createMockExtraction('language_pattern', {
          pattern: 'value for money',
          example: 'This phone is value for money',
          context: 'purchase justification',
        }, 'src1'),
      ];

      const pack = builder.buildPack('tech', 'india', extractions);
      const pattern = pack.packData.languagePatterns[0];

      expect(pattern).toHaveProperty('pattern');
      expect(pattern).toHaveProperty('examples');
      expect(pattern).toHaveProperty('context');
      expect(Array.isArray(pattern?.examples)).toBe(true);
    });

    it('should have competitors with correct structure', () => {
      const extractions: CISEExtraction[] = [
        createMockExtraction('competitor_mention', {
          name: 'Apple',
          sentiment: 0.7,
          strength: 'Brand prestige',
          weakness: 'High price',
        }, 'src1'),
      ];

      const pack = builder.buildPack('tech', 'india', extractions);
      const competitor = pack.packData.competitors[0];

      expect(competitor).toHaveProperty('name');
      expect(competitor).toHaveProperty('sentiment');
      expect(competitor).toHaveProperty('mentions');
      expect(competitor).toHaveProperty('strengths');
      expect(competitor).toHaveProperty('weaknesses');
    });
  });
});
