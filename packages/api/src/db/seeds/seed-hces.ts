// @ts-nocheck
import { neon, NeonQueryFunction } from '@neondatabase/serverless';

const STATES = [
  'Maharashtra',
  'Karnataka',
  'Tamil Nadu',
  'Delhi',
  'West Bengal',
  'Uttar Pradesh',
  'Bihar',
  'Jharkhand',
  'Rajasthan',
  'Gujarat',
];

const CATEGORIES = [
  'personal_care',
  'food_supplements',
  'cleaning_products',
  'health_drinks',
  'protein_powder',
  'ayurvedic_supplements',
];

const NCCS_CLASSES = ['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2', 'D', 'E1', 'E2'];

interface HCESRow {
  state: string;
  rural_urban: 'rural' | 'urban';
  nccs_class: string;
  category: string;
  avg_monthly_spend: number;
  household_count: number;
  income_decile: number;
}

// Base spending ranges by category (urban, decile 5)
const BASE_SPEND: Record<string, { min: number; max: number }> = {
  personal_care: { min: 200, max: 800 },
  food_supplements: { min: 150, max: 600 },
  cleaning_products: { min: 100, max: 400 },
  health_drinks: { min: 80, max: 350 },
  protein_powder: { min: 300, max: 1500 },
  ayurvedic_supplements: { min: 100, max: 500 },
};

// State-level multipliers (relative economic development)
const STATE_MULTIPLIERS: Record<string, number> = {
  Maharashtra: 1.15,
  Karnataka: 1.1,
  'Tamil Nadu': 1.08,
  Delhi: 1.25,
  'West Bengal': 0.95,
  'Uttar Pradesh': 0.85,
  Bihar: 0.7,
  Jharkhand: 0.75,
  Rajasthan: 0.88,
  Gujarat: 1.05,
};

// Household counts by state (in thousands, approximate)
const STATE_HOUSEHOLDS: Record<string, number> = {
  Maharashtra: 28500,
  Karnataka: 15200,
  'Tamil Nadu': 20100,
  Delhi: 4200,
  'West Bengal': 22500,
  'Uttar Pradesh': 38000,
  Bihar: 21000,
  Jharkhand: 7500,
  Rajasthan: 14800,
  Gujarat: 14500,
};

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function generateSpend(
  category: string,
  state: string,
  ruralUrban: 'rural' | 'urban',
  decile: number,
  rand: () => number
): number {
  const base = BASE_SPEND[category];
  const stateMultiplier = STATE_MULTIPLIERS[state];
  const urbanMultiplier = ruralUrban === 'urban' ? 1.0 : 0.6;
  const decileMultiplier = 0.3 + (decile / 10) * 1.4; // decile 1 = 0.44x, decile 10 = 1.7x

  const midpoint = (base.min + base.max) / 2;
  const variance = (base.max - base.min) / 4;
  const randomFactor = 1 + (rand() - 0.5) * 0.3;

  const spend = midpoint * stateMultiplier * urbanMultiplier * decileMultiplier * randomFactor + (rand() - 0.5) * variance;

  return Math.round(Math.max(base.min * 0.3, spend) * 100) / 100;
}

function generateHouseholdCount(
  state: string,
  ruralUrban: 'rural' | 'urban',
  decile: number,
  rand: () => number
): number {
  const baseHouseholds = STATE_HOUSEHOLDS[state];
  const ruralSplit = ruralUrban === 'rural' ? 0.65 : 0.35;

  // Distribution across deciles (bell curve-ish, slightly right-skewed)
  const decileWeights = [0.06, 0.08, 0.1, 0.12, 0.13, 0.13, 0.12, 0.1, 0.09, 0.07];
  const decileWeight = decileWeights[decile - 1];

  const households = baseHouseholds * ruralSplit * decileWeight * (0.8 + rand() * 0.4);
  return Math.round(households);
}

function getNccsClass(decile: number, ruralUrban: 'rural' | 'urban', rand: () => number): string {
  // Map income decile to NCCS class with some variance
  const urbanMapping: Record<number, string[]> = {
    1: ['E1', 'E2'],
    2: ['E1', 'D'],
    3: ['D', 'E1'],
    4: ['C2', 'D'],
    5: ['C1', 'C2'],
    6: ['B2', 'C1'],
    7: ['B1', 'B2'],
    8: ['A3', 'B1'],
    9: ['A2', 'A3'],
    10: ['A1', 'A2'],
  };

  const ruralMapping: Record<number, string[]> = {
    1: ['E2', 'E1'],
    2: ['E1', 'E2'],
    3: ['D', 'E1'],
    4: ['D', 'C2'],
    5: ['C2', 'D'],
    6: ['C1', 'C2'],
    7: ['C1', 'B2'],
    8: ['B2', 'C1'],
    9: ['B1', 'B2'],
    10: ['A3', 'B1'],
  };

  const mapping = ruralUrban === 'urban' ? urbanMapping : ruralMapping;
  const options = mapping[decile];
  return options[Math.floor(rand() * options.length)];
}

function generateRows(): HCESRow[] {
  const rows: HCESRow[] = [];
  const rand = seededRandom(42);

  for (const state of STATES) {
    for (const ruralUrban of ['rural', 'urban'] as const) {
      for (const category of CATEGORIES) {
        // Generate data for select deciles to reach ~200+ rows
        // We'll do deciles 1, 3, 5, 7, 10 for each combo
        const deciles = [1, 3, 5, 7, 10];

        for (const decile of deciles) {
          rows.push({
            state,
            rural_urban: ruralUrban,
            nccs_class: getNccsClass(decile, ruralUrban, rand),
            category,
            avg_monthly_spend: generateSpend(category, state, ruralUrban, decile, rand),
            household_count: generateHouseholdCount(state, ruralUrban, decile, rand),
            income_decile: decile,
          });
        }
      }
    }
  }

  return rows;
}

export async function seedHCES(sql: NeonQueryFunction<false, false>): Promise<number> {
  const rows = generateRows();
  let inserted = 0;

  // Clear existing data
  await sql`DELETE FROM demographic_hces`;

  // Insert in batches of 50
  const batchSize = 50;
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);

    for (const row of batch) {
      await sql`
        INSERT INTO demographic_hces (state, rural_urban, nccs_class, category, avg_monthly_spend, household_count, income_decile)
        VALUES (${row.state}, ${row.rural_urban}, ${row.nccs_class}, ${row.category}, ${row.avg_monthly_spend}, ${row.household_count}, ${row.income_decile})
      `;
      inserted++;
    }
  }

  return inserted;
}

async function runSeed(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    console.error('DATABASE_URL environment variable is required');
    process.exit(1);
  }

  console.log('Starting HCES seed...');

  const sql = neon(connectionString);
  const count = await seedHCES(sql);

  console.log(`Seeded ${count} HCES demographic records`);
  console.log('States:', STATES.length);
  console.log('Categories:', CATEGORIES.length);
  console.log('Rural/Urban: 2');
  console.log('Deciles sampled: 5 (1, 3, 5, 7, 10)');
}

if (process.argv[1]?.includes('seed-hces')) {
  runSeed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
