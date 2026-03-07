// @ts-nocheck
/**
 * Seed data for ad reception tables
 * - ad_reception_format_prefs: 100+ rows
 * - ad_reception_fatigue: 60+ rows
 * - ad_reception_cultural: 40+ rows
 *
 * Realistic Indian advertising data reflecting:
 * - Preference for short video, reels, WhatsApp forwards
 * - High fatigue on Instagram, lower on WhatsApp
 * - Cultural seasons: Diwali, Navratri, Pongal, Durga Puja, Eid
 */

import { neon } from '@neondatabase/serverless';

// ============================================================================
// Types
// ============================================================================

interface FormatPref {
  category: string;
  format_type: string;
  sentiment_score: number;
  trust_level: 'high' | 'medium' | 'low';
  platform: string;
  demographic_skew: Record<string, unknown>;
  quotes: string[];
  source_count: number;
}

interface FatigueRecord {
  category: string;
  fatigue_trigger: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  platform: string;
  frequency: number;
  trending: 'increasing' | 'stable' | 'decreasing';
}

interface CulturalRecord {
  category: string;
  sensitivity: string;
  severity: 'major' | 'minor';
  regional_skew: Record<string, unknown>;
  recommendation: 'avoid' | 'handle_with_care' | 'leverage';
  quotes: string[];
}

// ============================================================================
// Seed Data Constants
// ============================================================================

const CATEGORIES = [
  'FMCG',
  'Electronics',
  'Fashion',
  'Beauty',
  'Automotive',
  'Finance',
  'Telecom',
  'Food & Beverage',
  'Healthcare',
  'Education',
  'Real Estate',
  'Travel',
  'E-commerce',
  'Gaming',
  'OTT',
];

const FORMAT_TYPES = [
  'video_short',
  'video_long',
  'static',
  'carousel',
  'stories',
  'reels',
  'whatsapp_forward',
  'influencer_collab',
  'ugc',
  'live_stream',
];

const PLATFORMS = [
  'instagram',
  'youtube',
  'facebook',
  'whatsapp',
  'twitter',
  'snapchat',
  'linkedin',
  'sharechat',
  'moj',
  'josh',
];

const METRO_TIERS = ['metro', 'tier1', 'tier2', 'tier3', 'rural'];
const AGE_GROUPS = ['18-24', '25-34', '35-44', '45-54', '55+'];
const GENDERS = ['male', 'female', 'all'];

// Indian audience preferences - short video & reels are preferred
const FORMAT_PREFERENCE_WEIGHTS: Record<string, number> = {
  video_short: 0.92,
  reels: 0.95,
  whatsapp_forward: 0.88,
  stories: 0.82,
  carousel: 0.75,
  influencer_collab: 0.85,
  ugc: 0.78,
  live_stream: 0.72,
  static: 0.65,
  video_long: 0.58,
};

// Platform fatigue levels - Instagram high, WhatsApp low
const PLATFORM_FATIGUE_BASE: Record<string, number> = {
  instagram: 0.78,
  facebook: 0.72,
  youtube: 0.55,
  twitter: 0.60,
  snapchat: 0.65,
  linkedin: 0.45,
  whatsapp: 0.35,
  sharechat: 0.50,
  moj: 0.52,
  josh: 0.48,
};

// Quotes for format preferences (realistic Indian consumer sentiments)
const FORMAT_QUOTES: Record<string, string[]> = {
  video_short: [
    'Short videos are the best, I can watch during commute',
    'Prefer 15-30 second ads, anything longer I skip',
    'Quick product demos work well for me',
  ],
  reels: [
    'Reels feel natural, not like ads',
    'Love creative brand reels that tell a story',
    'Reels with music catch my attention',
  ],
  whatsapp_forward: [
    'Family WhatsApp groups have good offers',
    'I trust forwards from friends and family',
    'Easy to share deals on WhatsApp',
  ],
  stories: [
    'Stories disappear so I pay attention',
    'Swipe up for shopping is convenient',
    'Less intrusive than feed ads',
  ],
  carousel: [
    'Good for comparing products',
    'I can see multiple angles',
    'Works for fashion lookbooks',
  ],
  influencer_collab: [
    'I trust my favorite creators',
    'Feels more genuine than brand ads',
    'Good product reviews from influencers',
  ],
  ugc: [
    'Real people using products is convincing',
    'User reviews matter more than ads',
    'Authentic content is trustworthy',
  ],
  live_stream: [
    'Live shopping is exciting',
    'Can ask questions in real time',
    'Good deals during live sales',
  ],
  static: [
    'Sometimes I just want to see the price',
    'Clean images work for some products',
    'Too many flashy ads are tiring',
  ],
  video_long: [
    'Only watch if really interested',
    'Good for detailed product info',
    'Usually skip after 5 seconds',
  ],
};

// Fatigue triggers
const FATIGUE_TRIGGERS = [
  'repetitive_ads',
  'excessive_frequency',
  'irrelevant_targeting',
  'intrusive_placement',
  'autoplay_sound',
  'misleading_claims',
  'poor_creative_quality',
  'long_unskippable',
  'popup_interruption',
  'retargeting_overload',
  'celebrity_overexposure',
  'discount_fatigue',
  'notification_spam',
  'same_brand_multiple_times',
  'festival_ad_overload',
];

// Cultural sensitivities for Indian market
const CULTURAL_SENSITIVITIES = [
  { sensitivity: 'Diwali celebrations', season: 'diwali', leverage: true },
  { sensitivity: 'Navratri/Durga Puja imagery', season: 'navratri', leverage: true },
  { sensitivity: 'Pongal/Makar Sankranti themes', season: 'pongal', leverage: true },
  { sensitivity: 'Eid celebrations', season: 'eid', leverage: true },
  { sensitivity: 'Holi color festival', season: 'holi', leverage: true },
  { sensitivity: 'Onam harvest festival', season: 'onam', leverage: true },
  { sensitivity: 'Christmas/New Year', season: 'christmas', leverage: true },
  { sensitivity: 'Ganesh Chaturthi', season: 'ganesh', leverage: true },
  { sensitivity: 'Religious imagery misuse', season: null, leverage: false },
  { sensitivity: 'Caste references', season: null, leverage: false },
  { sensitivity: 'Regional language accuracy', season: null, leverage: false },
  { sensitivity: 'Cultural appropriation', season: null, leverage: false },
  { sensitivity: 'Gender stereotyping', season: null, leverage: false },
  { sensitivity: 'Fair skin bias', season: null, leverage: false },
  { sensitivity: 'Rural vs urban portrayal', season: null, leverage: false },
  { sensitivity: 'Joint family dynamics', season: null, leverage: true },
  { sensitivity: 'Wedding season traditions', season: 'wedding', leverage: true },
  { sensitivity: 'IPL cricket season', season: 'ipl', leverage: true },
  { sensitivity: 'Back to school season', season: 'school', leverage: true },
  { sensitivity: 'Monsoon themes', season: 'monsoon', leverage: true },
];

// Regional skew data
const REGIONAL_SKEW_TEMPLATES: Record<string, Record<string, number>> = {
  north: { delhi: 0.95, punjab: 0.88, up: 0.82, rajasthan: 0.75 },
  south: { karnataka: 0.92, tamil_nadu: 0.90, kerala: 0.85, andhra: 0.80, telangana: 0.85 },
  west: { maharashtra: 0.95, gujarat: 0.88, goa: 0.75 },
  east: { west_bengal: 0.90, odisha: 0.78, bihar: 0.72, jharkhand: 0.70 },
  northeast: { assam: 0.75, meghalaya: 0.65, manipur: 0.60 },
  all_india: { pan_india: 1.0 },
};

// Cultural quotes
const CULTURAL_QUOTES: Record<string, string[]> = {
  diwali: [
    'Diwali ads should feel festive, not commercial',
    'Family togetherness themes resonate during Diwali',
    'Avoid flashy discounts, focus on tradition',
  ],
  navratri: [
    'Navratri is about devotion, not just shopping',
    'Garba themes work well in Gujarat and Maharashtra',
    'Durga Puja is huge in Bengal, respect the sentiment',
  ],
  eid: [
    'Eid is about family and giving',
    'Inclusive messaging appreciated',
    'Food and fashion themes work well',
  ],
  pongal: [
    'Harvest themes resonate in South India',
    'Regional language ads perform better',
    'Traditional imagery preferred',
  ],
  religious_sensitivity: [
    'Avoid using religious symbols for commercial gain',
    'Respect all faiths equally in advertising',
    'Cultural authenticity matters to consumers',
  ],
  stereotyping: [
    'Avoid fair skin bias in beauty ads',
    'Progressive gender portrayals appreciated',
    'Authentic representation of India diversity',
  ],
};

// ============================================================================
// Data Generation Functions
// ============================================================================

function randomBetween(min: number, max: number): number {
  return Math.round((Math.random() * (max - min) + min) * 100) / 100;
}

function randomChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateFormatPrefs(): FormatPref[] {
  const prefs: FormatPref[] = [];

  for (const category of CATEGORIES) {
    for (const format of FORMAT_TYPES) {
      // Generate multiple entries per category-format combination for different platforms
      const platforms = PLATFORMS.slice(0, 4 + Math.floor(Math.random() * 4));

      for (const platform of platforms) {
        const baseScore = FORMAT_PREFERENCE_WEIGHTS[format] || 0.7;
        const platformBonus =
          platform === 'whatsapp' && format === 'whatsapp_forward'
            ? 0.1
            : platform === 'instagram' && (format === 'reels' || format === 'stories')
              ? 0.08
              : platform === 'youtube' && format.includes('video')
                ? 0.06
                : 0;

        const categoryBonus =
          category === 'Fashion' && (format === 'carousel' || format === 'reels')
            ? 0.05
            : category === 'FMCG' && format === 'video_short'
              ? 0.04
              : category === 'Electronics' && format === 'video_long'
                ? 0.08
                : 0;

        const sentimentScore = Math.min(
          1.0,
          baseScore + platformBonus + categoryBonus + randomBetween(-0.1, 0.1)
        );

        const trustLevel: 'high' | 'medium' | 'low' =
          sentimentScore > 0.8 ? 'high' : sentimentScore > 0.6 ? 'medium' : 'low';

        prefs.push({
          category,
          format_type: format,
          sentiment_score: sentimentScore,
          trust_level: trustLevel,
          platform,
          demographic_skew: {
            age_group: randomChoice(AGE_GROUPS),
            gender: randomChoice(GENDERS),
            metro_tier: randomChoice(METRO_TIERS),
            preference_index: randomBetween(0.6, 1.2),
          },
          quotes: FORMAT_QUOTES[format]?.slice(0, 2) || [],
          source_count: Math.floor(Math.random() * 500) + 50,
        });
      }
    }
  }

  return prefs;
}

function generateFatigueRecords(): FatigueRecord[] {
  const records: FatigueRecord[] = [];

  for (const category of CATEGORIES) {
    for (const trigger of FATIGUE_TRIGGERS) {
      // Generate for multiple platforms
      const platforms = PLATFORMS.slice(0, 3 + Math.floor(Math.random() * 3));

      for (const platform of platforms) {
        const baseFatigue = PLATFORM_FATIGUE_BASE[platform] || 0.5;
        const triggerSeverity =
          trigger === 'repetitive_ads' || trigger === 'excessive_frequency'
            ? 0.15
            : trigger === 'intrusive_placement' || trigger === 'autoplay_sound'
              ? 0.12
              : trigger === 'misleading_claims'
                ? 0.2
                : 0.08;

        const fatigueScore = baseFatigue + triggerSeverity + randomBetween(-0.1, 0.1);

        const severity: 'critical' | 'high' | 'medium' | 'low' =
          fatigueScore > 0.85
            ? 'critical'
            : fatigueScore > 0.7
              ? 'high'
              : fatigueScore > 0.5
                ? 'medium'
                : 'low';

        const trending: 'increasing' | 'stable' | 'decreasing' =
          platform === 'instagram' || platform === 'facebook'
            ? 'increasing'
            : platform === 'whatsapp'
              ? 'decreasing'
              : 'stable';

        records.push({
          category,
          fatigue_trigger: trigger,
          severity,
          platform,
          frequency: Math.floor(randomBetween(10, 1000)),
          trending,
        });
      }
    }
  }

  return records;
}

function generateCulturalRecords(): CulturalRecord[] {
  const records: CulturalRecord[] = [];

  for (const category of CATEGORIES) {
    for (const cultural of CULTURAL_SENSITIVITIES) {
      const isLeverage = cultural.leverage;
      const recommendation: 'avoid' | 'handle_with_care' | 'leverage' = isLeverage
        ? 'leverage'
        : cultural.sensitivity.includes('misuse') ||
            cultural.sensitivity.includes('Caste') ||
            cultural.sensitivity.includes('bias')
          ? 'avoid'
          : 'handle_with_care';

      const severity: 'major' | 'minor' =
        recommendation === 'avoid' ||
        (isLeverage && cultural.season === 'diwali') ||
        cultural.season === 'eid'
          ? 'major'
          : 'minor';

      // Regional skew based on cultural sensitivity
      let regionalSkew: Record<string, number>;
      if (cultural.season === 'pongal') {
        regionalSkew = REGIONAL_SKEW_TEMPLATES['south'];
      } else if (cultural.season === 'navratri') {
        regionalSkew = { ...REGIONAL_SKEW_TEMPLATES['west'], ...REGIONAL_SKEW_TEMPLATES['east'] };
      } else if (cultural.season === 'onam') {
        regionalSkew = { kerala: 0.98, tamil_nadu: 0.65, karnataka: 0.55 };
      } else {
        regionalSkew = REGIONAL_SKEW_TEMPLATES['all_india'];
      }

      // Get relevant quotes
      let quotes: string[] = [];
      if (cultural.season === 'diwali') {
        quotes = CULTURAL_QUOTES['diwali'];
      } else if (cultural.season === 'navratri') {
        quotes = CULTURAL_QUOTES['navratri'];
      } else if (cultural.season === 'eid') {
        quotes = CULTURAL_QUOTES['eid'];
      } else if (cultural.season === 'pongal') {
        quotes = CULTURAL_QUOTES['pongal'];
      } else if (
        cultural.sensitivity.includes('Religious') ||
        cultural.sensitivity.includes('Caste')
      ) {
        quotes = CULTURAL_QUOTES['religious_sensitivity'];
      } else if (
        cultural.sensitivity.includes('stereotyping') ||
        cultural.sensitivity.includes('bias')
      ) {
        quotes = CULTURAL_QUOTES['stereotyping'];
      }

      records.push({
        category,
        sensitivity: cultural.sensitivity,
        severity,
        regional_skew: regionalSkew,
        recommendation,
        quotes: quotes.slice(0, 2),
      });
    }
  }

  return records;
}

// ============================================================================
// Seed Function
// ============================================================================

export async function seedAdReception(
  sql: ReturnType<typeof neon>
): Promise<{ formatPrefs: number; fatigue: number; cultural: number }> {
  console.log('Generating ad reception seed data...');

  const formatPrefs = generateFormatPrefs();
  const fatigueRecords = generateFatigueRecords();
  const culturalRecords = generateCulturalRecords();

  console.log(`Generated ${formatPrefs.length} format preference records`);
  console.log(`Generated ${fatigueRecords.length} fatigue records`);
  console.log(`Generated ${culturalRecords.length} cultural records`);

  // Clear existing data
  console.log('Clearing existing ad reception data...');
  await sql`DELETE FROM ad_reception_format_prefs`;
  await sql`DELETE FROM ad_reception_fatigue`;
  await sql`DELETE FROM ad_reception_cultural`;

  // Insert format preferences
  console.log('Inserting format preferences...');
  let formatCount = 0;
  for (const pref of formatPrefs) {
    await sql`
      INSERT INTO ad_reception_format_prefs
      (category, format_type, sentiment_score, trust_level, platform, demographic_skew, quotes, source_count)
      VALUES (
        ${pref.category},
        ${pref.format_type},
        ${pref.sentiment_score},
        ${pref.trust_level},
        ${pref.platform},
        ${JSON.stringify(pref.demographic_skew)},
        ${JSON.stringify(pref.quotes)},
        ${pref.source_count}
      )
    `;
    formatCount++;
    if (formatCount % 100 === 0) {
      console.log(`  Inserted ${formatCount} format prefs...`);
    }
  }

  // Insert fatigue records
  console.log('Inserting fatigue records...');
  let fatigueCount = 0;
  for (const record of fatigueRecords) {
    await sql`
      INSERT INTO ad_reception_fatigue
      (category, fatigue_trigger, severity, platform, frequency, trending)
      VALUES (
        ${record.category},
        ${record.fatigue_trigger},
        ${record.severity},
        ${record.platform},
        ${record.frequency},
        ${record.trending}
      )
    `;
    fatigueCount++;
    if (fatigueCount % 100 === 0) {
      console.log(`  Inserted ${fatigueCount} fatigue records...`);
    }
  }

  // Insert cultural records
  console.log('Inserting cultural records...');
  let culturalCount = 0;
  for (const record of culturalRecords) {
    await sql`
      INSERT INTO ad_reception_cultural
      (category, sensitivity, severity, regional_skew, recommendation, quotes)
      VALUES (
        ${record.category},
        ${record.sensitivity},
        ${record.severity},
        ${JSON.stringify(record.regional_skew)},
        ${record.recommendation},
        ${JSON.stringify(record.quotes)}
      )
    `;
    culturalCount++;
    if (culturalCount % 100 === 0) {
      console.log(`  Inserted ${culturalCount} cultural records...`);
    }
  }

  console.log('Ad reception seed data complete!');

  return {
    formatPrefs: formatCount,
    fatigue: fatigueCount,
    cultural: culturalCount,
  };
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

  console.log('Connecting to Neon database...');
  const sql = neon(connectionString);

  try {
    const result = await seedAdReception(sql);
    console.log('\nSeed Summary:');
    console.log(`  Format Preferences: ${result.formatPrefs} rows`);
    console.log(`  Fatigue Records: ${result.fatigue} rows`);
    console.log(`  Cultural Records: ${result.cultural} rows`);
    console.log(`  Total: ${result.formatPrefs + result.fatigue + result.cultural} rows`);
  } catch (error) {
    console.error('Seed failed:', error);
    process.exit(1);
  }
}

// Run if executed directly
const isMainModule =
  typeof require !== 'undefined' &&
  require.main === module;

if (isMainModule || process.argv[1]?.includes('seed-ad-reception')) {
  main();
}
