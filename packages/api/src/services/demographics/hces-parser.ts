/**
 * HCES (Household Consumer Expenditure Survey) Parser
 * Parses NSSO HCES CSV/fixed-width microdata format
 */

import type { DemographicHCES } from '@synthetica/shared';

/** All 28 Indian states + 8 Union Territories */
export const INDIAN_STATES = [
  // States (28)
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  // Union Territories (8)
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const;

export type IndianState = (typeof INDIAN_STATES)[number];

/** NSSO state codes to state names */
export const NSSO_STATE_CODES: Record<string, IndianState> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Dadra and Nagar Haveli and Daman and Diu',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Ladakh',
};

/** NCCS (National Consumer Classification System) categories */
export const NCCS_CATEGORIES = ['A1', 'A2', 'B1', 'B2', 'C', 'D', 'E'] as const;
export type NCCSCategory = (typeof NCCS_CATEGORIES)[number];

/** Synthetica product categories */
export type SyntheticaCategory =
  | 'personal_care'
  | 'supplements'
  | 'food'
  | 'electronics'
  | 'clothing'
  | 'household'
  | 'health'
  | 'education'
  | 'transport'
  | 'entertainment'
  | 'other';

/**
 * HCES item code ranges mapped to Synthetica categories
 * Based on NSSO item classification
 */
export const HCES_CATEGORY_MAP: Record<string, SyntheticaCategory> = {
  // Personal care items (HCES codes 500-599)
  '501': 'personal_care', // Toilet soap
  '502': 'personal_care', // Toothpaste/powder
  '503': 'personal_care', // Cosmetics
  '504': 'personal_care', // Hair oil
  '505': 'personal_care', // Shampoo
  '506': 'personal_care', // Shaving blades
  '507': 'personal_care', // Talcum powder
  '508': 'personal_care', // Deodorant
  '509': 'personal_care', // Face cream
  '510': 'personal_care', // Other toiletries

  // Supplements & health items (HCES codes 600-699)
  '601': 'supplements', // Vitamins
  '602': 'supplements', // Health supplements
  '603': 'supplements', // Protein powder
  '604': 'supplements', // Ayurvedic supplements
  '605': 'health', // OTC medicines
  '606': 'health', // Medical equipment
  '607': 'health', // Doctor fees
  '608': 'health', // Hospital charges
  '609': 'health', // Lab tests

  // Food items (HCES codes 100-199)
  '101': 'food', // Rice
  '102': 'food', // Wheat
  '103': 'food', // Other cereals
  '104': 'food', // Pulses
  '105': 'food', // Vegetables
  '106': 'food', // Fruits
  '107': 'food', // Milk & dairy
  '108': 'food', // Meat & fish
  '109': 'food', // Eggs
  '110': 'food', // Edible oil
  '111': 'food', // Sugar
  '112': 'food', // Salt & spices
  '113': 'food', // Beverages
  '114': 'food', // Processed food
  '115': 'food', // Snacks

  // Electronics (HCES codes 700-799)
  '701': 'electronics', // Mobile phone
  '702': 'electronics', // TV
  '703': 'electronics', // Computer/laptop
  '704': 'electronics', // Refrigerator
  '705': 'electronics', // Washing machine
  '706': 'electronics', // Air conditioner
  '707': 'electronics', // Mixer/grinder
  '708': 'electronics', // Fan
  '709': 'electronics', // Other appliances

  // Clothing (HCES codes 300-399)
  '301': 'clothing', // Men's clothing
  '302': 'clothing', // Women's clothing
  '303': 'clothing', // Children's clothing
  '304': 'clothing', // Footwear
  '305': 'clothing', // Bedding
  '306': 'clothing', // Tailoring charges

  // Household items (HCES codes 400-499)
  '401': 'household', // Furniture
  '402': 'household', // Crockery
  '403': 'household', // Cooking utensils
  '404': 'household', // Cleaning supplies
  '405': 'household', // Rent
  '406': 'household', // Electricity
  '407': 'household', // Water charges
  '408': 'household', // LPG/fuel

  // Education (HCES codes 800-899)
  '801': 'education', // School fees
  '802': 'education', // Books
  '803': 'education', // Stationery
  '804': 'education', // Tuition
  '805': 'education', // Coaching

  // Transport (HCES codes 900-999)
  '901': 'transport', // Public transport
  '902': 'transport', // Petrol/diesel
  '903': 'transport', // Vehicle maintenance
  '904': 'transport', // Auto/taxi fares

  // Entertainment (HCES codes 200-299)
  '201': 'entertainment', // Cinema
  '202': 'entertainment', // Cable/DTH
  '203': 'entertainment', // Internet
  '204': 'entertainment', // Newspapers
  '205': 'entertainment', // Magazines
  '206': 'entertainment', // Recreation
};

/** Get category for an HCES item code */
function getCategory(itemCode: string): SyntheticaCategory {
  // Direct lookup
  if (HCES_CATEGORY_MAP[itemCode]) {
    return HCES_CATEGORY_MAP[itemCode];
  }

  // Range-based lookup
  const code = parseInt(itemCode, 10);
  if (code >= 100 && code < 200) return 'food';
  if (code >= 200 && code < 300) return 'entertainment';
  if (code >= 300 && code < 400) return 'clothing';
  if (code >= 400 && code < 500) return 'household';
  if (code >= 500 && code < 600) return 'personal_care';
  if (code >= 600 && code < 700) return 'supplements';
  if (code >= 700 && code < 800) return 'electronics';
  if (code >= 800 && code < 900) return 'education';
  if (code >= 900 && code < 1000) return 'transport';

  return 'other';
}

/** Determine NCCS category from MPCE (Monthly Per Capita Expenditure) */
function determineNCCS(mpce: number, isUrban: boolean): NCCSCategory {
  // NCCS thresholds differ by rural/urban
  if (isUrban) {
    if (mpce >= 50000) return 'A1';
    if (mpce >= 30000) return 'A2';
    if (mpce >= 20000) return 'B1';
    if (mpce >= 10000) return 'B2';
    if (mpce >= 5000) return 'C';
    if (mpce >= 2000) return 'D';
    return 'E';
  } else {
    // Rural thresholds are lower
    if (mpce >= 30000) return 'A1';
    if (mpce >= 18000) return 'A2';
    if (mpce >= 12000) return 'B1';
    if (mpce >= 6000) return 'B2';
    if (mpce >= 3000) return 'C';
    if (mpce >= 1500) return 'D';
    return 'E';
  }
}

interface HCESRawRecord {
  stateCode: string;
  sectorCode: string; // 1 = rural, 2 = urban
  mpce: number;
  itemCode: string;
  expenditure: number;
  multiplier: number; // sample weight
}

interface AggregationKey {
  state: IndianState;
  ruralUrban: 'rural' | 'urban';
  nccs: NCCSCategory;
  category: SyntheticaCategory;
}

interface AggregationValue {
  totalSpend: number;
  householdCount: number;
  weightedHouseholds: number;
}

/**
 * Parse raw CSV text from HCES microdata
 * @param csvText - Raw CSV content
 * @returns Array of parsed records
 */
function parseCSV(csvText: string): HCESRawRecord[] {
  const lines = csvText.trim().split('\n');
  const records: HCESRawRecord[] = [];

  // Skip header row
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;

    const fields = line.split(',').map((f) => f.trim());

    // Expected columns: state_code, sector, mpce, item_code, expenditure, multiplier
    if (fields.length < 6) continue;

    const stateCode = fields[0] ?? '';
    const sectorCode = fields[1] ?? '';
    const mpce = parseFloat(fields[2] ?? '');
    const itemCode = fields[3] ?? '';
    const expenditure = parseFloat(fields[4] ?? '');
    const multiplier = parseFloat(fields[5] ?? '') || 1;

    if (isNaN(mpce) || isNaN(expenditure)) continue;

    records.push({
      stateCode,
      sectorCode,
      mpce,
      itemCode,
      expenditure,
      multiplier,
    });
  }

  return records;
}

/**
 * Parse fixed-width NSSO format
 * @param text - Raw fixed-width content
 * @returns Array of parsed records
 */
function parseFixedWidth(text: string): HCESRawRecord[] {
  const lines = text.trim().split('\n');
  const records: HCESRawRecord[] = [];

  // NSSO fixed-width format positions (0-indexed):
  // State code: 0-2, Sector: 3-4, MPCE: 20-30, Item code: 40-44, Expenditure: 50-62, Multiplier: 70-80
  for (const line of lines) {
    if (line.length < 80) continue;

    const stateCode = line.substring(0, 2).trim();
    const sectorCode = line.substring(3, 4).trim();
    const mpce = parseFloat(line.substring(20, 30).trim());
    const itemCode = line.substring(40, 44).trim();
    const expenditure = parseFloat(line.substring(50, 62).trim());
    const multiplier = parseFloat(line.substring(70, 80).trim()) || 1;

    if (isNaN(mpce) || isNaN(expenditure)) continue;
    if (!NSSO_STATE_CODES[stateCode]) continue;

    records.push({
      stateCode,
      sectorCode,
      mpce,
      itemCode,
      expenditure,
      multiplier,
    });
  }

  return records;
}

/**
 * Aggregate records to state × rural_urban × nccs × category level
 */
function aggregateRecords(records: HCESRawRecord[]): Map<string, AggregationValue> {
  const aggregation = new Map<string, AggregationValue>();

  for (const record of records) {
    const state = NSSO_STATE_CODES[record.stateCode];
    if (!state) continue;

    const isUrban = record.sectorCode === '2';
    const ruralUrban = isUrban ? 'urban' : 'rural';
    const nccs = determineNCCS(record.mpce, isUrban);
    const category = getCategory(record.itemCode);

    const key = `${state}|${ruralUrban}|${nccs}|${category}`;

    const existing = aggregation.get(key) || {
      totalSpend: 0,
      householdCount: 0,
      weightedHouseholds: 0,
    };

    existing.totalSpend += record.expenditure * record.multiplier;
    existing.householdCount += 1;
    existing.weightedHouseholds += record.multiplier;

    aggregation.set(key, existing);
  }

  return aggregation;
}

/**
 * Calculate total weighted households for percentage calculation
 */
function calculateTotalHouseholds(aggregation: Map<string, AggregationValue>): number {
  let total = 0;
  const seen = new Set<string>();

  for (const [key, value] of aggregation) {
    // Count unique state|ruralUrban|nccs combinations
    const parts = key.split('|');
    const cellKey = `${parts[0]}|${parts[1]}|${parts[2]}`;
    if (!seen.has(cellKey)) {
      seen.add(cellKey);
      total += value.weightedHouseholds;
    }
  }

  return total;
}

export interface HCESParseResult {
  data: DemographicHCES[];
  recordCount: number;
  errors: string[];
}

/**
 * Parse NSSO HCES microdata and produce aggregated demographic data
 * @param rawText - Raw CSV or fixed-width text from HCES data file
 * @param surveyYear - Survey year (e.g., '2023-24')
 * @param format - Input format: 'csv' or 'fixed-width'
 * @returns Parsed and aggregated HCES data ready for Neon insert
 */
export function parseHCES(
  rawText: string,
  surveyYear: string,
  format: 'csv' | 'fixed-width' = 'csv'
): HCESParseResult {
  const errors: string[] = [];

  // Parse raw records
  let records: HCESRawRecord[];
  try {
    records = format === 'csv' ? parseCSV(rawText) : parseFixedWidth(rawText);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown parse error';
    return { data: [], recordCount: 0, errors: [message] };
  }

  if (records.length === 0) {
    return { data: [], recordCount: 0, errors: ['No valid records found in input'] };
  }

  // Aggregate to demographic dimensions
  const aggregation = aggregateRecords(records);
  const totalHouseholds = calculateTotalHouseholds(aggregation);

  // Convert to output format
  const data: DemographicHCES[] = [];

  for (const [key, value] of aggregation) {
    const parts = key.split('|');
    const state = parts[0] ?? '';
    const ruralUrban = parts[1] ?? '';
    const nccs = parts[2] ?? '';
    const category = parts[3] ?? '';

    const avgMonthlySpend =
      value.weightedHouseholds > 0 ? value.totalSpend / value.weightedHouseholds : 0;

    const householdPct = totalHouseholds > 0 ? (value.weightedHouseholds / totalHouseholds) * 100 : 0;

    data.push({
      state,
      ruralUrban: ruralUrban as 'rural' | 'urban',
      nccs,
      category,
      avgMonthlySpend: Math.round(avgMonthlySpend * 100) / 100,
      householdPct: Math.round(householdPct * 1000) / 1000,
      surveyYear,
    });
  }

  return {
    data,
    recordCount: records.length,
    errors,
  };
}
