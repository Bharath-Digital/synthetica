import { describe, it, expect } from 'vitest';
import { AccuracyTracker } from '../../../services/shadow/accuracy-tracker.js';
import type { ShadowPrediction } from '../../../services/shadow/retroactive-predictor.js';

function createMockShadowPrediction(
  compositeScore: number,
  actualCTR: number,
  actualConversionRate: number,
  actualROAS: number,
  overrides: Partial<ShadowPrediction> = {}
): ShadowPrediction {
  return {
    id: `shp_${Math.random().toString(36).substring(2)}`,
    sessionId: 'shadow_test',
    ingestedCampaignId: `camp_${Math.random().toString(36).substring(2)}`,
    angle: 'Test angle',
    format: 'static_image',
    personaType: 'young_professional',
    stage: 'awareness',
    score: compositeScore,
    compositeScore,
    cps: compositeScore,
    eps: compositeScore,
    percentileRank: 50,
    juryConsensus: 0.7,
    juryDetails: { votes: [], consensusReason: 'Test', dissent: [] },
    juryVerdicts: [],
    consensusReason: 'Test consensus',
    dissent: [],
    briefCard: null,
    actualCTR,
    actualConversionRate,
    actualROAS,
    predictionError: {
      ctrError: 0.01,
      conversionRateError: 0.02,
      roasError: 0.5,
      compositeError: 0.1,
      direction: 'accurate',
    },
    rank: 1,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('AccuracyTracker', () => {
  describe('Spearman ρ calculation', () => {
    it('should return ρ=1 for perfect positive correlation', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(90, 0.045, 0.09, 9),
        createMockShadowPrediction(80, 0.040, 0.08, 8),
        createMockShadowPrediction(70, 0.035, 0.07, 7),
        createMockShadowPrediction(60, 0.030, 0.06, 6),
        createMockShadowPrediction(50, 0.025, 0.05, 5),
      ];

      const report = tracker.track(predictions);

      expect(report.spearmanRho).toBeCloseTo(1, 1);
    });

    it('should return ρ=-1 for perfect inverse correlation', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(90, 0.010, 0.02, 1),
        createMockShadowPrediction(80, 0.020, 0.04, 2),
        createMockShadowPrediction(70, 0.030, 0.06, 3),
        createMockShadowPrediction(60, 0.040, 0.08, 4),
        createMockShadowPrediction(50, 0.050, 0.10, 5),
      ];

      const report = tracker.track(predictions);

      expect(report.spearmanRho).toBeCloseTo(-1, 1);
    });

    it('should return ρ≈0 for no correlation', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(90, 0.020, 0.04, 4),
        createMockShadowPrediction(80, 0.050, 0.10, 5),
        createMockShadowPrediction(70, 0.010, 0.02, 1),
        createMockShadowPrediction(60, 0.045, 0.09, 9),
        createMockShadowPrediction(50, 0.030, 0.06, 3),
      ];

      const report = tracker.track(predictions);

      expect(Math.abs(report.spearmanRho)).toBeLessThan(0.5);
    });

    it('should handle ties in predicted scores', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(80, 0.040, 0.08, 8),
        createMockShadowPrediction(80, 0.035, 0.07, 7),
        createMockShadowPrediction(60, 0.030, 0.06, 6),
        createMockShadowPrediction(60, 0.025, 0.05, 5),
        createMockShadowPrediction(40, 0.020, 0.04, 4),
      ];

      const report = tracker.track(predictions);

      expect(report.spearmanRho).toBeDefined();
      expect(report.spearmanRho).toBeGreaterThanOrEqual(-1);
      expect(report.spearmanRho).toBeLessThanOrEqual(1);
    });

    it('should handle ties in actual performance', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(90, 0.030, 0.06, 6),
        createMockShadowPrediction(80, 0.030, 0.06, 6),
        createMockShadowPrediction(70, 0.020, 0.04, 4),
        createMockShadowPrediction(60, 0.020, 0.04, 4),
        createMockShadowPrediction(50, 0.010, 0.02, 2),
      ];

      const report = tracker.track(predictions);

      expect(report.spearmanRho).toBeDefined();
    });
  });

  describe('realistic shadow prediction data', () => {
    it('should produce a valid accuracy report', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(85, 0.038, 0.075, 6.5),
        createMockShadowPrediction(78, 0.032, 0.068, 5.8),
        createMockShadowPrediction(72, 0.029, 0.055, 4.2),
        createMockShadowPrediction(65, 0.025, 0.048, 3.9),
        createMockShadowPrediction(58, 0.022, 0.042, 3.5),
        createMockShadowPrediction(52, 0.018, 0.035, 2.8),
        createMockShadowPrediction(45, 0.015, 0.028, 2.2),
        createMockShadowPrediction(38, 0.012, 0.022, 1.8),
      ];

      const report = tracker.track(predictions);

      expect(report.sampleSize).toBe(8);
      expect(report.spearmanRho).toBeGreaterThan(0.5);
      expect(report.mae).toBeDefined();
      expect(report.percentileAccuracy).toBeDefined();
      expect(report.generatedAt).toBeDefined();
    });

    it('should calculate target achievement correctly', () => {
      const tracker = new AccuracyTracker();

      const highCorrelationPredictions: ShadowPrediction[] = [
        createMockShadowPrediction(90, 0.045, 0.09, 9),
        createMockShadowPrediction(80, 0.040, 0.08, 8),
        createMockShadowPrediction(70, 0.035, 0.07, 7),
        createMockShadowPrediction(60, 0.030, 0.06, 6),
        createMockShadowPrediction(50, 0.025, 0.05, 5),
      ];

      const report = tracker.track(highCorrelationPredictions);

      expect(report.meetsLaunchTarget).toBe(true);
      expect(report.meets90DayTarget).toBe(true);
    });

    it('should handle predictions with various formats', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(85, 0.035, 0.07, 6, { format: 'video_15s' }),
        createMockShadowPrediction(75, 0.030, 0.06, 5, { format: 'carousel' }),
        createMockShadowPrediction(65, 0.025, 0.05, 4, { format: 'static_image' }),
        createMockShadowPrediction(55, 0.020, 0.04, 3, { format: 'story' }),
        createMockShadowPrediction(45, 0.015, 0.03, 2, { format: 'reel' }),
      ];

      const report = tracker.track(predictions);

      expect(report.breakdown.byFormat).toBeDefined();
      expect(Object.keys(report.breakdown.byFormat).length).toBeGreaterThan(0);
    });

    it('should break down accuracy by persona type', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(85, 0.035, 0.07, 6, { personaType: 'young_professional' }),
        createMockShadowPrediction(75, 0.030, 0.06, 5, { personaType: 'young_professional' }),
        createMockShadowPrediction(65, 0.025, 0.05, 4, { personaType: 'homemaker' }),
        createMockShadowPrediction(55, 0.020, 0.04, 3, { personaType: 'homemaker' }),
        createMockShadowPrediction(45, 0.015, 0.03, 2, { personaType: 'student' }),
      ];

      const report = tracker.track(predictions);

      expect(report.breakdown.byPersona).toBeDefined();
      expect(Object.keys(report.breakdown.byPersona).length).toBe(3);
    });
  });

  describe('edge cases', () => {
    it('should handle empty predictions array', () => {
      const tracker = new AccuracyTracker();
      const report = tracker.track([]);

      expect(report.sampleSize).toBe(0);
      expect(report.spearmanRho).toBe(0);
      expect(report.meetsLaunchTarget).toBe(false);
    });

    it('should handle single prediction', () => {
      const tracker = new AccuracyTracker();
      const predictions = [createMockShadowPrediction(75, 0.03, 0.06, 5)];

      const report = tracker.track(predictions);

      expect(report.sampleSize).toBe(1);
      expect(report.spearmanRho).toBe(0);
    });

    it('should handle two predictions', () => {
      const tracker = new AccuracyTracker();
      const predictions = [
        createMockShadowPrediction(90, 0.045, 0.09, 9),
        createMockShadiction(50, 0.025, 0.05, 5),
      ];

      const report = tracker.track(predictions);

      expect(report.sampleSize).toBe(2);
      expect(report.spearmanRho).toBeDefined();
    });

    it('should clamp ρ between -1 and 1', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = Array.from({ length: 10 }, (_, i) =>
        createMockShadowPrediction((i + 1) * 10, 0.01 * (i + 1), 0.02 * (i + 1), i + 1)
      );

      const report = tracker.track(predictions);

      expect(report.spearmanRho).toBeGreaterThanOrEqual(-1);
      expect(report.spearmanRho).toBeLessThanOrEqual(1);
    });

    it('should handle all same predicted scores', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(50, 0.040, 0.08, 8),
        createMockShadowPrediction(50, 0.030, 0.06, 6),
        createMockShadowPrediction(50, 0.020, 0.04, 4),
      ];

      const report = tracker.track(predictions);

      expect(report.spearmanRho).toBeDefined();
    });
  });

  describe('confidence interval', () => {
    it('should calculate 95% confidence interval', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = Array.from({ length: 20 }, (_, i) =>
        createMockShadowPrediction((i + 1) * 5, 0.002 * (i + 1), 0.004 * (i + 1), (i + 1) * 0.5)
      );

      const report = tracker.track(predictions);

      expect(report.confidence.level).toBe(0.95);
      expect(report.confidence.lower).toBeLessThan(report.spearmanRho);
      expect(report.confidence.upper).toBeGreaterThan(report.spearmanRho);
    });

    it('should have wider interval for smaller samples', () => {
      const tracker = new AccuracyTracker();

      const smallSample: ShadowPrediction[] = Array.from({ length: 5 }, (_, i) =>
        createMockShadowPrediction((i + 1) * 20, 0.01 * (i + 1), 0.02 * (i + 1), i + 1)
      );

      const largeSample: ShadowPrediction[] = Array.from({ length: 50 }, (_, i) =>
        createMockShadowPrediction((i + 1) * 2, 0.001 * (i + 1), 0.002 * (i + 1), (i + 1) * 0.2)
      );

      const smallReport = tracker.track(smallSample);
      const largeReport = tracker.track(largeSample);

      const smallWidth = smallReport.confidence.upper - smallReport.confidence.lower;
      const largeWidth = largeReport.confidence.upper - largeReport.confidence.lower;

      expect(smallWidth).toBeGreaterThan(largeWidth);
    });
  });

  describe('error distribution', () => {
    it('should calculate over/under prediction rates', () => {
      const tracker = new AccuracyTracker();

      const predictions: ShadowPrediction[] = [
        createMockShadowPrediction(80, 0.030, 0.06, 5, { predictionError: { ctrError: 0.01, conversionRateError: 0.02, roasError: 0.5, compositeError: 0.2, direction: 'over' } }),
        createMockShadowPrediction(70, 0.025, 0.05, 4, { predictionError: { ctrError: 0.01, conversionRateError: 0.02, roasError: 0.5, compositeError: 0.1, direction: 'under' } }),
        createMockShadowPrediction(60, 0.020, 0.04, 3, { predictionError: { ctrError: 0.005, conversionRateError: 0.01, roasError: 0.2, compositeError: 0.05, direction: 'accurate' } }),
      ];

      const report = tracker.track(predictions);

      expect(report.errorDistribution.overPredictionRate).toBeCloseTo(1/3, 1);
      expect(report.errorDistribution.underPredictionRate).toBeCloseTo(1/3, 1);
      expect(report.errorDistribution.accurateRate).toBeCloseTo(1/3, 1);
    });
  });

  describe('compareReports', () => {
    it('should detect improvement between reports', () => {
      const tracker = new AccuracyTracker();

      const previousReport = tracker.track([
        createMockShadowPrediction(80, 0.020, 0.04, 3),
        createMockShadowPrediction(60, 0.030, 0.06, 5),
        createMockShadowPrediction(40, 0.010, 0.02, 1),
      ]);

      const currentReport = tracker.track([
        createMockShadowPrediction(80, 0.038, 0.075, 7.5),
        createMockShadowPrediction(60, 0.028, 0.055, 5.5),
        createMockShadowPrediction(40, 0.018, 0.035, 3.5),
      ]);

      const comparison = tracker.compareReports(previousReport, currentReport);

      expect(comparison).toHaveProperty('rhoImprovement');
      expect(comparison).toHaveProperty('maeImprovement');
      expect(comparison).toHaveProperty('percentileImprovement');
      expect(comparison).toHaveProperty('improved');
    });
  });
});

function createMockShadiction(
  compositeScore: number,
  actualCTR: number,
  actualConversionRate: number,
  actualROAS: number
): ShadowPrediction {
  return createMockShadowPrediction(compositeScore, actualCTR, actualConversionRate, actualROAS);
}
