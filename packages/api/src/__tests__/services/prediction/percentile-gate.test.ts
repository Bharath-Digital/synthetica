import { describe, it, expect } from 'vitest';
import {
  PercentileGate,
  gateByPercentile,
  calculatePredictionStatistics,
} from '../../../services/prediction/percentile-gate.js';
import type { ConceptPrediction } from '../../../services/prediction/concept-predictor.js';

function createMockPrediction(compositeScore: number): ConceptPrediction {
  return {
    cellId: `cell_${Math.random().toString(36).substring(2)}`,
    cps: compositeScore,
    eps: compositeScore,
    compositeScore,
    percentileRank: 0,
    juryVerdicts: [],
    confidence: 0.8,
    recommendation: 'produce',
    spearmanReadiness: 0.7,
    consensusReason: 'Test consensus',
    dissent: [],
  };
}

describe('PercentileGate', () => {
  describe('40/30/30 split', () => {
    it('should split 10 predictions correctly: 4 produce, 3 revise, 3 kill', () => {
      const predictions = Array.from({ length: 10 }, (_, i) =>
        createMockPrediction((i + 1) * 10) // 10, 20, 30... 100
      );

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.produce.length).toBe(4);
      expect(result.revise.length).toBe(3);
      expect(result.kill.length).toBe(3);
    });

    it('should put highest scores in produce', () => {
      const predictions = [
        createMockPrediction(90),
        createMockPrediction(80),
        createMockPrediction(70),
        createMockPrediction(60),
        createMockPrediction(50),
        createMockPrediction(40),
        createMockPrediction(30),
        createMockPrediction(20),
        createMockPrediction(10),
        createMockPrediction(5),
      ];

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      const produceScores = result.produce.map(p => p.compositeScore);
      const killScores = result.kill.map(p => p.compositeScore);

      expect(Math.min(...produceScores)).toBeGreaterThan(Math.max(...killScores));
    });

    it('should apply correct recommendations to each category', () => {
      const predictions = Array.from({ length: 10 }, (_, i) =>
        createMockPrediction((i + 1) * 10)
      );

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      result.produce.forEach(p => expect(p.recommendation).toBe('produce'));
      result.revise.forEach(p => expect(p.recommendation).toBe('revise'));
      result.kill.forEach(p => expect(p.recommendation).toBe('kill'));
    });

    it('should handle custom thresholds', () => {
      const predictions = Array.from({ length: 10 }, (_, i) =>
        createMockPrediction((i + 1) * 10)
      );

      const gate = new PercentileGate({ producePercentile: 70, revisePercentile: 40 });
      const result = gate.gate(predictions);

      expect(result.produce.length).toBe(3);
      expect(result.revise.length).toBe(3);
      expect(result.kill.length).toBe(4);
    });

    it('should throw error for invalid thresholds', () => {
      expect(() => new PercentileGate({ producePercentile: 30, revisePercentile: 60 }))
        .toThrow('producePercentile must be greater than revisePercentile');

      expect(() => new PercentileGate({ producePercentile: 110, revisePercentile: 30 }))
        .toThrow('Percentile thresholds must be between 0 and 100');
    });
  });

  describe('various distributions', () => {
    it('should handle normal distribution', () => {
      const normalScores = [45, 50, 52, 55, 58, 60, 62, 65, 70, 75];
      const predictions = normalScores.map(s => createMockPrediction(s));

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.produce.length + result.revise.length + result.kill.length).toBe(10);
    });

    it('should handle skewed distribution (high scores)', () => {
      const skewedHigh = [75, 80, 82, 85, 88, 90, 92, 95, 97, 99];
      const predictions = skewedHigh.map(s => createMockPrediction(s));

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.mean).toBeGreaterThan(80);
      expect(result.produce.length).toBe(4);
    });

    it('should handle skewed distribution (low scores)', () => {
      const skewedLow = [5, 8, 10, 12, 15, 18, 20, 22, 25, 30];
      const predictions = skewedLow.map(s => createMockPrediction(s));

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.mean).toBeLessThan(20);
      expect(result.kill.length).toBe(3);
    });

    it('should handle all same score', () => {
      const predictions = Array.from({ length: 10 }, () =>
        createMockPrediction(50)
      );

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.stdDev).toBe(0);
      expect(result.produce.length + result.revise.length + result.kill.length).toBe(10);
    });

    it('should handle bimodal distribution', () => {
      const bimodal = [10, 10, 10, 10, 10, 90, 90, 90, 90, 90];
      const predictions = bimodal.map(s => createMockPrediction(s));

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.mean).toBe(50);
      expect(result.produce.length).toBe(4);
      expect(result.kill.length).toBe(3);
    });
  });

  describe('edge cases', () => {
    it('should handle empty array', () => {
      const gate = new PercentileGate();
      const result = gate.gate([]);

      expect(result.produce.length).toBe(0);
      expect(result.revise.length).toBe(0);
      expect(result.kill.length).toBe(0);
      expect(result.statistics.count).toBe(0);
    });

    it('should handle single prediction', () => {
      const predictions = [createMockPrediction(75)];

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.produce.length + result.revise.length + result.kill.length).toBe(1);
      expect(result.statistics.count).toBe(1);
    });

    it('should handle two predictions', () => {
      const predictions = [
        createMockPrediction(90),
        createMockPrediction(30),
      ];

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.produce.length + result.revise.length + result.kill.length).toBe(2);
    });

    it('should handle large number of predictions', () => {
      const predictions = Array.from({ length: 1000 }, () =>
        createMockPrediction(Math.random() * 100)
      );

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.produce.length).toBeCloseTo(400, -1);
      expect(result.revise.length).toBeCloseTo(300, -1);
      expect(result.kill.length).toBeCloseTo(300, -1);
    });

    it('should handle extreme scores (0 and 100)', () => {
      const predictions = [
        createMockPrediction(0),
        createMockPrediction(100),
        createMockPrediction(50),
      ];

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.min).toBe(0);
      expect(result.statistics.max).toBe(100);
    });
  });

  describe('statistics', () => {
    it('should calculate mean correctly', () => {
      const predictions = [
        createMockPrediction(20),
        createMockPrediction(40),
        createMockPrediction(60),
        createMockPrediction(80),
      ];

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.mean).toBe(50);
    });

    it('should calculate median correctly for odd count', () => {
      const predictions = [
        createMockPrediction(10),
        createMockPrediction(20),
        createMockPrediction(30),
        createMockPrediction(40),
        createMockPrediction(50),
      ];

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.median).toBe(30);
    });

    it('should calculate median correctly for even count', () => {
      const predictions = [
        createMockPrediction(10),
        createMockPrediction(20),
        createMockPrediction(30),
        createMockPrediction(40),
      ];

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.median).toBe(25);
    });

    it('should build histogram with 10 buckets', () => {
      const predictions = Array.from({ length: 100 }, (_, i) =>
        createMockPrediction(i + 1)
      );

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.histogram.length).toBe(10);
      expect(result.statistics.histogram[0]?.min).toBe(0);
      expect(result.statistics.histogram[9]?.max).toBe(100);
    });

    it('should include category distribution percentages', () => {
      const predictions = Array.from({ length: 10 }, (_, i) =>
        createMockPrediction((i + 1) * 10)
      );

      const gate = new PercentileGate();
      const result = gate.gate(predictions);

      expect(result.statistics.categoryDistribution.produce).toBe(40);
      expect(result.statistics.categoryDistribution.revise).toBe(30);
      expect(result.statistics.categoryDistribution.kill).toBe(30);
    });
  });

  describe('helper functions', () => {
    it('gateByPercentile should work with default thresholds', () => {
      const predictions = Array.from({ length: 10 }, (_, i) =>
        createMockPrediction((i + 1) * 10)
      );

      const result = gateByPercentile(predictions);

      expect(result.produce.length).toBe(4);
      expect(result.revise.length).toBe(3);
      expect(result.kill.length).toBe(3);
    });

    it('gateByPercentile should work with custom thresholds', () => {
      const predictions = Array.from({ length: 10 }, (_, i) =>
        createMockPrediction((i + 1) * 10)
      );

      const result = gateByPercentile(predictions, { producePercentile: 80 });

      expect(result.produce.length).toBe(2);
    });

    it('calculatePredictionStatistics should return only statistics', () => {
      const predictions = Array.from({ length: 10 }, (_, i) =>
        createMockPrediction((i + 1) * 10)
      );

      const stats = calculatePredictionStatistics(predictions);

      expect(stats).toHaveProperty('count');
      expect(stats).toHaveProperty('mean');
      expect(stats).toHaveProperty('median');
      expect(stats).toHaveProperty('stdDev');
      expect(stats.count).toBe(10);
    });
  });
});
