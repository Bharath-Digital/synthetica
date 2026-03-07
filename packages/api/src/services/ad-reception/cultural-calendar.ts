// @ts-nocheck
import { neon, NeonQueryFunction } from '@neondatabase/serverless';

export interface CulturalEvent {
  id: number;
  category: string;
  sensitivity: string;
  severity: 'major' | 'minor' | null;
  regionalSkew: Record<string, unknown>;
  recommendation: 'avoid' | 'handle_with_care' | 'leverage' | null;
  quotes: string[];
}

export interface CulturalRelevance {
  region: string;
  date: string;
  activeFestivals: string[];
  activeSeasons: string[];
  sensitivities: CulturalEvent[];
}

export interface SeasonalBoost {
  category: string;
  region: string;
  multiplier: number;
  reason: string;
  activeSensitivities: string[];
}

// India-specific cultural calendar data
const INDIAN_FESTIVALS: Record<string, { months: number[]; regions: string[] }> = {
  Diwali: { months: [10, 11], regions: ['all'] },
  Holi: { months: [2, 3], regions: ['all'] },
  Durga_Puja: { months: [9, 10], regions: ['west_bengal', 'east'] },
  Onam: { months: [8, 9], regions: ['kerala', 'south'] },
  Pongal: { months: [1], regions: ['tamil_nadu', 'south'] },
  Eid: { months: [3, 4, 5, 6, 7], regions: ['all'] }, // varies
  Navratri: { months: [9, 10], regions: ['gujarat', 'west', 'all'] },
  Ganesh_Chaturthi: { months: [8, 9], regions: ['maharashtra', 'west', 'south'] },
  Christmas: { months: [12], regions: ['all', 'goa', 'kerala', 'northeast'] },
  Baisakhi: { months: [4], regions: ['punjab', 'north'] },
  Bihu: { months: [4], regions: ['assam', 'northeast'] },
  Makar_Sankranti: { months: [1], regions: ['all'] },
  Raksha_Bandhan: { months: [7, 8], regions: ['all'] },
  Karwa_Chauth: { months: [10, 11], regions: ['north'] },
};

const SEASONS: Record<string, { months: number[] }> = {
  Summer: { months: [4, 5, 6] },
  Monsoon: { months: [7, 8, 9] },
  Autumn: { months: [10, 11] },
  Winter: { months: [12, 1, 2] },
  Spring: { months: [3, 4] },
  Wedding_Season: { months: [11, 12, 1, 2, 4, 5] },
  Exam_Season: { months: [3, 4, 5] },
  Back_to_School: { months: [6, 7] },
  IPL_Season: { months: [3, 4, 5] },
};

// Category-specific seasonal multipliers
const CATEGORY_SEASONAL_BOOSTS: Record<string, Record<string, number>> = {
  electronics: {
    Diwali: 1.8,
    Wedding_Season: 1.4,
    Summer: 1.2,
  },
  fashion: {
    Diwali: 1.6,
    Wedding_Season: 1.7,
    Navratri: 1.3,
    Durga_Puja: 1.4,
  },
  food_beverage: {
    Diwali: 1.5,
    Holi: 1.3,
    Summer: 1.4,
    Monsoon: 0.9,
  },
  automotive: {
    Diwali: 1.5,
    Navratri: 1.4,
    Onam: 1.3,
  },
  fintech: {
    Diwali: 1.3,
    Wedding_Season: 1.2,
    Exam_Season: 0.8,
  },
  education: {
    Exam_Season: 1.6,
    Back_to_School: 1.5,
    Summer: 1.2,
  },
  travel: {
    Summer: 1.4,
    Diwali: 1.3,
    Winter: 1.2,
    Monsoon: 0.7,
  },
  entertainment: {
    IPL_Season: 1.5,
    Diwali: 1.3,
    Summer: 1.1,
  },
};

export class CulturalCalendar {
  private sql: NeonQueryFunction<false, false>;

  constructor(connectionString: string) {
    this.sql = neon(connectionString);
  }

  /**
   * Get cultural relevance data for a region and date
   */
  async getCulturalRelevance(region: string, date: Date | string): Promise<CulturalRelevance> {
    const d = typeof date === 'string' ? new Date(date) : date;
    const month = d.getMonth() + 1; // 1-indexed

    // Determine active festivals
    const activeFestivals: string[] = [];
    for (const [festival, info] of Object.entries(INDIAN_FESTIVALS)) {
      if (
        info.months.includes(month) &&
        (info.regions.includes('all') || info.regions.includes(region.toLowerCase()))
      ) {
        activeFestivals.push(festival.replace(/_/g, ' '));
      }
    }

    // Determine active seasons
    const activeSeasons: string[] = [];
    for (const [season, info] of Object.entries(SEASONS)) {
      if (info.months.includes(month)) {
        activeSeasons.push(season.replace(/_/g, ' '));
      }
    }

    // Query cultural sensitivities from the database
    const sensitivities = await this.getCulturalSensitivities(region);

    return {
      region,
      date: d.toISOString().split('T')[0],
      activeFestivals,
      activeSeasons,
      sensitivities,
    };
  }

  /**
   * Get seasonal boost multiplier for a category in a region
   */
  async getSeasonalBoost(
    category: string,
    region: string,
    date: Date | string
  ): Promise<SeasonalBoost> {
    const d = typeof date === 'string' ? new Date(date) : date;
    const relevance = await this.getCulturalRelevance(region, d);

    // Calculate the boost multiplier
    let maxMultiplier = 1.0;
    let primaryReason = 'No seasonal event';
    const boosts = CATEGORY_SEASONAL_BOOSTS[category.toLowerCase()] ?? {};

    // Check festivals first
    for (const festival of relevance.activeFestivals) {
      const key = festival.replace(/ /g, '_');
      if (boosts[key] && boosts[key] > maxMultiplier) {
        maxMultiplier = boosts[key];
        primaryReason = festival;
      }
    }

    // Check seasons
    for (const season of relevance.activeSeasons) {
      const key = season.replace(/ /g, '_');
      if (boosts[key] && boosts[key] > maxMultiplier) {
        maxMultiplier = boosts[key];
        primaryReason = season;
      }
    }

    // Check for active sensitivities that might require caution
    const activeSensitivities = relevance.sensitivities
      .filter((s) => s.recommendation === 'avoid' || s.recommendation === 'handle_with_care')
      .map((s) => s.sensitivity);

    return {
      category,
      region,
      multiplier: maxMultiplier,
      reason: primaryReason,
      activeSensitivities,
    };
  }

  /**
   * Query cultural sensitivities from the database
   */
  private async getCulturalSensitivities(region: string): Promise<CulturalEvent[]> {
    const rows = await this.sql`
      SELECT id, category, sensitivity, severity, regional_skew, recommendation, quotes
      FROM ad_reception_cultural
      WHERE regional_skew->>${region} IS NOT NULL
         OR regional_skew->>'all' IS NOT NULL
      ORDER BY
        CASE severity WHEN 'major' THEN 1 WHEN 'minor' THEN 2 ELSE 3 END
    `;

    return rows.map((row) => ({
      id: Number(row['id']),
      category: String(row['category']),
      sensitivity: String(row['sensitivity']),
      severity: row['severity'] as CulturalEvent['severity'],
      regionalSkew: (row['regional_skew'] as Record<string, unknown>) ?? {},
      recommendation: row['recommendation'] as CulturalEvent['recommendation'],
      quotes: (row['quotes'] as string[]) ?? [],
    }));
  }

  /**
   * Get all cultural events for a region (no date filter)
   */
  async getAllCulturalEvents(region: string): Promise<{
    festivals: Array<{ name: string; months: number[] }>;
    sensitivities: CulturalEvent[];
  }> {
    // Get festivals relevant to this region
    const regionalFestivals: Array<{ name: string; months: number[] }> = [];
    for (const [festival, info] of Object.entries(INDIAN_FESTIVALS)) {
      if (info.regions.includes('all') || info.regions.includes(region.toLowerCase())) {
        regionalFestivals.push({
          name: festival.replace(/_/g, ' '),
          months: info.months,
        });
      }
    }

    // Get sensitivities from DB
    const sensitivities = await this.getCulturalSensitivities(region);

    return {
      festivals: regionalFestivals,
      sensitivities,
    };
  }
}

export function createCulturalCalendar(connectionString: string): CulturalCalendar {
  return new CulturalCalendar(connectionString);
}
