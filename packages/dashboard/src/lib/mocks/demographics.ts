/**
 * Mock data for Demographics page
 * Move to real API calls when backend is ready
 */

import type { PopulationWeightMatrix, PopulationWeightEntry } from '../api';

export const MOCK_POPULATION_WEIGHTS: PopulationWeightMatrix = {
  category: 'health_supplements',
  geo: 'pan_india',
  entries: [
    { nccs: 'A1', weight: 0.01, urbanRuralRatio: 0.95, digitalAccess: 0.98, spendingPower: 125000 },
    { nccs: 'A2', weight: 0.04, urbanRuralRatio: 0.88, digitalAccess: 0.95, spendingPower: 75000 },
    { nccs: 'A3', weight: 0.06, urbanRuralRatio: 0.82, digitalAccess: 0.92, spendingPower: 45000 },
    { nccs: 'B1', weight: 0.10, urbanRuralRatio: 0.72, digitalAccess: 0.85, spendingPower: 28000 },
    { nccs: 'B2', weight: 0.15, urbanRuralRatio: 0.65, digitalAccess: 0.78, spendingPower: 18000 },
    { nccs: 'C1', weight: 0.12, urbanRuralRatio: 0.55, digitalAccess: 0.68, spendingPower: 12000 },
    { nccs: 'C2', weight: 0.14, urbanRuralRatio: 0.48, digitalAccess: 0.58, spendingPower: 8500 },
    { nccs: 'D', weight: 0.13, urbanRuralRatio: 0.38, digitalAccess: 0.45, spendingPower: 5500 },
    { nccs: 'E1', weight: 0.12, urbanRuralRatio: 0.32, digitalAccess: 0.35, spendingPower: 6500 },
    { nccs: 'E2', weight: 0.13, urbanRuralRatio: 0.25, digitalAccess: 0.22, spendingPower: 3500 },
  ] as PopulationWeightEntry[],
  biasCorrections: [
    { segment: 'Urban Youth 18-24', reason: 'Over-representation in digital panels', multiplier: 0.85 },
    { segment: 'Rural 45+', reason: 'Under-representation in online surveys', multiplier: 1.35 },
    { segment: 'Metro Women 25-34', reason: 'Platform-specific skew correction', multiplier: 0.92 },
  ],
  computedAt: '2025-03-01T00:00:00Z',
};
