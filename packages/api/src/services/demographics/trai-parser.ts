/**
 * TRAI (Telecom Regulatory Authority of India) Parser
 * Parses quarterly telecom subscription reports from extracted PDF text
 */

import type { DemographicTelecom } from '@synthetica/shared';

/** TRAI Telecom Circles (22 Licensed Service Areas) mapped to states */
export const TELECOM_CIRCLE_MAP: Record<string, string[]> = {
  'Andhra Pradesh': ['Andhra Pradesh', 'Telangana'],
  'Assam': ['Assam'],
  'Bihar': ['Bihar', 'Jharkhand'],
  'Delhi': ['Delhi'],
  'Gujarat': ['Gujarat', 'Dadra and Nagar Haveli and Daman and Diu'],
  'Haryana': ['Haryana'],
  'Himachal Pradesh': ['Himachal Pradesh'],
  'Jammu & Kashmir': ['Jammu and Kashmir', 'Ladakh'],
  'Karnataka': ['Karnataka'],
  'Kerala': ['Kerala', 'Lakshadweep'],
  'Kolkata': ['West Bengal'],
  'Madhya Pradesh': ['Madhya Pradesh', 'Chhattisgarh'],
  'Maharashtra': ['Maharashtra', 'Goa'],
  'Mumbai': ['Maharashtra'],
  'North East': ['Arunachal Pradesh', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Tripura'],
  'Odisha': ['Odisha'],
  'Punjab': ['Punjab', 'Chandigarh'],
  'Rajasthan': ['Rajasthan'],
  'Tamil Nadu': ['Tamil Nadu', 'Puducherry', 'Andaman and Nicobar Islands'],
  'Uttar Pradesh (East)': ['Uttar Pradesh'],
  'Uttar Pradesh (West)': ['Uttar Pradesh'],
  'West Bengal': ['West Bengal', 'Sikkim'],
};

/** All telecom circle names */
export const TELECOM_CIRCLES = Object.keys(TELECOM_CIRCLE_MAP);

/** Normalize circle name variations */
function normalizeCircleName(name: string): string | null {
  const normalized = name.trim().toLowerCase();

  const mappings: Record<string, string> = {
    'andhra pradesh': 'Andhra Pradesh',
    'ap': 'Andhra Pradesh',
    'assam': 'Assam',
    'bihar': 'Bihar',
    'bihar & jharkhand': 'Bihar',
    'delhi': 'Delhi',
    'ncr': 'Delhi',
    'gujarat': 'Gujarat',
    'haryana': 'Haryana',
    'himachal pradesh': 'Himachal Pradesh',
    'hp': 'Himachal Pradesh',
    'j&k': 'Jammu & Kashmir',
    'jammu & kashmir': 'Jammu & Kashmir',
    'jammu and kashmir': 'Jammu & Kashmir',
    'karnataka': 'Karnataka',
    'kerala': 'Kerala',
    'kolkata': 'Kolkata',
    'madhya pradesh': 'Madhya Pradesh',
    'mp': 'Madhya Pradesh',
    'mp & chhattisgarh': 'Madhya Pradesh',
    'maharashtra': 'Maharashtra',
    'mumbai': 'Mumbai',
    'ne': 'North East',
    'north east': 'North East',
    'northeast': 'North East',
    'odisha': 'Odisha',
    'orissa': 'Odisha',
    'punjab': 'Punjab',
    'rajasthan': 'Rajasthan',
    'tamil nadu': 'Tamil Nadu',
    'tn': 'Tamil Nadu',
    'up (east)': 'Uttar Pradesh (East)',
    'up east': 'Uttar Pradesh (East)',
    'uttar pradesh (east)': 'Uttar Pradesh (East)',
    'up (west)': 'Uttar Pradesh (West)',
    'up west': 'Uttar Pradesh (West)',
    'uttar pradesh (west)': 'Uttar Pradesh (West)',
    'west bengal': 'West Bengal',
    'wb': 'West Bengal',
  };

  return mappings[normalized] || null;
}

interface TRAIRawData {
  circle: string;
  ruralUrban: 'rural' | 'urban';
  internetSubscribers: number;
  wirelessPct: number;
  fiveGPct: number;
  avgDataGb: number;
}

/**
 * Parse numeric value from text, handling lakhs/crores notation
 */
function parseSubscriberCount(text: string): number {
  const cleaned = text.replace(/,/g, '').trim();

  // Handle crore notation (10 million)
  if (cleaned.toLowerCase().includes('cr')) {
    const num = parseFloat(cleaned.replace(/cr.*$/i, ''));
    return Math.round(num * 10000000);
  }

  // Handle lakh notation (100 thousand)
  if (cleaned.toLowerCase().includes('lakh')) {
    const num = parseFloat(cleaned.replace(/lakh.*$/i, ''));
    return Math.round(num * 100000);
  }

  return parseFloat(cleaned) || 0;
}

/**
 * Parse percentage value
 */
function parsePercentage(text: string): number {
  const cleaned = text.replace(/%/g, '').trim();
  return parseFloat(cleaned) || 0;
}

/**
 * Parse data usage in GB
 */
function parseDataGB(text: string): number {
  const cleaned = text.replace(/gb/gi, '').trim();
  return parseFloat(cleaned) || 0;
}

/**
 * Extract table data from TRAI PDF text
 * Handles various table formats found in TRAI reports
 */
function extractTableData(pdfText: string): TRAIRawData[] {
  const results: TRAIRawData[] = [];
  const lines = pdfText.split('\n').map((l) => l.trim());

  // Pattern 1: Standard table format
  // Circle | Total | Rural | Urban | Wireless % | 5G % | Avg Data
  const tablePattern =
    /^([A-Za-z\s&()]+)\s+([\d,.]+(?:\s*(?:Cr|Lakh))?)\s+([\d,.]+(?:\s*(?:Cr|Lakh))?)\s+([\d,.]+(?:\s*(?:Cr|Lakh))?)\s+([\d.]+)%?\s+([\d.]+)%?\s+([\d.]+)/i;

  // Pattern 2: Split rural/urban rows
  const circleRowPattern = /^([A-Za-z\s&()]+)\s*$/;
  const dataRowPattern =
    /^(Rural|Urban)\s+([\d,.]+(?:\s*(?:Cr|Lakh))?)\s+([\d.]+)%?\s+([\d.]+)%?\s+([\d.]+)/i;

  let currentCircle: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    // Try standard table pattern
    const tableMatch = line.match(tablePattern);
    if (tableMatch) {
      const circleName = normalizeCircleName(tableMatch[1] ?? '');
      if (circleName) {
        const ruralSubs = parseSubscriberCount(tableMatch[3] ?? '');
        const urbanSubs = parseSubscriberCount(tableMatch[4] ?? '');
        const wirelessPct = parsePercentage(tableMatch[5] ?? '');
        const fiveGPct = parsePercentage(tableMatch[6] ?? '');
        const avgDataGb = parseDataGB(tableMatch[7] ?? '');

        if (ruralSubs > 0) {
          results.push({
            circle: circleName,
            ruralUrban: 'rural',
            internetSubscribers: ruralSubs,
            wirelessPct,
            fiveGPct,
            avgDataGb,
          });
        }

        if (urbanSubs > 0) {
          results.push({
            circle: circleName,
            ruralUrban: 'urban',
            internetSubscribers: urbanSubs,
            wirelessPct,
            fiveGPct,
            avgDataGb,
          });
        }
      }
      continue;
    }

    // Try circle name row
    const circleMatch = line.match(circleRowPattern);
    if (circleMatch) {
      const normalized = normalizeCircleName(circleMatch[1] ?? '');
      if (normalized) {
        currentCircle = normalized;
        continue;
      }
    }

    // Try data row (following circle name)
    if (currentCircle) {
      const dataMatch = line.match(dataRowPattern);
      if (dataMatch) {
        const ruralUrban = (dataMatch[1] ?? '').toLowerCase() as 'rural' | 'urban';
        results.push({
          circle: currentCircle,
          ruralUrban,
          internetSubscribers: parseSubscriberCount(dataMatch[2] ?? ''),
          wirelessPct: parsePercentage(dataMatch[3] ?? ''),
          fiveGPct: parsePercentage(dataMatch[4] ?? ''),
          avgDataGb: parseDataGB(dataMatch[5] ?? ''),
        });
      }
    }
  }

  return results;
}

/**
 * Parse key-value style TRAI data
 * Used when data is extracted via LLM in structured format
 */
function parseStructuredData(text: string): TRAIRawData[] {
  const results: TRAIRawData[] = [];

  // Try JSON parsing first
  try {
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as Array<{
        circle?: string;
        telecom_circle?: string;
        rural_urban?: string;
        ruralUrban?: string;
        internet_subscribers?: number;
        internetSubscribers?: number;
        wireless_pct?: number;
        wirelessPct?: number;
        five_g_pct?: number;
        fiveGPct?: number;
        avg_data_gb?: number;
        avgDataGb?: number;
      }>;

      for (const item of parsed) {
        const circleName = normalizeCircleName(item.circle ?? item.telecom_circle ?? '');
        if (!circleName) continue;

        const ruralUrban = (item.rural_urban ?? item.ruralUrban ?? '').toLowerCase();
        if (ruralUrban !== 'rural' && ruralUrban !== 'urban') continue;

        results.push({
          circle: circleName,
          ruralUrban: ruralUrban as 'rural' | 'urban',
          internetSubscribers: item.internet_subscribers ?? item.internetSubscribers ?? 0,
          wirelessPct: item.wireless_pct ?? item.wirelessPct ?? 0,
          fiveGPct: item.five_g_pct ?? item.fiveGPct ?? 0,
          avgDataGb: item.avg_data_gb ?? item.avgDataGb ?? 0,
        });
      }
    }
  } catch {
    // JSON parse failed, continue with text parsing
  }

  return results;
}

export interface TRAIParseResult {
  data: DemographicTelecom[];
  circleCount: number;
  errors: string[];
}

/**
 * Parse TRAI quarterly telecom subscription report
 * @param pdfText - Extracted text from TRAI PDF (via LLM or PDF library)
 * @param quarter - Quarter identifier (e.g., '2025-Q4')
 * @returns Parsed telecom data ready for Neon insert
 */
export function parseTRAI(pdfText: string, quarter: string): TRAIParseResult {
  const errors: string[] = [];

  if (!pdfText || pdfText.trim().length === 0) {
    return { data: [], circleCount: 0, errors: ['Empty input text'] };
  }

  // Try structured data first (if LLM has formatted it)
  let rawData = parseStructuredData(pdfText);

  // Fall back to table extraction
  if (rawData.length === 0) {
    rawData = extractTableData(pdfText);
  }

  if (rawData.length === 0) {
    errors.push('No valid telecom data found in input');
    return { data: [], circleCount: 0, errors };
  }

  // Deduplicate by circle + ruralUrban, keeping latest values
  const deduped = new Map<string, TRAIRawData>();
  for (const item of rawData) {
    const key = `${item.circle}|${item.ruralUrban}`;
    deduped.set(key, item);
  }

  // Convert to output format
  const data: DemographicTelecom[] = [];
  const circles = new Set<string>();

  for (const item of deduped.values()) {
    circles.add(item.circle);

    data.push({
      telecomCircle: item.circle,
      ruralUrban: item.ruralUrban,
      internetSubscribers: Math.round(item.internetSubscribers),
      wirelessPct: Math.round(item.wirelessPct * 100) / 100,
      fiveGPct: Math.round(item.fiveGPct * 100) / 100,
      avgDataGb: Math.round(item.avgDataGb * 100) / 100,
      quarter,
    });
  }

  return {
    data,
    circleCount: circles.size,
    errors,
  };
}

/**
 * Get states covered by a telecom circle
 * @param circleName - Telecom circle name
 * @returns Array of state names
 */
export function getStatesForCircle(circleName: string): string[] {
  return TELECOM_CIRCLE_MAP[circleName] || [];
}

/**
 * Get telecom circle for a state
 * @param stateName - State name
 * @returns Telecom circle name or null
 */
export function getCircleForState(stateName: string): string | null {
  for (const [circle, states] of Object.entries(TELECOM_CIRCLE_MAP)) {
    if (states.includes(stateName)) {
      return circle;
    }
  }
  return null;
}
