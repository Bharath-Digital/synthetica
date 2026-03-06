import type {
  DemographicHCES,
  DemographicTelecom,
  DemographicRBIConfidence,
} from '@synthetica/shared';
import { NCCS_CLASSES, type NCCSClass } from '@synthetica/shared';

/**
 * Weight entry for a specific NCCS segment within a category+geo
 */
export interface WeightEntry {
  /** NCCS class (A1, A2, B1, etc.) */
  nccs: NCCSClass;
  /** Population weight (0-1), all weights sum to 1.0 */
  weight: number;
  /** Ratio of urban to rural (0 = all rural, 1 = all urban) */
  urbanRuralRatio: number;
  /** Digital access level (0-1, based on internet penetration & 5G) */
  digitalAccess: number;
  /** Spending power index (0-1, normalized from HCES data) */
  spendingPower: number;
}

/**
 * Complete weight matrix for a category+geo combination
 */
export interface WeightMatrix {
  category: string;
  geo: string;
  entries: WeightEntry[];
  biasCorrections: BiasCorrection[];
  computedAt: string;
}

/**
 * Bias correction applied to underrepresented segments
 */
export interface BiasCorrection {
  segment: string;
  reason: string;
  multiplier: number;
}

/**
 * Input data required for weight calculation
 */
export interface WeightInputData {
  hcesData: DemographicHCES[];
  telecomData: DemographicTelecom[];
  rbiData: DemographicRBIConfidence[];
}

/**
 * Underrepresented segment identifiers for bias correction
 */
const UNDERREPRESENTED_SEGMENTS = {
  /** Tier 3 and smaller towns */
  tier3Rural: ['E1', 'E2', 'D', 'C2'] as NCCSClass[],
  /** Age 45+ typically underrepresented in digital surveys */
  ageOver45Factor: 1.15,
  /** Non-English speakers */
  nonEnglishFactor: 1.2,
  /** Rural digital users */
  ruralDigitalFactor: 1.25,
} as const;

/**
 * Default weights when demographic data is unavailable
 */
const DEFAULT_NCCS_WEIGHTS: Record<NCCSClass, number> = {
  A1: 0.01,
  A2: 0.04,
  A3: 0.06,
  B1: 0.10,
  B2: 0.15,
  C1: 0.12,
  C2: 0.14,
  D: 0.13,
  E1: 0.12,
  E2: 0.13,
};

/**
 * PopulationWeightCalculator computes demographic weights for persona generation.
 * Uses HCES, TRAI, and RBI data to create representative weight matrices.
 */
export class PopulationWeightCalculator {
  /**
   * Calculate complete weight matrix for a category+geo combination
   * @param category - Product category (e.g., 'consumer_electronics')
   * @param geo - Geographic region (state or metro)
   * @param inputData - HCES, telecom, and RBI demographic data
   * @returns WeightMatrix with entries for each NCCS class
   */
  calculateWeights(
    category: string,
    geo: string,
    inputData: WeightInputData
  ): WeightMatrix {
    const { hcesData, telecomData, rbiData } = inputData;

    // Calculate base weights from HCES data
    const baseWeights = this.calculateBaseWeights(hcesData, category, geo);

    // Calculate urban/rural ratios
    const urbanRuralRatios = this.calculateUrbanRuralRatios(hcesData, telecomData, geo);

    // Calculate digital access levels
    const digitalAccessLevels = this.calculateDigitalAccess(telecomData, geo);

    // Calculate spending power indices
    const spendingPowerIndices = this.calculateSpendingPower(hcesData, rbiData, category, geo);

    // Build entries with bias corrections
    const biasCorrections = this.calculateBiasCorrections(baseWeights, geo);
    const correctedWeights = this.applyBiasCorrections(baseWeights, biasCorrections);

    // Normalize weights to sum to 1.0
    const normalizedWeights = this.normalizeWeights(correctedWeights);

    const entries: WeightEntry[] = NCCS_CLASSES.map((nccs) => ({
      nccs,
      weight: normalizedWeights[nccs] ?? DEFAULT_NCCS_WEIGHTS[nccs],
      urbanRuralRatio: urbanRuralRatios[nccs] ?? 0.5,
      digitalAccess: digitalAccessLevels[nccs] ?? 0.3,
      spendingPower: spendingPowerIndices[nccs] ?? 0.5,
    }));

    return {
      category,
      geo,
      entries,
      biasCorrections,
      computedAt: new Date().toISOString(),
    };
  }

  /**
   * Calculate base weights from HCES household percentage data
   */
  private calculateBaseWeights(
    hcesData: DemographicHCES[],
    category: string,
    geo: string
  ): Record<NCCSClass, number> {
    const weights: Record<NCCSClass, number> = { ...DEFAULT_NCCS_WEIGHTS };

    // Filter relevant HCES data for this category and geo
    const relevantData = hcesData.filter(
      (d) => d.category === category && this.matchesGeo(d.state, geo)
    );

    if (relevantData.length === 0) {
      return weights;
    }

    // Aggregate household percentages by NCCS class
    const nccsTotals = new Map<NCCSClass, { totalPct: number; count: number }>();

    for (const entry of relevantData) {
      const nccs = entry.nccs as NCCSClass;
      if (!NCCS_CLASSES.includes(nccs)) continue;

      const existing = nccsTotals.get(nccs) ?? { totalPct: 0, count: 0 };
      existing.totalPct += entry.householdPct;
      existing.count += 1;
      nccsTotals.set(nccs, existing);
    }

    // Calculate average weights
    for (const [nccs, { totalPct, count }] of nccsTotals) {
      if (count > 0) {
        weights[nccs] = totalPct / count / 100; // Convert percentage to 0-1
      }
    }

    return weights;
  }

  /**
   * Calculate urban/rural ratios from HCES and telecom data
   */
  private calculateUrbanRuralRatios(
    hcesData: DemographicHCES[],
    telecomData: DemographicTelecom[],
    geo: string
  ): Record<NCCSClass, number> {
    const ratios: Record<NCCSClass, number> = {} as Record<NCCSClass, number>;

    // Get urban/rural split from HCES
    const geoData = hcesData.filter((d) => this.matchesGeo(d.state, geo));

    const nccsSplits = new Map<NCCSClass, { urban: number; rural: number }>();

    for (const entry of geoData) {
      const nccs = entry.nccs as NCCSClass;
      if (!NCCS_CLASSES.includes(nccs)) continue;

      const existing = nccsSplits.get(nccs) ?? { urban: 0, rural: 0 };
      if (entry.ruralUrban === 'urban') {
        existing.urban += entry.householdPct;
      } else {
        existing.rural += entry.householdPct;
      }
      nccsSplits.set(nccs, existing);
    }

    // Adjust based on telecom internet penetration
    const telecomGeoData = telecomData.filter((d) =>
      this.matchesTelecomCircle(d.telecomCircle, geo)
    );
    const avgUrbanInternet = this.calculateAvgInternetPenetration(telecomGeoData, 'urban');
    const avgRuralInternet = this.calculateAvgInternetPenetration(telecomGeoData, 'rural');
    const internetBias = avgUrbanInternet > 0 ? avgUrbanInternet / (avgUrbanInternet + avgRuralInternet) : 0.6;

    for (const nccs of NCCS_CLASSES) {
      const split = nccsSplits.get(nccs);
      if (split && (split.urban + split.rural) > 0) {
        const baseRatio = split.urban / (split.urban + split.rural);
        // Blend with internet penetration bias
        ratios[nccs] = baseRatio * 0.7 + internetBias * 0.3;
      } else {
        // Default ratios based on NCCS class characteristics
        ratios[nccs] = this.getDefaultUrbanRatio(nccs);
      }
    }

    return ratios;
  }

  /**
   * Calculate digital access levels from TRAI telecom data
   */
  private calculateDigitalAccess(
    telecomData: DemographicTelecom[],
    geo: string
  ): Record<NCCSClass, number> {
    const access: Record<NCCSClass, number> = {} as Record<NCCSClass, number>;

    const geoTelecom = telecomData.filter((d) =>
      this.matchesTelecomCircle(d.telecomCircle, geo)
    );

    if (geoTelecom.length === 0) {
      // Use defaults based on NCCS class
      for (const nccs of NCCS_CLASSES) {
        access[nccs] = this.getDefaultDigitalAccess(nccs);
      }
      return access;
    }

    // Calculate overall digital metrics for the geo
    const avgWirelessPct = geoTelecom.reduce((sum, d) => sum + d.wirelessPct, 0) / geoTelecom.length;
    const avg5GPct = geoTelecom.reduce((sum, d) => sum + d.fiveGPct, 0) / geoTelecom.length;
    const avgDataGb = geoTelecom.reduce((sum, d) => sum + d.avgDataGb, 0) / geoTelecom.length;

    // Composite digital score (normalize to 0-1)
    const baseDigitalScore = (
      (avgWirelessPct / 100) * 0.3 +
      (avg5GPct / 100) * 0.3 +
      Math.min(avgDataGb / 20, 1) * 0.4 // Cap at 20GB for normalization
    );

    // Distribute across NCCS classes with gradient
    for (const nccs of NCCS_CLASSES) {
      const classMultiplier = this.getDigitalAccessMultiplier(nccs);
      access[nccs] = Math.min(baseDigitalScore * classMultiplier, 1);
    }

    return access;
  }

  /**
   * Calculate spending power indices from HCES and RBI confidence data
   */
  private calculateSpendingPower(
    hcesData: DemographicHCES[],
    rbiData: DemographicRBIConfidence[],
    category: string,
    geo: string
  ): Record<NCCSClass, number> {
    const power: Record<NCCSClass, number> = {} as Record<NCCSClass, number>;

    // Get category spending from HCES
    const categoryData = hcesData.filter(
      (d) => d.category === category && this.matchesGeo(d.state, geo)
    );

    const spendByNccs = new Map<NCCSClass, number[]>();
    for (const entry of categoryData) {
      const nccs = entry.nccs as NCCSClass;
      if (!NCCS_CLASSES.includes(nccs)) continue;

      const existing = spendByNccs.get(nccs) ?? [];
      existing.push(entry.avgMonthlySpend);
      spendByNccs.set(nccs, existing);
    }

    // Find max spend for normalization
    let maxSpend = 0;
    for (const [, spends] of spendByNccs) {
      const avgSpend = spends.reduce((a, b) => a + b, 0) / spends.length;
      if (avgSpend > maxSpend) maxSpend = avgSpend;
    }

    // Get consumer confidence adjustment from RBI
    const confidenceAdjustment = this.calculateConfidenceAdjustment(rbiData);

    for (const nccs of NCCS_CLASSES) {
      const spends = spendByNccs.get(nccs);
      if (spends && spends.length > 0 && maxSpend > 0) {
        const avgSpend = spends.reduce((a, b) => a + b, 0) / spends.length;
        const normalizedSpend = avgSpend / maxSpend;
        power[nccs] = Math.min(normalizedSpend * confidenceAdjustment, 1);
      } else {
        power[nccs] = this.getDefaultSpendingPower(nccs);
      }
    }

    return power;
  }

  /**
   * Calculate bias corrections for underrepresented segments
   */
  private calculateBiasCorrections(
    weights: Record<NCCSClass, number>,
    geo: string
  ): BiasCorrection[] {
    const corrections: BiasCorrection[] = [];

    // Check if rural/Tier 3 segments are underrepresented
    const tier3Total = UNDERREPRESENTED_SEGMENTS.tier3Rural.reduce(
      (sum, nccs) => sum + (weights[nccs] ?? 0),
      0
    );

    if (tier3Total < 0.35) {
      corrections.push({
        segment: 'tier3_rural',
        reason: 'Tier 3 cities and rural areas underrepresented in source data',
        multiplier: UNDERREPRESENTED_SEGMENTS.ruralDigitalFactor,
      });
    }

    // Check for metro bias
    const isMetro = this.isMetroGeo(geo);
    if (!isMetro) {
      corrections.push({
        segment: 'non_metro',
        reason: 'Non-metro regions typically undersampled in digital surveys',
        multiplier: 1.1,
      });
    }

    // Add age 45+ correction (always applied as online data skews young)
    corrections.push({
      segment: 'age_45_plus',
      reason: 'Age 45+ consumers underrepresented in online consumer voice data',
      multiplier: UNDERREPRESENTED_SEGMENTS.ageOver45Factor,
    });

    // Add non-English correction
    corrections.push({
      segment: 'non_english',
      reason: 'Non-English speaking consumers underrepresented',
      multiplier: UNDERREPRESENTED_SEGMENTS.nonEnglishFactor,
    });

    return corrections;
  }

  /**
   * Apply bias corrections to weights
   */
  private applyBiasCorrections(
    weights: Record<NCCSClass, number>,
    corrections: BiasCorrection[]
  ): Record<NCCSClass, number> {
    const corrected = { ...weights };

    for (const correction of corrections) {
      if (correction.segment === 'tier3_rural') {
        for (const nccs of UNDERREPRESENTED_SEGMENTS.tier3Rural) {
          corrected[nccs] = (corrected[nccs] ?? 0) * correction.multiplier;
        }
      }
      // Other corrections applied at persona generation time
    }

    return corrected;
  }

  /**
   * Normalize weights to sum to 1.0
   */
  private normalizeWeights(weights: Record<NCCSClass, number>): Record<NCCSClass, number> {
    const total = Object.values(weights).reduce((sum, w) => sum + w, 0);
    if (total === 0) return { ...DEFAULT_NCCS_WEIGHTS };

    const normalized: Record<NCCSClass, number> = {} as Record<NCCSClass, number>;
    for (const nccs of NCCS_CLASSES) {
      normalized[nccs] = (weights[nccs] ?? 0) / total;
    }
    return normalized;
  }

  /**
   * Check if state matches the target geo
   */
  private matchesGeo(state: string, geo: string): boolean {
    const normalizedState = state.toLowerCase().replace(/\s+/g, '_');
    const normalizedGeo = geo.toLowerCase().replace(/\s+/g, '_');
    return normalizedState === normalizedGeo || normalizedState.includes(normalizedGeo);
  }

  /**
   * Check if telecom circle matches the target geo
   */
  private matchesTelecomCircle(circle: string, geo: string): boolean {
    const normalizedCircle = circle.toLowerCase().replace(/\s+/g, '_');
    const normalizedGeo = geo.toLowerCase().replace(/\s+/g, '_');
    return normalizedCircle === normalizedGeo || normalizedCircle.includes(normalizedGeo);
  }

  /**
   * Calculate average internet penetration for a given area type
   */
  private calculateAvgInternetPenetration(
    telecomData: DemographicTelecom[],
    ruralUrban: 'rural' | 'urban'
  ): number {
    const filtered = telecomData.filter((d) => d.ruralUrban === ruralUrban);
    if (filtered.length === 0) return ruralUrban === 'urban' ? 0.6 : 0.3;

    const totalSubscribers = filtered.reduce((sum, d) => sum + d.internetSubscribers, 0);
    return Math.min(totalSubscribers / 10000000, 1); // Normalize to millions
  }

  /**
   * Calculate confidence adjustment from RBI CCI data
   */
  private calculateConfidenceAdjustment(rbiData: DemographicRBIConfidence[]): number {
    if (rbiData.length === 0) return 1.0;

    // Use most recent data
    const sorted = [...rbiData].sort(
      (a, b) => new Date(b.surveyDate).getTime() - new Date(a.surveyDate).getTime()
    );
    const latest = sorted[0]!;

    // Normalize CCI (typically 80-120 range) to adjustment factor (0.8-1.2)
    const cci = latest.currentPerceptionIndex;
    const adjustment = 0.8 + (cci - 80) / 200;
    return Math.max(0.7, Math.min(1.3, adjustment));
  }

  /**
   * Get default urban ratio based on NCCS class
   */
  private getDefaultUrbanRatio(nccs: NCCSClass): number {
    const defaults: Record<NCCSClass, number> = {
      A1: 0.95,
      A2: 0.90,
      A3: 0.85,
      B1: 0.75,
      B2: 0.65,
      C1: 0.60,
      C2: 0.50,
      D: 0.45,
      E1: 0.20,
      E2: 0.10,
    };
    return defaults[nccs];
  }

  /**
   * Get default digital access based on NCCS class
   */
  private getDefaultDigitalAccess(nccs: NCCSClass): number {
    const defaults: Record<NCCSClass, number> = {
      A1: 0.98,
      A2: 0.95,
      A3: 0.90,
      B1: 0.80,
      B2: 0.70,
      C1: 0.60,
      C2: 0.50,
      D: 0.40,
      E1: 0.35,
      E2: 0.25,
    };
    return defaults[nccs];
  }

  /**
   * Get digital access multiplier based on NCCS class
   */
  private getDigitalAccessMultiplier(nccs: NCCSClass): number {
    const multipliers: Record<NCCSClass, number> = {
      A1: 1.2,
      A2: 1.15,
      A3: 1.1,
      B1: 1.0,
      B2: 0.95,
      C1: 0.85,
      C2: 0.75,
      D: 0.65,
      E1: 0.55,
      E2: 0.45,
    };
    return multipliers[nccs];
  }

  /**
   * Get default spending power based on NCCS class
   */
  private getDefaultSpendingPower(nccs: NCCSClass): number {
    const defaults: Record<NCCSClass, number> = {
      A1: 1.0,
      A2: 0.85,
      A3: 0.70,
      B1: 0.55,
      B2: 0.45,
      C1: 0.35,
      C2: 0.28,
      D: 0.20,
      E1: 0.15,
      E2: 0.10,
    };
    return defaults[nccs];
  }

  /**
   * Check if geo is a metro city
   */
  private isMetroGeo(geo: string): boolean {
    const metros = ['mumbai', 'delhi', 'bangalore', 'hyderabad', 'chennai', 'kolkata', 'pune', 'ahmedabad'];
    return metros.includes(geo.toLowerCase().replace(/\s+/g, '_'));
  }
}
