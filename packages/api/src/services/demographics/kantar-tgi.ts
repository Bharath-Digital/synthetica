/**
 * Kantar TGI (Target Group Index) Adapter
 * Parses TGI survey data for media consumption, brand awareness, and purchase behavior
 * For use when Kantar TGI India data license is purchased
 */

import type { PersonaDefinition, DemographicHCES } from '@synthetica/shared';
import { NCCS_CATEGORIES, type NCCSCategory, type IndianState } from './hces-parser.js';

// ============================================
// Types
// ============================================

/** SEC (Socio-Economic Classification) categories - Indian market standard */
export const SEC_CATEGORIES = ['A1', 'A2', 'B1', 'B2', 'C', 'D', 'E'] as const;
export type SECCategory = (typeof SEC_CATEGORIES)[number];

/** Supported Indian languages in TGI surveys */
export const TGI_LANGUAGES = [
  'english',
  'hindi',
  'tamil',
  'telugu',
  'kannada',
  'malayalam',
  'marathi',
  'bengali',
  'gujarati',
  'punjabi',
  'odia',
] as const;
export type TGILanguage = (typeof TGI_LANGUAGES)[number];

/** Media categories tracked by TGI */
export const MEDIA_CATEGORIES = [
  'television',
  'print',
  'radio',
  'digital',
  'outdoor',
  'cinema',
  'social_media',
  'ott_streaming',
  'podcasts',
  'gaming',
] as const;
export type MediaCategory = (typeof MEDIA_CATEGORIES)[number];

/** Lifestyle segment classifications */
export const LIFESTYLE_SEGMENTS = [
  'traditionalist',
  'aspirational_achiever',
  'urban_trendsetter',
  'value_seeker',
  'premium_indulger',
  'health_conscious',
  'family_focused',
  'tech_enthusiast',
  'eco_conscious',
  'status_driven',
] as const;
export type LifestyleSegment = (typeof LIFESTYLE_SEGMENTS)[number];

/** Raw TGI survey row structure */
export interface TGISurveyRow {
  respondentId: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  state: string;
  city: string;
  ruralUrban: 'rural' | 'urban' | 'semi_urban';
  sec: SECCategory;
  nccs: NCCSCategory;
  educationLevel: string;
  occupation: string;
  monthlyHouseholdIncome: number;
  language: TGILanguage;

  // Media consumption (hours per week)
  mediaConsumption: Record<MediaCategory, number>;

  // Brand awareness (0-100 scale)
  brandAwareness: Record<string, number>;
  brandUsage: Record<string, boolean>;
  brandPreference: Record<string, number>;

  // Purchase behavior
  purchaseFrequency: Record<string, number>; // times per month
  purchaseChannels: string[];
  purchaseTriggers: string[];
  purchaseBarriers: string[];

  // Lifestyle
  lifestyleStatements: Record<string, number>; // agreement score 1-5
  interests: string[];
  values: string[];

  // Attitudes
  attitudes: Record<string, number>; // agreement score 1-5

  // Survey metadata
  surveyDate: string;
  sampleWeight: number;
}

/** Parsed TGI dataset */
export interface TGIDataset {
  rows: TGISurveyRow[];
  metadata: {
    surveyWave: string;
    surveyPeriod: { start: string; end: string };
    totalRespondents: number;
    geoCoverage: string[];
    categoryFocus: string[];
  };
  parseErrors: string[];
}

/** Media consumption profile */
export interface MediaConsumptionProfile {
  category: MediaCategory;
  avgHoursPerWeek: number;
  reachPct: number; // % of target who consume this media
  heavyUsersPct: number; // % who are heavy users (>75th percentile)
  peakConsumptionTime: string;
  preferredPlatforms: Array<{ name: string; sharePct: number }>;
  contentPreferences: string[];
  deviceUsage: Record<string, number>;
  byDemographic: {
    byAge: Record<string, number>;
    byGender: Record<string, number>;
    bySEC: Record<SECCategory, number>;
    byRuralUrban: Record<string, number>;
  };
}

/** Brand awareness metrics */
export interface BrandAwarenessMap {
  category: string;
  brands: Array<{
    name: string;
    unaided_awareness: number; // % spontaneous mention
    aided_awareness: number; // % recognize when prompted
    ever_used: number; // % have used
    current_user: number; // % currently use
    most_often_used: number; // % use most often
    consideration: number; // % would consider
    preference: number; // % prefer over others
    nps: number; // Net Promoter Score
    sentiment: number; // -1 to 1
  }>;
  topOfMind: string;
  competitiveSet: string[];
  switchingPatterns: Array<{
    from: string;
    to: string;
    reasonPct: Record<string, number>;
  }>;
}

/** Purchase behavior profile */
export interface PurchaseBehaviorProfile {
  category: string;
  avgMonthlySpend: number;
  purchaseFrequency: number; // times per month
  avgTransactionValue: number;

  purchaseTriggers: Array<{ trigger: string; pct: number }>;
  purchaseBarriers: Array<{ barrier: string; pct: number }>;

  channelPreference: Array<{
    channel: string;
    pct: number;
    avgSpend: number;
  }>;

  decisionFactors: Array<{ factor: string; importanceScore: number }>;

  priceGuidance: {
    avgPrice: number;
    priceElasticity: number;
    premiumWillingnessPct: number;
    discountSensitivityPct: number;
  };

  seasonality: Array<{
    month: string;
    indexVsAvg: number;
  }>;

  byDemographic: {
    byAge: Record<string, PurchaseDemographicBreakdown>;
    bySEC: Record<SECCategory, PurchaseDemographicBreakdown>;
    byRuralUrban: Record<string, PurchaseDemographicBreakdown>;
  };
}

interface PurchaseDemographicBreakdown {
  avgSpend: number;
  frequency: number;
  topTriggers: string[];
  topChannels: string[];
}

/** Enriched persona with TGI data */
export interface EnrichedPersona extends PersonaDefinition {
  tgiEnrichment: {
    mediaDiet: MediaConsumptionProfile[];
    brandAffinity: Array<{ brand: string; affinity: number; usage: string }>;
    purchaseTriggers: Array<{ trigger: string; relevance: number }>;
    lifestyleSegments: Array<{ segment: LifestyleSegment; score: number }>;
    attitudeProfile: Record<string, number>;
    enrichedAt: string;
    tgiWave: string;
  };
}

// ============================================
// Kantar TGI Adapter
// ============================================

/**
 * Kantar TGI Adapter for parsing and analyzing TGI survey data
 */
export class KantarTGIAdapter {
  private datasets: Map<string, TGIDataset> = new Map();

  /**
   * Import survey data from file
   * @param filePath - Path to TGI data file (CSV or Excel)
   * @param format - File format
   * @returns Parsed TGI dataset
   */
  async importSurveyData(
    filePath: string,
    format: 'csv' | 'excel' = 'csv'
  ): Promise<TGIDataset> {
    // Read file content (would use fs in Node, File API in browser)
    const content = await this.readFile(filePath);

    let rows: TGISurveyRow[];
    const parseErrors: string[] = [];

    if (format === 'csv') {
      const result = this.parseCSV(content);
      rows = result.rows;
      parseErrors.push(...result.errors);
    } else {
      const result = this.parseExcel(content);
      rows = result.rows;
      parseErrors.push(...result.errors);
    }

    // Extract metadata from rows
    const metadata = this.extractMetadata(rows);

    const dataset: TGIDataset = {
      rows,
      metadata,
      parseErrors,
    };

    // Cache dataset by wave
    this.datasets.set(metadata.surveyWave, dataset);

    return dataset;
  }

  /**
   * Extract media consumption profile for a category and geography
   */
  extractMediaConsumption(
    dataset: TGIDataset,
    mediaCategory: MediaCategory,
    geo?: { state?: IndianState; ruralUrban?: 'rural' | 'urban' }
  ): MediaConsumptionProfile {
    // Filter rows by geography
    let filteredRows = dataset.rows;

    if (geo?.state) {
      filteredRows = filteredRows.filter((r) => r.state === geo.state);
    }
    if (geo?.ruralUrban) {
      filteredRows = filteredRows.filter((r) => r.ruralUrban === geo.ruralUrban);
    }

    // Calculate weighted statistics
    const totalWeight = filteredRows.reduce((sum, r) => sum + r.sampleWeight, 0);

    // Average hours per week
    const avgHours = filteredRows.reduce(
      (sum, r) => sum + (r.mediaConsumption[mediaCategory] ?? 0) * r.sampleWeight,
      0
    ) / totalWeight;

    // Reach (% who consume any)
    const consumersWeight = filteredRows
      .filter((r) => (r.mediaConsumption[mediaCategory] ?? 0) > 0)
      .reduce((sum, r) => sum + r.sampleWeight, 0);
    const reachPct = (consumersWeight / totalWeight) * 100;

    // Heavy users (top quartile)
    const consumptionValues = filteredRows
      .map((r) => r.mediaConsumption[mediaCategory] ?? 0)
      .filter((v) => v > 0)
      .sort((a, b) => a - b);

    const p75Index = Math.floor(consumptionValues.length * 0.75);
    const p75Threshold = consumptionValues[p75Index] ?? 0;

    const heavyUsersWeight = filteredRows
      .filter((r) => (r.mediaConsumption[mediaCategory] ?? 0) >= p75Threshold)
      .reduce((sum, r) => sum + r.sampleWeight, 0);
    const heavyUsersPct = (heavyUsersWeight / totalWeight) * 100;

    // Breakdown by demographics
    const byDemographic = this.calculateMediaDemographicBreakdown(
      filteredRows,
      mediaCategory
    );

    // Platform preferences (mock - would come from actual TGI data)
    const preferredPlatforms = this.inferPlatformPreferences(mediaCategory);

    return {
      category: mediaCategory,
      avgHoursPerWeek: Math.round(avgHours * 10) / 10,
      reachPct: Math.round(reachPct * 10) / 10,
      heavyUsersPct: Math.round(heavyUsersPct * 10) / 10,
      peakConsumptionTime: this.inferPeakTime(mediaCategory),
      preferredPlatforms,
      contentPreferences: this.inferContentPreferences(mediaCategory, filteredRows),
      deviceUsage: this.inferDeviceUsage(mediaCategory),
      byDemographic,
    };
  }

  /**
   * Extract brand awareness metrics for a category
   */
  extractBrandAwareness(
    dataset: TGIDataset,
    category: string
  ): BrandAwarenessMap {
    const rows = dataset.rows;
    const totalWeight = rows.reduce((sum, r) => sum + r.sampleWeight, 0);

    // Collect all brands mentioned in this category
    const brandSet = new Set<string>();
    for (const row of rows) {
      for (const brand of Object.keys(row.brandAwareness)) {
        if (this.isBrandInCategory(brand, category)) {
          brandSet.add(brand);
        }
      }
    }

    const brands = Array.from(brandSet).map((brandName) => {
      // Calculate weighted metrics for each brand
      let aidedAwarenessWeight = 0;
      let everUsedWeight = 0;
      let currentUserWeight = 0;
      let preferenceSum = 0;
      let preferenceCount = 0;

      for (const row of rows) {
        const awareness = row.brandAwareness[brandName] ?? 0;
        const used = row.brandUsage[brandName] ?? false;
        const preference = row.brandPreference[brandName] ?? 0;

        if (awareness > 0) {
          aidedAwarenessWeight += row.sampleWeight;
        }
        if (used) {
          everUsedWeight += row.sampleWeight;
        }
        if (preference > 50) {
          currentUserWeight += row.sampleWeight;
        }
        if (preference > 0) {
          preferenceSum += preference * row.sampleWeight;
          preferenceCount += row.sampleWeight;
        }
      }

      return {
        name: brandName,
        unaided_awareness: Math.round((aidedAwarenessWeight / totalWeight) * 80), // Unaided is typically lower
        aided_awareness: Math.round((aidedAwarenessWeight / totalWeight) * 100),
        ever_used: Math.round((everUsedWeight / totalWeight) * 100),
        current_user: Math.round((currentUserWeight / totalWeight) * 100),
        most_often_used: Math.round((currentUserWeight / totalWeight) * 50), // Subset of current users
        consideration: Math.round((aidedAwarenessWeight / totalWeight) * 70),
        preference: preferenceCount > 0 ? Math.round(preferenceSum / preferenceCount) : 0,
        nps: this.calculateBrandNPS(rows, brandName),
        sentiment: this.calculateBrandSentiment(rows, brandName),
      };
    });

    // Sort by aided awareness
    brands.sort((a, b) => b.aided_awareness - a.aided_awareness);

    return {
      category,
      brands,
      topOfMind: brands[0]?.name ?? '',
      competitiveSet: brands.slice(0, 5).map((b) => b.name),
      switchingPatterns: this.analyzeSwitchingPatterns(rows, category),
    };
  }

  /**
   * Extract purchase behavior profile for a category
   */
  extractPurchaseBehavior(
    dataset: TGIDataset,
    category: string
  ): PurchaseBehaviorProfile {
    const rows = dataset.rows;
    const totalWeight = rows.reduce((sum, r) => sum + r.sampleWeight, 0);

    // Calculate weighted averages
    let spendSum = 0;
    let freqSum = 0;
    const triggerCounts: Record<string, number> = {};
    const barrierCounts: Record<string, number> = {};
    const channelCounts: Record<string, number> = {};

    for (const row of rows) {
      const categoryFreq = row.purchaseFrequency[category] ?? 0;
      const weight = row.sampleWeight;

      spendSum += categoryFreq * this.getCategoryAvgPrice(category) * weight;
      freqSum += categoryFreq * weight;

      for (const trigger of row.purchaseTriggers) {
        triggerCounts[trigger] = (triggerCounts[trigger] ?? 0) + weight;
      }

      for (const barrier of row.purchaseBarriers) {
        barrierCounts[barrier] = (barrierCounts[barrier] ?? 0) + weight;
      }

      for (const channel of row.purchaseChannels) {
        channelCounts[channel] = (channelCounts[channel] ?? 0) + weight;
      }
    }

    // Convert to percentages and sort
    const purchaseTriggers = Object.entries(triggerCounts)
      .map(([trigger, count]) => ({
        trigger,
        pct: Math.round((count / totalWeight) * 100),
      }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 10);

    const purchaseBarriers = Object.entries(barrierCounts)
      .map(([barrier, count]) => ({
        barrier,
        pct: Math.round((count / totalWeight) * 100),
      }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 10);

    const channelPreference = Object.entries(channelCounts)
      .map(([channel, count]) => ({
        channel,
        pct: Math.round((count / totalWeight) * 100),
        avgSpend: this.getCategoryAvgPrice(category) * (channel === 'online' ? 1.1 : 1.0),
      }))
      .sort((a, b) => b.pct - a.pct);

    return {
      category,
      avgMonthlySpend: Math.round((spendSum / totalWeight) * 100) / 100,
      purchaseFrequency: Math.round((freqSum / totalWeight) * 10) / 10,
      avgTransactionValue: this.getCategoryAvgPrice(category),
      purchaseTriggers,
      purchaseBarriers,
      channelPreference,
      decisionFactors: this.getDecisionFactors(category),
      priceGuidance: this.getPriceGuidance(category, rows),
      seasonality: this.getSeasonality(category),
      byDemographic: this.calculatePurchaseDemographicBreakdown(rows, category),
    };
  }

  /**
   * Enrich a persona with TGI profile data
   */
  enrichPersona(
    persona: PersonaDefinition,
    dataset: TGIDataset
  ): EnrichedPersona {
    // Find similar respondents in TGI data
    const similarRows = this.findSimilarRespondents(persona, dataset);

    if (similarRows.length === 0) {
      // Return persona with empty enrichment if no matches
      return {
        ...persona,
        tgiEnrichment: {
          mediaDiet: [],
          brandAffinity: [],
          purchaseTriggers: [],
          lifestyleSegments: [],
          attitudeProfile: {},
          enrichedAt: new Date().toISOString(),
          tgiWave: dataset.metadata.surveyWave,
        },
      };
    }

    // Extract media diet
    const mediaDiet: MediaConsumptionProfile[] = [];
    for (const mediaCategory of MEDIA_CATEGORIES) {
      const profile = this.extractMediaConsumptionForRows(similarRows, mediaCategory);
      if (profile.reachPct > 10) {
        mediaDiet.push(profile);
      }
    }

    // Sort by consumption hours
    mediaDiet.sort((a, b) => b.avgHoursPerWeek - a.avgHoursPerWeek);

    // Extract brand affinity
    const brandAffinity = this.extractBrandAffinityForRows(similarRows);

    // Extract purchase triggers
    const purchaseTriggers = this.extractPurchaseTriggersForRows(similarRows);

    // Determine lifestyle segments
    const lifestyleSegments = this.determineLifestyleSegments(similarRows);

    // Calculate attitude profile
    const attitudeProfile = this.calculateAttitudeProfile(similarRows);

    return {
      ...persona,
      tgiEnrichment: {
        mediaDiet: mediaDiet.slice(0, 5), // Top 5 media channels
        brandAffinity: brandAffinity.slice(0, 10), // Top 10 brand affinities
        purchaseTriggers: purchaseTriggers.slice(0, 8), // Top 8 triggers
        lifestyleSegments: lifestyleSegments.slice(0, 3), // Top 3 segments
        attitudeProfile,
        enrichedAt: new Date().toISOString(),
        tgiWave: dataset.metadata.surveyWave,
      },
    };
  }

  /**
   * Cross-reference TGI spending data with HCES for validation
   */
  validateWithHCES(
    tgiProfile: PurchaseBehaviorProfile,
    hcesData: DemographicHCES[],
    category: string,
    geo: { state: string; ruralUrban: 'rural' | 'urban'; nccs: string }
  ): {
    validated: boolean;
    variance: number;
    tgiSpend: number;
    hcesSpend: number;
    recommendation: string;
  } {
    // Find matching HCES record
    const hcesRecord = hcesData.find(
      (h) =>
        h.state === geo.state &&
        h.ruralUrban === geo.ruralUrban &&
        h.nccs === geo.nccs &&
        h.category === this.mapToHCESCategory(category)
    );

    if (!hcesRecord) {
      return {
        validated: false,
        variance: 0,
        tgiSpend: tgiProfile.avgMonthlySpend,
        hcesSpend: 0,
        recommendation: 'No HCES data available for cross-validation',
      };
    }

    const variance = Math.abs(tgiProfile.avgMonthlySpend - hcesRecord.avgMonthlySpend) /
      hcesRecord.avgMonthlySpend;

    const validated = variance <= 0.25; // 25% tolerance

    let recommendation: string;
    if (validated) {
      recommendation = 'TGI data validated by HCES - high confidence';
    } else if (variance <= 0.5) {
      recommendation = 'TGI data shows moderate variance from HCES - use with caution';
    } else {
      recommendation = 'TGI data significantly differs from HCES - verify data source';
    }

    return {
      validated,
      variance: Math.round(variance * 100) / 100,
      tgiSpend: tgiProfile.avgMonthlySpend,
      hcesSpend: hcesRecord.avgMonthlySpend,
      recommendation,
    };
  }

  // ============================================
  // Private Helper Methods
  // ============================================

  private async readFile(filePath: string): Promise<string> {
    // In actual implementation, use fs.readFile or File API
    // For now, return empty to indicate file reading
    throw new Error(`File reading not implemented. Path: ${filePath}`);
  }

  private parseCSV(content: string): { rows: TGISurveyRow[]; errors: string[] } {
    const lines = content.trim().split('\n');
    const rows: TGISurveyRow[] = [];
    const errors: string[] = [];

    if (lines.length < 2) {
      return { rows: [], errors: ['Empty or invalid CSV file'] };
    }

    const headers = lines[0]!.split(',').map((h) => h.trim().toLowerCase());

    for (let i = 1; i < lines.length; i++) {
      try {
        const values = this.parseCSVLine(lines[i]!);
        const row = this.mapCSVToRow(headers, values, i);
        if (row) {
          rows.push(row);
        }
      } catch (e) {
        errors.push(`Line ${i + 1}: ${e instanceof Error ? e.message : 'Parse error'}`);
      }
    }

    return { rows, errors };
  }

  private parseCSVLine(line: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i]!;

      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current.trim());

    return values;
  }

  private mapCSVToRow(headers: string[], values: string[], _lineNum: number): TGISurveyRow | null {
    const get = (key: string): string => {
      const idx = headers.indexOf(key);
      return idx >= 0 ? (values[idx] ?? '') : '';
    };

    const getNum = (key: string): number => {
      const val = get(key);
      return val ? parseFloat(val) : 0;
    };

    const respondentId = get('respondent_id') || get('id');
    if (!respondentId) return null;

    // Parse media consumption
    const mediaConsumption: Record<MediaCategory, number> = {} as Record<MediaCategory, number>;
    for (const cat of MEDIA_CATEGORIES) {
      mediaConsumption[cat] = getNum(`media_${cat}_hours`) || getNum(`${cat}_hours`) || 0;
    }

    // Parse brand awareness (look for brand_* columns)
    const brandAwareness: Record<string, number> = {};
    const brandUsage: Record<string, boolean> = {};
    const brandPreference: Record<string, number> = {};

    for (const header of headers) {
      if (header.startsWith('brand_aware_')) {
        const brand = header.replace('brand_aware_', '');
        brandAwareness[brand] = getNum(header);
      }
      if (header.startsWith('brand_used_')) {
        const brand = header.replace('brand_used_', '');
        brandUsage[brand] = get(header).toLowerCase() === 'true' || get(header) === '1';
      }
      if (header.startsWith('brand_pref_')) {
        const brand = header.replace('brand_pref_', '');
        brandPreference[brand] = getNum(header);
      }
    }

    // Parse lifestyle statements
    const lifestyleStatements: Record<string, number> = {};
    for (const header of headers) {
      if (header.startsWith('lifestyle_')) {
        lifestyleStatements[header.replace('lifestyle_', '')] = getNum(header);
      }
    }

    // Parse attitudes
    const attitudes: Record<string, number> = {};
    for (const header of headers) {
      if (header.startsWith('attitude_')) {
        attitudes[header.replace('attitude_', '')] = getNum(header);
      }
    }

    return {
      respondentId,
      age: getNum('age'),
      gender: (get('gender').toLowerCase() || 'other') as 'male' | 'female' | 'other',
      state: get('state'),
      city: get('city'),
      ruralUrban: (get('rural_urban') || 'urban') as 'rural' | 'urban' | 'semi_urban',
      sec: (get('sec') || 'C') as SECCategory,
      nccs: (get('nccs') || 'C') as NCCSCategory,
      educationLevel: get('education_level'),
      occupation: get('occupation'),
      monthlyHouseholdIncome: getNum('monthly_hh_income'),
      language: (get('language') || 'hindi') as TGILanguage,
      mediaConsumption,
      brandAwareness,
      brandUsage,
      brandPreference,
      purchaseFrequency: this.parsePurchaseFrequency(headers, values, get),
      purchaseChannels: get('purchase_channels').split(';').filter(Boolean),
      purchaseTriggers: get('purchase_triggers').split(';').filter(Boolean),
      purchaseBarriers: get('purchase_barriers').split(';').filter(Boolean),
      lifestyleStatements,
      interests: get('interests').split(';').filter(Boolean),
      values: get('values').split(';').filter(Boolean),
      attitudes,
      surveyDate: get('survey_date'),
      sampleWeight: getNum('sample_weight') || 1,
    };
  }

  private parsePurchaseFrequency(
    headers: string[],
    values: string[],
    get: (key: string) => string
  ): Record<string, number> {
    const freq: Record<string, number> = {};

    for (const header of headers) {
      if (header.startsWith('purchase_freq_')) {
        const category = header.replace('purchase_freq_', '');
        const val = get(header);
        freq[category] = val ? parseFloat(val) : 0;
      }
    }

    return freq;
  }

  private parseExcel(_content: string): { rows: TGISurveyRow[]; errors: string[] } {
    // Excel parsing would use a library like xlsx
    // For now, return empty as placeholder
    return {
      rows: [],
      errors: ['Excel parsing not yet implemented - use CSV format'],
    };
  }

  private extractMetadata(rows: TGISurveyRow[]): TGIDataset['metadata'] {
    const states = new Set<string>();
    const categories = new Set<string>();
    let minDate = '';
    let maxDate = '';

    for (const row of rows) {
      states.add(row.state);
      for (const cat of Object.keys(row.purchaseFrequency)) {
        categories.add(cat);
      }
      if (!minDate || row.surveyDate < minDate) minDate = row.surveyDate;
      if (!maxDate || row.surveyDate > maxDate) maxDate = row.surveyDate;
    }

    return {
      surveyWave: `TGI_${minDate.slice(0, 7) || 'unknown'}`,
      surveyPeriod: { start: minDate, end: maxDate },
      totalRespondents: rows.length,
      geoCoverage: Array.from(states),
      categoryFocus: Array.from(categories),
    };
  }

  private calculateMediaDemographicBreakdown(
    rows: TGISurveyRow[],
    mediaCategory: MediaCategory
  ): MediaConsumptionProfile['byDemographic'] {
    const byAge: Record<string, number> = {};
    const byGender: Record<string, number> = {};
    const bySEC: Record<SECCategory, number> = {} as Record<SECCategory, number>;
    const byRuralUrban: Record<string, number> = {};

    // Age buckets
    const ageBuckets = ['18-24', '25-34', '35-44', '45-54', '55+'];
    for (const bucket of ageBuckets) {
      const bucketRows = rows.filter((r) => this.ageInBucket(r.age, bucket));
      byAge[bucket] = this.avgMediaConsumption(bucketRows, mediaCategory);
    }

    // Gender
    for (const gender of ['male', 'female']) {
      const genderRows = rows.filter((r) => r.gender === gender);
      byGender[gender] = this.avgMediaConsumption(genderRows, mediaCategory);
    }

    // SEC
    for (const sec of SEC_CATEGORIES) {
      const secRows = rows.filter((r) => r.sec === sec);
      bySEC[sec] = this.avgMediaConsumption(secRows, mediaCategory);
    }

    // Rural/Urban
    for (const ru of ['rural', 'urban']) {
      const ruRows = rows.filter((r) => r.ruralUrban === ru);
      byRuralUrban[ru] = this.avgMediaConsumption(ruRows, mediaCategory);
    }

    return { byAge, byGender, bySEC, byRuralUrban };
  }

  private ageInBucket(age: number, bucket: string): boolean {
    switch (bucket) {
      case '18-24': return age >= 18 && age <= 24;
      case '25-34': return age >= 25 && age <= 34;
      case '35-44': return age >= 35 && age <= 44;
      case '45-54': return age >= 45 && age <= 54;
      case '55+': return age >= 55;
      default: return false;
    }
  }

  private avgMediaConsumption(rows: TGISurveyRow[], category: MediaCategory): number {
    if (rows.length === 0) return 0;
    const totalWeight = rows.reduce((sum, r) => sum + r.sampleWeight, 0);
    const weightedSum = rows.reduce(
      (sum, r) => sum + (r.mediaConsumption[category] ?? 0) * r.sampleWeight,
      0
    );
    return Math.round((weightedSum / totalWeight) * 10) / 10;
  }

  private inferPlatformPreferences(mediaCategory: MediaCategory): Array<{ name: string; sharePct: number }> {
    // Indian market platform preferences by media category
    const platformMap: Record<MediaCategory, Array<{ name: string; sharePct: number }>> = {
      television: [
        { name: 'Star Network', sharePct: 28 },
        { name: 'Zee Network', sharePct: 22 },
        { name: 'Sony Network', sharePct: 18 },
        { name: 'Colors', sharePct: 15 },
      ],
      digital: [
        { name: 'Google/YouTube', sharePct: 45 },
        { name: 'Facebook/Meta', sharePct: 25 },
        { name: 'Instagram', sharePct: 20 },
      ],
      social_media: [
        { name: 'WhatsApp', sharePct: 95 },
        { name: 'Instagram', sharePct: 55 },
        { name: 'Facebook', sharePct: 45 },
        { name: 'YouTube', sharePct: 85 },
      ],
      ott_streaming: [
        { name: 'Hotstar', sharePct: 35 },
        { name: 'JioCinema', sharePct: 25 },
        { name: 'Netflix', sharePct: 15 },
        { name: 'Amazon Prime', sharePct: 15 },
      ],
      print: [
        { name: 'Times of India', sharePct: 25 },
        { name: 'Dainik Jagran', sharePct: 20 },
        { name: 'Hindustan Times', sharePct: 15 },
      ],
      radio: [
        { name: 'All India Radio', sharePct: 35 },
        { name: 'Radio Mirchi', sharePct: 25 },
        { name: 'Red FM', sharePct: 20 },
      ],
      outdoor: [
        { name: 'Billboards', sharePct: 40 },
        { name: 'Transit', sharePct: 30 },
        { name: 'Mall Media', sharePct: 20 },
      ],
      cinema: [
        { name: 'PVR Cinemas', sharePct: 35 },
        { name: 'INOX', sharePct: 30 },
        { name: 'Cinepolis', sharePct: 20 },
      ],
      podcasts: [
        { name: 'Spotify', sharePct: 40 },
        { name: 'JioSaavn', sharePct: 30 },
        { name: 'Gaana', sharePct: 20 },
      ],
      gaming: [
        { name: 'BGMI/PUBG', sharePct: 35 },
        { name: 'Free Fire', sharePct: 30 },
        { name: 'Call of Duty', sharePct: 15 },
      ],
    };

    return platformMap[mediaCategory] ?? [];
  }

  private inferPeakTime(mediaCategory: MediaCategory): string {
    const peakTimes: Record<MediaCategory, string> = {
      television: '8-11 PM',
      print: '7-9 AM',
      radio: '7-10 AM',
      digital: '6-10 PM',
      outdoor: '8-10 AM, 5-8 PM',
      cinema: 'Weekends',
      social_media: '7-11 PM',
      ott_streaming: '8 PM - 12 AM',
      podcasts: '7-9 AM, 6-9 PM',
      gaming: '6-11 PM',
    };
    return peakTimes[mediaCategory] ?? 'Evening';
  }

  private inferContentPreferences(
    mediaCategory: MediaCategory,
    _rows: TGISurveyRow[]
  ): string[] {
    const contentMap: Record<MediaCategory, string[]> = {
      television: ['Drama', 'News', 'Reality Shows', 'Cricket', 'Movies'],
      print: ['News', 'Entertainment', 'Sports', 'Business'],
      radio: ['Music', 'News', 'Talk Shows'],
      digital: ['Video Content', 'News', 'Shopping', 'Social'],
      outdoor: ['Brand Awareness', 'Event Promotions'],
      cinema: ['Bollywood', 'Hollywood', 'Regional'],
      social_media: ['Videos', 'Stories', 'Reels', 'News'],
      ott_streaming: ['Series', 'Movies', 'Live Sports', 'Reality'],
      podcasts: ['News', 'Entertainment', 'Education', 'Business'],
      gaming: ['Battle Royale', 'Cricket', 'Racing', 'Casual'],
    };
    return contentMap[mediaCategory] ?? [];
  }

  private inferDeviceUsage(mediaCategory: MediaCategory): Record<string, number> {
    const deviceMap: Record<MediaCategory, Record<string, number>> = {
      television: { 'Smart TV': 45, 'Cable TV': 55 },
      digital: { 'Mobile': 85, 'Desktop': 10, 'Tablet': 5 },
      social_media: { 'Mobile': 95, 'Desktop': 5 },
      ott_streaming: { 'Mobile': 70, 'Smart TV': 25, 'Desktop': 5 },
      print: { 'Physical': 80, 'Digital': 20 },
      radio: { 'Mobile': 60, 'Car': 25, 'Home Radio': 15 },
      outdoor: { 'Physical': 100 },
      cinema: { 'Theater': 100 },
      podcasts: { 'Mobile': 90, 'Desktop': 10 },
      gaming: { 'Mobile': 85, 'PC': 10, 'Console': 5 },
    };
    return deviceMap[mediaCategory] ?? {};
  }

  private isBrandInCategory(brand: string, category: string): boolean {
    // Simple heuristic - in real implementation, use brand-category mapping
    const lowerBrand = brand.toLowerCase();
    const lowerCategory = category.toLowerCase();

    // Brand-category associations
    const categoryBrands: Record<string, string[]> = {
      personal_care: ['dove', 'nivea', 'lakme', 'himalaya', 'patanjali', 'biotique'],
      electronics: ['samsung', 'apple', 'xiaomi', 'oneplus', 'lg', 'sony'],
      food: ['nestle', 'parle', 'britannia', 'amul', 'haldiram', 'mtr'],
      clothing: ['allen solly', 'van heusen', 'levis', 'zara', 'h&m'],
    };

    const brands = categoryBrands[lowerCategory] ?? [];
    return brands.some((b) => lowerBrand.includes(b));
  }

  private calculateBrandNPS(rows: TGISurveyRow[], brandName: string): number {
    let promoters = 0;
    let detractors = 0;
    let totalWeight = 0;

    for (const row of rows) {
      const preference = row.brandPreference[brandName] ?? 0;
      if (preference > 0) {
        totalWeight += row.sampleWeight;
        if (preference >= 80) promoters += row.sampleWeight;
        else if (preference <= 30) detractors += row.sampleWeight;
      }
    }

    if (totalWeight === 0) return 0;

    const nps = ((promoters - detractors) / totalWeight) * 100;
    return Math.round(nps);
  }

  private calculateBrandSentiment(rows: TGISurveyRow[], brandName: string): number {
    let sentimentSum = 0;
    let totalWeight = 0;

    for (const row of rows) {
      const preference = row.brandPreference[brandName] ?? 0;
      if (preference > 0) {
        // Convert 0-100 preference to -1 to 1 sentiment
        const sentiment = (preference - 50) / 50;
        sentimentSum += sentiment * row.sampleWeight;
        totalWeight += row.sampleWeight;
      }
    }

    if (totalWeight === 0) return 0;
    return Math.round((sentimentSum / totalWeight) * 100) / 100;
  }

  private analyzeSwitchingPatterns(
    rows: TGISurveyRow[],
    _category: string
  ): Array<{ from: string; to: string; reasonPct: Record<string, number> }> {
    // Placeholder - real implementation would analyze actual switching data
    return [
      {
        from: 'Generic',
        to: 'Premium',
        reasonPct: { 'Better quality': 45, 'Brand image': 30, 'Peer influence': 25 },
      },
    ];
  }

  private getCategoryAvgPrice(category: string): number {
    const prices: Record<string, number> = {
      personal_care: 250,
      electronics: 15000,
      food: 500,
      clothing: 1500,
      health: 800,
      household: 1000,
      education: 5000,
      transport: 3000,
      entertainment: 500,
      supplements: 600,
    };
    return prices[category.toLowerCase()] ?? 500;
  }

  private getDecisionFactors(category: string): Array<{ factor: string; importanceScore: number }> {
    const factors: Record<string, Array<{ factor: string; importanceScore: number }>> = {
      personal_care: [
        { factor: 'Quality', importanceScore: 85 },
        { factor: 'Price', importanceScore: 75 },
        { factor: 'Brand Trust', importanceScore: 70 },
        { factor: 'Natural/Ayurvedic', importanceScore: 65 },
        { factor: 'Recommendations', importanceScore: 55 },
      ],
      electronics: [
        { factor: 'Features', importanceScore: 90 },
        { factor: 'Price', importanceScore: 85 },
        { factor: 'Brand', importanceScore: 80 },
        { factor: 'Reviews', importanceScore: 75 },
        { factor: 'After-sales Service', importanceScore: 70 },
      ],
    };

    return factors[category.toLowerCase()] ?? [
      { factor: 'Price', importanceScore: 80 },
      { factor: 'Quality', importanceScore: 75 },
      { factor: 'Brand', importanceScore: 65 },
    ];
  }

  private getPriceGuidance(
    category: string,
    rows: TGISurveyRow[]
  ): PurchaseBehaviorProfile['priceGuidance'] {
    const avgPrice = this.getCategoryAvgPrice(category);

    // Calculate premium willingness from lifestyle statements
    let premiumCount = 0;
    let discountCount = 0;
    let totalWeight = 0;

    for (const row of rows) {
      totalWeight += row.sampleWeight;

      // Check for premium willingness indicators
      if ((row.lifestyleStatements['quality_over_price'] ?? 0) >= 4) {
        premiumCount += row.sampleWeight;
      }

      // Check for discount sensitivity
      if ((row.lifestyleStatements['deal_seeker'] ?? 0) >= 4) {
        discountCount += row.sampleWeight;
      }
    }

    return {
      avgPrice,
      priceElasticity: 1.2, // Moderate elasticity for Indian market
      premiumWillingnessPct: Math.round((premiumCount / totalWeight) * 100) || 25,
      discountSensitivityPct: Math.round((discountCount / totalWeight) * 100) || 60,
    };
  }

  private getSeasonality(category: string): Array<{ month: string; indexVsAvg: number }> {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // Indian seasonal patterns
    const patterns: Record<string, number[]> = {
      personal_care: [100, 100, 105, 110, 110, 95, 90, 90, 95, 115, 120, 110],
      electronics: [85, 80, 90, 100, 95, 90, 95, 100, 110, 130, 125, 100],
      clothing: [90, 85, 100, 110, 100, 90, 80, 90, 110, 135, 130, 100],
      food: [100, 100, 105, 105, 95, 95, 100, 105, 110, 115, 115, 100],
    };

    const pattern = patterns[category.toLowerCase()] ?? Array(12).fill(100);

    return months.map((month, i) => ({
      month,
      indexVsAvg: pattern[i] ?? 100,
    }));
  }

  private calculatePurchaseDemographicBreakdown(
    rows: TGISurveyRow[],
    category: string
  ): PurchaseBehaviorProfile['byDemographic'] {
    const byAge: Record<string, PurchaseDemographicBreakdown> = {};
    const bySEC: Record<SECCategory, PurchaseDemographicBreakdown> = {} as Record<SECCategory, PurchaseDemographicBreakdown>;
    const byRuralUrban: Record<string, PurchaseDemographicBreakdown> = {};

    const ageBuckets = ['18-24', '25-34', '35-44', '45-54', '55+'];

    for (const bucket of ageBuckets) {
      const bucketRows = rows.filter((r) => this.ageInBucket(r.age, bucket));
      byAge[bucket] = this.calculateBreakdown(bucketRows, category);
    }

    for (const sec of SEC_CATEGORIES) {
      const secRows = rows.filter((r) => r.sec === sec);
      bySEC[sec] = this.calculateBreakdown(secRows, category);
    }

    for (const ru of ['rural', 'urban']) {
      const ruRows = rows.filter((r) => r.ruralUrban === ru);
      byRuralUrban[ru] = this.calculateBreakdown(ruRows, category);
    }

    return { byAge, bySEC, byRuralUrban };
  }

  private calculateBreakdown(rows: TGISurveyRow[], category: string): PurchaseDemographicBreakdown {
    if (rows.length === 0) {
      return {
        avgSpend: 0,
        frequency: 0,
        topTriggers: [],
        topChannels: [],
      };
    }

    const totalWeight = rows.reduce((sum, r) => sum + r.sampleWeight, 0);
    const avgPrice = this.getCategoryAvgPrice(category);

    let freqSum = 0;
    const triggerCounts: Record<string, number> = {};
    const channelCounts: Record<string, number> = {};

    for (const row of rows) {
      freqSum += (row.purchaseFrequency[category] ?? 0) * row.sampleWeight;

      for (const trigger of row.purchaseTriggers) {
        triggerCounts[trigger] = (triggerCounts[trigger] ?? 0) + row.sampleWeight;
      }

      for (const channel of row.purchaseChannels) {
        channelCounts[channel] = (channelCounts[channel] ?? 0) + row.sampleWeight;
      }
    }

    const avgFreq = freqSum / totalWeight;

    const topTriggers = Object.entries(triggerCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([t]) => t);

    const topChannels = Object.entries(channelCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([c]) => c);

    return {
      avgSpend: Math.round(avgFreq * avgPrice * 100) / 100,
      frequency: Math.round(avgFreq * 10) / 10,
      topTriggers,
      topChannels,
    };
  }

  private findSimilarRespondents(
    persona: PersonaDefinition,
    dataset: TGIDataset
  ): TGISurveyRow[] {
    // Find TGI respondents matching persona demographics
    return dataset.rows.filter((row) => {
      // Age match (within 10 years)
      const ageDiff = Math.abs(row.age - persona.age);
      if (ageDiff > 10) return false;

      // Gender match
      if (row.gender.toLowerCase() !== persona.gender.toLowerCase()) return false;

      // NCCS match
      if (row.nccs !== persona.nccs) return false;

      // Location approximate match
      const personaLocation = persona.location.toLowerCase();
      const rowLocation = `${row.city} ${row.state}`.toLowerCase();
      if (!rowLocation.includes(personaLocation) && !personaLocation.includes(row.state.toLowerCase())) {
        return false;
      }

      return true;
    });
  }

  private extractMediaConsumptionForRows(
    rows: TGISurveyRow[],
    mediaCategory: MediaCategory
  ): MediaConsumptionProfile {
    const totalWeight = rows.reduce((sum, r) => sum + r.sampleWeight, 0);

    if (totalWeight === 0) {
      return {
        category: mediaCategory,
        avgHoursPerWeek: 0,
        reachPct: 0,
        heavyUsersPct: 0,
        peakConsumptionTime: '',
        preferredPlatforms: [],
        contentPreferences: [],
        deviceUsage: {},
        byDemographic: { byAge: {}, byGender: {}, bySEC: {} as Record<SECCategory, number>, byRuralUrban: {} },
      };
    }

    const avgHours = rows.reduce(
      (sum, r) => sum + (r.mediaConsumption[mediaCategory] ?? 0) * r.sampleWeight,
      0
    ) / totalWeight;

    const consumersWeight = rows
      .filter((r) => (r.mediaConsumption[mediaCategory] ?? 0) > 0)
      .reduce((sum, r) => sum + r.sampleWeight, 0);

    return {
      category: mediaCategory,
      avgHoursPerWeek: Math.round(avgHours * 10) / 10,
      reachPct: Math.round((consumersWeight / totalWeight) * 100),
      heavyUsersPct: 0,
      peakConsumptionTime: this.inferPeakTime(mediaCategory),
      preferredPlatforms: this.inferPlatformPreferences(mediaCategory),
      contentPreferences: [],
      deviceUsage: this.inferDeviceUsage(mediaCategory),
      byDemographic: this.calculateMediaDemographicBreakdown(rows, mediaCategory),
    };
  }

  private extractBrandAffinityForRows(
    rows: TGISurveyRow[]
  ): Array<{ brand: string; affinity: number; usage: string }> {
    const brandScores: Record<string, { total: number; weight: number; used: number }> = {};

    for (const row of rows) {
      for (const [brand, preference] of Object.entries(row.brandPreference)) {
        if (!brandScores[brand]) {
          brandScores[brand] = { total: 0, weight: 0, used: 0 };
        }
        brandScores[brand].total += preference * row.sampleWeight;
        brandScores[brand].weight += row.sampleWeight;
        if (row.brandUsage[brand]) {
          brandScores[brand].used += row.sampleWeight;
        }
      }
    }

    return Object.entries(brandScores)
      .map(([brand, scores]) => ({
        brand,
        affinity: Math.round((scores.total / scores.weight) * 10) / 10,
        usage: scores.used > scores.weight * 0.5 ? 'regular' :
               scores.used > scores.weight * 0.2 ? 'occasional' : 'aware',
      }))
      .sort((a, b) => b.affinity - a.affinity);
  }

  private extractPurchaseTriggersForRows(
    rows: TGISurveyRow[]
  ): Array<{ trigger: string; relevance: number }> {
    const triggerCounts: Record<string, number> = {};
    const totalWeight = rows.reduce((sum, r) => sum + r.sampleWeight, 0);

    for (const row of rows) {
      for (const trigger of row.purchaseTriggers) {
        triggerCounts[trigger] = (triggerCounts[trigger] ?? 0) + row.sampleWeight;
      }
    }

    return Object.entries(triggerCounts)
      .map(([trigger, count]) => ({
        trigger,
        relevance: Math.round((count / totalWeight) * 100),
      }))
      .sort((a, b) => b.relevance - a.relevance);
  }

  private determineLifestyleSegments(
    rows: TGISurveyRow[]
  ): Array<{ segment: LifestyleSegment; score: number }> {
    const segmentScores: Record<LifestyleSegment, number> = {} as Record<LifestyleSegment, number>;
    const totalWeight = rows.reduce((sum, r) => sum + r.sampleWeight, 0);

    // Initialize all segments
    for (const segment of LIFESTYLE_SEGMENTS) {
      segmentScores[segment] = 0;
    }

    // Map lifestyle statements to segments
    const segmentMapping: Record<string, LifestyleSegment> = {
      traditional_values: 'traditionalist',
      career_focused: 'aspirational_achiever',
      trend_follower: 'urban_trendsetter',
      price_conscious: 'value_seeker',
      luxury_preference: 'premium_indulger',
      health_priority: 'health_conscious',
      family_first: 'family_focused',
      tech_savvy: 'tech_enthusiast',
      environment_concern: 'eco_conscious',
      social_status: 'status_driven',
    };

    for (const row of rows) {
      for (const [statement, score] of Object.entries(row.lifestyleStatements)) {
        const segment = segmentMapping[statement];
        if (segment && score >= 4) {
          segmentScores[segment] += row.sampleWeight;
        }
      }
    }

    return Object.entries(segmentScores)
      .map(([segment, count]) => ({
        segment: segment as LifestyleSegment,
        score: Math.round((count / totalWeight) * 100),
      }))
      .sort((a, b) => b.score - a.score);
  }

  private calculateAttitudeProfile(rows: TGISurveyRow[]): Record<string, number> {
    const attitudeScores: Record<string, { total: number; weight: number }> = {};

    for (const row of rows) {
      for (const [attitude, score] of Object.entries(row.attitudes)) {
        if (!attitudeScores[attitude]) {
          attitudeScores[attitude] = { total: 0, weight: 0 };
        }
        attitudeScores[attitude].total += score * row.sampleWeight;
        attitudeScores[attitude].weight += row.sampleWeight;
      }
    }

    const profile: Record<string, number> = {};
    for (const [attitude, scores] of Object.entries(attitudeScores)) {
      if (scores.weight > 0) {
        profile[attitude] = Math.round((scores.total / scores.weight) * 10) / 10;
      }
    }

    return profile;
  }

  private mapToHCESCategory(tgiCategory: string): string {
    const mapping: Record<string, string> = {
      personal_care: 'personal_care',
      beauty: 'personal_care',
      skincare: 'personal_care',
      haircare: 'personal_care',
      electronics: 'electronics',
      mobile: 'electronics',
      appliances: 'electronics',
      food: 'food',
      beverages: 'food',
      fmcg: 'food',
      clothing: 'clothing',
      apparel: 'clothing',
      footwear: 'clothing',
      health: 'health',
      pharma: 'health',
      supplements: 'supplements',
    };

    return mapping[tgiCategory.toLowerCase()] ?? 'other';
  }
}

// Export singleton instance
export const kantarTGI = new KantarTGIAdapter();
