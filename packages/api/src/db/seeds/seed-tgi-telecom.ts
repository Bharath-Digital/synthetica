// @ts-nocheck
/**
 * Seed data for TGI (Target Group Index) and Telecom demographics
 * Indian market data for health/fitness/supplements categories
 */

import { neon, NeonQueryFunction } from '@neondatabase/serverless';

// ============================================================================
// Types
// ============================================================================

interface TGIRecord {
  age_group: string;
  gender: string;
  nccs_class: string;
  geography: string;
  platform: string;
  time_spent_min: number;
  content_preference: string;
  ad_receptivity_score: number;
  brand_data: Record<string, unknown>;
}

interface TelecomRecord {
  telecom_circle: string;
  urban_tele_density: number;
  rural_tele_density: number;
  wireless_subscribers: number;
  avg_data_usage_gb: number;
  device_tier: string;
  fiveg_penetration: number;
  quarter: string;
}

// ============================================================================
// Constants
// ============================================================================

const AGE_GROUPS = ['18-24', '25-34', '35-44', '45-54', '55+'] as const;
const GENDERS = ['Male', 'Female'] as const;
const NCCS_CLASSES = ['A1', 'A2', 'B1', 'B2', 'C', 'D', 'E'] as const;
const GEOGRAPHIES = ['Metro', 'Tier1', 'Tier2', 'Tier3'] as const;

const PLATFORMS = [
  'YouTube',
  'Instagram',
  'Facebook',
  'WhatsApp',
  'ShareChat',
  'Moj',
  'Josh',
  'JioCinema',
  'Hotstar',
  'Amazon Prime',
] as const;

const CONTENT_PREFERENCES = [
  'Health Tips',
  'Fitness Tutorials',
  'Diet Plans',
  'Supplement Reviews',
  'Yoga & Meditation',
  'Sports Highlights',
  'Wellness Podcasts',
  'Medical Info',
  'Gym Workouts',
  'Home Exercises',
] as const;

const BRAND_CATEGORIES = [
  'Protein Supplements',
  'Ayurvedic Health',
  'Fitness Equipment',
  'Gym Memberships',
  'Health Apps',
  'Vitamins & Minerals',
  'Weight Management',
  'Sports Nutrition',
] as const;

const TELECOM_CIRCLES = [
  'Maharashtra',
  'Gujarat',
  'Andhra Pradesh',
  'Karnataka',
  'Tamil Nadu',
  'Uttar Pradesh (West)',
  'Uttar Pradesh (East)',
  'Rajasthan',
  'Madhya Pradesh',
  'West Bengal',
  'Delhi',
  'Kerala',
  'Punjab',
  'Haryana',
  'Bihar',
] as const;

const OPERATORS = ['Jio', 'Airtel', 'Vi', 'BSNL'] as const;
const DEVICE_TIERS = ['Premium', 'Mid-Range', 'Budget', 'Feature Phone'] as const;

// ============================================================================
// Seed Data Generators
// ============================================================================

function generateTGIData(): TGIRecord[] {
  const records: TGIRecord[] = [];

  // Generate combinations with realistic patterns
  for (const ageGroup of AGE_GROUPS) {
    for (const gender of GENDERS) {
      // Sample NCCS classes (not all combinations)
      const nccsSubset = NCCS_CLASSES.filter(() => Math.random() > 0.3);

      for (const nccs of nccsSubset) {
        // Sample geographies
        const geoSubset = GEOGRAPHIES.filter(() => Math.random() > 0.2);

        for (const geography of geoSubset) {
          // Sample platforms (2-4 per combination)
          const platformSubset = PLATFORMS.filter(() => Math.random() > 0.6);

          for (const platform of platformSubset) {
            const record = generateTGIRecord(ageGroup, gender, nccs, geography, platform);
            records.push(record);
          }
        }
      }
    }
  }

  return records;
}

function generateTGIRecord(
  ageGroup: string,
  gender: string,
  nccs: string,
  geography: string,
  platform: string
): TGIRecord {
  // Age-based time spent patterns
  const ageTimeMultiplier: Record<string, number> = {
    '18-24': 1.4,
    '25-34': 1.2,
    '35-44': 1.0,
    '45-54': 0.8,
    '55+': 0.6,
  };

  // Platform base time (minutes)
  const platformBaseTime: Record<string, number> = {
    YouTube: 45,
    Instagram: 35,
    Facebook: 25,
    WhatsApp: 60,
    ShareChat: 30,
    Moj: 25,
    Josh: 20,
    JioCinema: 40,
    Hotstar: 50,
    'Amazon Prime': 55,
  };

  // NCCS affects ad receptivity
  const nccsAdReceptivity: Record<string, number> = {
    A1: 85,
    A2: 78,
    B1: 72,
    B2: 65,
    C: 58,
    D: 45,
    E: 35,
  };

  // Geography affects patterns
  const geoMultiplier: Record<string, number> = {
    Metro: 1.2,
    Tier1: 1.1,
    Tier2: 0.95,
    Tier3: 0.85,
  };

  const baseTime = platformBaseTime[platform] || 30;
  const timeSpent = Math.round(
    baseTime * (ageTimeMultiplier[ageGroup] || 1) * (geoMultiplier[geography] || 1) * (0.8 + Math.random() * 0.4)
  );

  const baseReceptivity = nccsAdReceptivity[nccs] || 50;
  const adReceptivity = Math.min(
    100,
    Math.max(10, baseReceptivity * (geoMultiplier[geography] || 1) * (0.85 + Math.random() * 0.3))
  );

  // Content preference based on demographics
  const contentPref = selectContentPreference(ageGroup, gender, platform);

  // Brand data with awareness and usage percentages
  const brandData = generateBrandData(ageGroup, gender, nccs, geography);

  return {
    age_group: ageGroup,
    gender,
    nccs_class: nccs,
    geography,
    platform,
    time_spent_min: timeSpent,
    content_preference: contentPref,
    ad_receptivity_score: Math.round(adReceptivity * 100) / 100,
    brand_data: brandData,
  };
}

function selectContentPreference(ageGroup: string, gender: string, platform: string): string {
  const preferences: Record<string, string[]> = {
    '18-24': ['Fitness Tutorials', 'Gym Workouts', 'Sports Highlights', 'Supplement Reviews'],
    '25-34': ['Diet Plans', 'Home Exercises', 'Health Tips', 'Wellness Podcasts'],
    '35-44': ['Health Tips', 'Yoga & Meditation', 'Medical Info', 'Diet Plans'],
    '45-54': ['Yoga & Meditation', 'Health Tips', 'Medical Info', 'Ayurvedic'],
    '55+': ['Medical Info', 'Yoga & Meditation', 'Health Tips', 'Wellness Podcasts'],
  };

  const genderAdjust: Record<string, string[]> = {
    Female: ['Yoga & Meditation', 'Home Exercises', 'Diet Plans'],
    Male: ['Gym Workouts', 'Sports Highlights', 'Supplement Reviews'],
  };

  const options = [...(preferences[ageGroup] || preferences['25-34']), ...(genderAdjust[gender] || [])];
  return options[Math.floor(Math.random() * options.length)];
}

function generateBrandData(
  ageGroup: string,
  gender: string,
  nccs: string,
  geography: string
): Record<string, unknown> {
  // NCCS affects brand awareness
  const nccsAwarenessBase: Record<string, number> = {
    A1: 75,
    A2: 68,
    B1: 60,
    B2: 52,
    C: 42,
    D: 30,
    E: 20,
  };

  const baseAwareness = nccsAwarenessBase[nccs] || 40;

  // Select 2-4 brand categories
  const selectedCategories = BRAND_CATEGORIES.filter(() => Math.random() > 0.5).slice(0, 4);

  const brandData: Record<string, unknown> = {
    category: 'health_fitness_supplements',
    segments: selectedCategories.map((cat) => ({
      name: cat,
      awareness_pct: Math.round((baseAwareness + Math.random() * 20 - 10) * 10) / 10,
      usage_pct: Math.round((baseAwareness * 0.4 + Math.random() * 15) * 10) / 10,
      consideration_pct: Math.round((baseAwareness * 0.6 + Math.random() * 12) * 10) / 10,
    })),
    psychographic_segment: selectPsychographicSegment(ageGroup, nccs),
    media_consumption: {
      digital_pct: geography === 'Metro' ? 75 + Math.random() * 15 : 55 + Math.random() * 20,
      tv_pct: geography === 'Tier3' ? 60 + Math.random() * 15 : 35 + Math.random() * 20,
      print_pct: nccs.startsWith('A') ? 25 + Math.random() * 10 : 10 + Math.random() * 15,
      radio_pct: 15 + Math.random() * 20,
      ooh_pct: geography === 'Metro' ? 35 + Math.random() * 15 : 20 + Math.random() * 10,
    },
  };

  return brandData;
}

function selectPsychographicSegment(ageGroup: string, nccs: string): string {
  const segments: Record<string, string[]> = {
    A1: ['Health Enthusiasts', 'Premium Seekers', 'Early Adopters', 'Fitness Buffs'],
    A2: ['Wellness Conscious', 'Brand Loyalists', 'Quality Seekers', 'Active Lifestyle'],
    B1: ['Value Seekers', 'Health Aware', 'Family First', 'Practical Buyers'],
    B2: ['Budget Conscious', 'Tradition Oriented', 'Community Driven', 'Cautious Adopters'],
    C: ['Price Sensitive', 'Need Based', 'Traditional', 'Word of Mouth Followers'],
    D: ['Necessity Buyers', 'Local Brand Preference', 'Community Influenced'],
    E: ['Subsistence Focused', 'Price Only', 'Local Market Dependent'],
  };

  const options = segments[nccs] || segments.C;
  return options[Math.floor(Math.random() * options.length)];
}

function generateTelecomData(): TelecomRecord[] {
  const records: TelecomRecord[] = [];
  const quarters = ['Q4-2024', 'Q1-2025'];

  // Realistic operator market share and metrics by circle
  const circleData: Record<
    string,
    {
      urbanDensity: number;
      ruralDensity: number;
      totalSubs: number;
      dataUsage: number;
      fiveG: number;
    }
  > = {
    Maharashtra: { urbanDensity: 158, ruralDensity: 62, totalSubs: 145000000, dataUsage: 22.5, fiveG: 18 },
    Gujarat: { urbanDensity: 145, ruralDensity: 58, totalSubs: 78000000, dataUsage: 21.2, fiveG: 15 },
    'Andhra Pradesh': { urbanDensity: 138, ruralDensity: 55, totalSubs: 92000000, dataUsage: 20.8, fiveG: 12 },
    Karnataka: { urbanDensity: 155, ruralDensity: 52, totalSubs: 85000000, dataUsage: 24.5, fiveG: 22 },
    'Tamil Nadu': { urbanDensity: 148, ruralDensity: 60, totalSubs: 98000000, dataUsage: 23.2, fiveG: 20 },
    'Uttar Pradesh (West)': { urbanDensity: 125, ruralDensity: 48, totalSubs: 72000000, dataUsage: 18.5, fiveG: 10 },
    'Uttar Pradesh (East)': { urbanDensity: 98, ruralDensity: 42, totalSubs: 95000000, dataUsage: 16.2, fiveG: 6 },
    Rajasthan: { urbanDensity: 112, ruralDensity: 45, totalSubs: 82000000, dataUsage: 17.8, fiveG: 8 },
    'Madhya Pradesh': { urbanDensity: 105, ruralDensity: 40, totalSubs: 75000000, dataUsage: 16.5, fiveG: 7 },
    'West Bengal': { urbanDensity: 118, ruralDensity: 52, totalSubs: 88000000, dataUsage: 19.2, fiveG: 9 },
    Delhi: { urbanDensity: 245, ruralDensity: 0, totalSubs: 62000000, dataUsage: 28.5, fiveG: 35 },
    Kerala: { urbanDensity: 162, ruralDensity: 85, totalSubs: 48000000, dataUsage: 26.2, fiveG: 25 },
    Punjab: { urbanDensity: 142, ruralDensity: 68, totalSubs: 42000000, dataUsage: 22.8, fiveG: 16 },
    Haryana: { urbanDensity: 138, ruralDensity: 55, totalSubs: 35000000, dataUsage: 21.5, fiveG: 14 },
    Bihar: { urbanDensity: 85, ruralDensity: 35, totalSubs: 105000000, dataUsage: 14.2, fiveG: 4 },
  };

  // Operator market shares (vary by circle)
  const operatorShares: Record<string, Record<string, number>> = {
    Jio: {
      default: 0.38,
      Maharashtra: 0.42,
      Gujarat: 0.45,
      Delhi: 0.35,
      Kerala: 0.32,
      Bihar: 0.44,
    },
    Airtel: {
      default: 0.32,
      Maharashtra: 0.30,
      Karnataka: 0.38,
      Delhi: 0.38,
      'Tamil Nadu': 0.35,
    },
    Vi: {
      default: 0.20,
      Maharashtra: 0.22,
      Gujarat: 0.18,
      Kerala: 0.25,
    },
    BSNL: {
      default: 0.10,
      Kerala: 0.18,
      'Andhra Pradesh': 0.12,
      'West Bengal': 0.14,
    },
  };

  for (const quarter of quarters) {
    for (const circle of TELECOM_CIRCLES) {
      const baseData = circleData[circle];
      if (!baseData) continue;

      for (const operator of OPERATORS) {
        const shareMap = operatorShares[operator];
        const share = shareMap[circle] || shareMap.default;

        // Device tier distribution varies by operator
        const deviceTiers = getDeviceTierDistribution(operator, circle);

        for (const deviceTier of deviceTiers) {
          const record = generateTelecomRecord(
            circle,
            operator,
            baseData,
            share,
            deviceTier.tier,
            deviceTier.share,
            quarter
          );
          records.push(record);
        }
      }
    }
  }

  return records;
}

function getDeviceTierDistribution(
  operator: string,
  circle: string
): Array<{ tier: string; share: number }> {
  // Jio has more budget devices, Airtel more premium
  const distributions: Record<string, Array<{ tier: string; share: number }>> = {
    Jio: [
      { tier: 'Premium', share: 0.15 },
      { tier: 'Mid-Range', share: 0.35 },
      { tier: 'Budget', share: 0.40 },
      { tier: 'Feature Phone', share: 0.10 },
    ],
    Airtel: [
      { tier: 'Premium', share: 0.28 },
      { tier: 'Mid-Range', share: 0.42 },
      { tier: 'Budget', share: 0.25 },
      { tier: 'Feature Phone', share: 0.05 },
    ],
    Vi: [
      { tier: 'Premium', share: 0.22 },
      { tier: 'Mid-Range', share: 0.38 },
      { tier: 'Budget', share: 0.32 },
      { tier: 'Feature Phone', share: 0.08 },
    ],
    BSNL: [
      { tier: 'Premium', share: 0.08 },
      { tier: 'Mid-Range', share: 0.25 },
      { tier: 'Budget', share: 0.42 },
      { tier: 'Feature Phone', share: 0.25 },
    ],
  };

  // Metros have higher premium share
  const isMetro = ['Delhi', 'Maharashtra', 'Karnataka', 'Tamil Nadu'].includes(circle);
  const dist = distributions[operator] || distributions.Jio;

  if (isMetro) {
    return dist.map((d) => ({
      tier: d.tier,
      share: d.tier === 'Premium' ? d.share * 1.3 : d.share * 0.9,
    }));
  }

  return dist;
}

function generateTelecomRecord(
  circle: string,
  operator: string,
  baseData: {
    urbanDensity: number;
    ruralDensity: number;
    totalSubs: number;
    dataUsage: number;
    fiveG: number;
  },
  operatorShare: number,
  deviceTier: string,
  deviceShare: number,
  quarter: string
): TelecomRecord {
  // Calculate subscribers for this operator-device combo
  const operatorSubs = Math.round(baseData.totalSubs * operatorShare);
  const tierSubs = Math.round(operatorSubs * deviceShare);

  // Adjust data usage by device tier
  const dataMultiplier: Record<string, number> = {
    Premium: 1.8,
    'Mid-Range': 1.2,
    Budget: 0.8,
    'Feature Phone': 0.3,
  };

  // Adjust 5G penetration by operator and tier
  const fiveGMultiplier: Record<string, number> = {
    Jio: 1.3,
    Airtel: 1.4,
    Vi: 0.6,
    BSNL: 0.1,
  };

  const tierFiveGMultiplier: Record<string, number> = {
    Premium: 2.5,
    'Mid-Range': 1.0,
    Budget: 0.2,
    'Feature Phone': 0,
  };

  // Q1-2025 has slightly higher metrics than Q4-2024
  const quarterMultiplier = quarter === 'Q1-2025' ? 1.05 : 1.0;

  const urbanDensity = Math.round(
    baseData.urbanDensity * operatorShare * quarterMultiplier * (0.9 + Math.random() * 0.2) * 100
  ) / 100;
  const ruralDensity = Math.round(
    baseData.ruralDensity * operatorShare * quarterMultiplier * (0.85 + Math.random() * 0.3) * 100
  ) / 100;
  const avgDataUsage = Math.round(
    baseData.dataUsage * (dataMultiplier[deviceTier] || 1) * quarterMultiplier * (0.9 + Math.random() * 0.2) * 100
  ) / 100;
  const fiveGPenetration = Math.min(
    100,
    Math.round(
      baseData.fiveG *
        (fiveGMultiplier[operator] || 1) *
        (tierFiveGMultiplier[deviceTier] || 0) *
        quarterMultiplier *
        (0.8 + Math.random() * 0.4) *
        100
    ) / 100
  );

  return {
    telecom_circle: circle,
    urban_tele_density: urbanDensity,
    rural_tele_density: ruralDensity,
    wireless_subscribers: tierSubs,
    avg_data_usage_gb: avgDataUsage,
    device_tier: deviceTier,
    fiveg_penetration: fiveGPenetration,
    quarter,
  };
}

// ============================================================================
// Database Seeding Functions
// ============================================================================

/**
 * Seed TGI demographic data
 */
export async function seedTGI(sql: NeonQueryFunction<false, false>): Promise<number> {
  const records = generateTGIData();
  let inserted = 0;

  console.log(`Inserting ${records.length} TGI records...`);

  for (const record of records) {
    await sql`
      INSERT INTO demographic_tgi (
        age_group, gender, nccs_class, geography, platform,
        time_spent_min, content_preference, ad_receptivity_score, brand_data
      )
      VALUES (
        ${record.age_group}, ${record.gender}, ${record.nccs_class}, ${record.geography},
        ${record.platform}, ${record.time_spent_min}, ${record.content_preference},
        ${record.ad_receptivity_score}, ${JSON.stringify(record.brand_data)}
      )
    `;
    inserted++;

    if (inserted % 50 === 0) {
      console.log(`  Inserted ${inserted}/${records.length} TGI records`);
    }
  }

  console.log(`✓ Inserted ${inserted} TGI records`);
  return inserted;
}

/**
 * Seed Telecom demographic data
 */
export async function seedTelecom(sql: NeonQueryFunction<false, false>): Promise<number> {
  const records = generateTelecomData();
  let inserted = 0;

  console.log(`Inserting ${records.length} Telecom records...`);

  for (const record of records) {
    await sql`
      INSERT INTO demographic_telecom (
        telecom_circle, urban_tele_density, rural_tele_density,
        wireless_subscribers, avg_data_usage_gb, device_tier,
        fiveg_penetration, quarter
      )
      VALUES (
        ${record.telecom_circle}, ${record.urban_tele_density}, ${record.rural_tele_density},
        ${record.wireless_subscribers}, ${record.avg_data_usage_gb}, ${record.device_tier},
        ${record.fiveg_penetration}, ${record.quarter}
      )
    `;
    inserted++;

    if (inserted % 50 === 0) {
      console.log(`  Inserted ${inserted}/${records.length} Telecom records`);
    }
  }

  console.log(`✓ Inserted ${inserted} Telecom records`);
  return inserted;
}

// ============================================================================
// CLI Runner
// ============================================================================

async function main() {
  const connectionString = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;

  if (!connectionString) {
    console.error('Error: DATABASE_URL or NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const seedType = args[0] || 'all';

  console.log('='.repeat(60));
  console.log('TGI + Telecom Seed Data Generator');
  console.log('='.repeat(60));

  const sql = neon(connectionString);

  try {
    if (seedType === 'tgi' || seedType === 'all') {
      await seedTGI(sql);
    }

    if (seedType === 'telecom' || seedType === 'all') {
      await seedTelecom(sql);
    }

    console.log('='.repeat(60));
    console.log('Seeding completed successfully!');
    console.log('='.repeat(60));
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (require.main === module) {
  main();
}
