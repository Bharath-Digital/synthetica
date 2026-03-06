/**
 * RBI Consumer Confidence Survey Parser
 * Parses RBI CCS data from CSV or extracted table text
 */

import type { DemographicRBIConfidence } from '@synthetica/shared';

/** RBI Survey round format: Month Year (e.g., "March 2025") */
export const SURVEY_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface RBIRawData {
  surveyRound: string;
  ruralUrban: 'rural' | 'urban';
  currentPerceptionIndex: number;
  futureExpectationIndex: number;
  spendingIntentPct: number;
  surveyDate: string;
}

/**
 * Parse month name to month number
 */
function parseMonth(monthStr: string): number {
  const normalized = monthStr.trim().toLowerCase();
  const monthIndex = SURVEY_MONTHS.findIndex((m) => m.toLowerCase().startsWith(normalized));
  return monthIndex >= 0 ? monthIndex + 1 : 1;
}

/**
 * Parse survey round string to extract date
 * Formats: "March 2025", "Mar-25", "2025-03", "Round 98 (March 2025)"
 */
function parseSurveyRound(roundStr: string): { round: string; date: string } {
  const cleaned = roundStr.trim();

  // Format: "Round X (Month Year)"
  const roundMatch = cleaned.match(/Round\s*(\d+)\s*\(([A-Za-z]+)\s*(\d{4})\)/i);
  if (roundMatch) {
    const month = parseMonth(roundMatch[2] ?? '');
    const year = roundMatch[3] ?? '';
    return {
      round: `Round ${roundMatch[1] ?? ''}`,
      date: `${year}-${month.toString().padStart(2, '0')}-01`,
    };
  }

  // Format: "Month Year"
  const monthYearMatch = cleaned.match(/([A-Za-z]+)\s*(\d{4})/);
  if (monthYearMatch) {
    const month = parseMonth(monthYearMatch[1] ?? '');
    const year = monthYearMatch[2] ?? '';
    return {
      round: cleaned,
      date: `${year}-${month.toString().padStart(2, '0')}-01`,
    };
  }

  // Format: "Mon-YY"
  const shortMatch = cleaned.match(/([A-Za-z]+)-(\d{2})/);
  if (shortMatch) {
    const month = parseMonth(shortMatch[1] ?? '');
    const year = parseInt(shortMatch[2] ?? '0', 10) + 2000;
    return {
      round: cleaned,
      date: `${year}-${month.toString().padStart(2, '0')}-01`,
    };
  }

  // Format: "YYYY-MM"
  const isoMatch = cleaned.match(/(\d{4})-(\d{2})/);
  if (isoMatch) {
    return {
      round: cleaned,
      date: `${isoMatch[1] ?? ''}-${isoMatch[2] ?? ''}-01`,
    };
  }

  // Default: use current date
  const now = new Date();
  return {
    round: cleaned || 'Unknown',
    date: `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-01`,
  };
}

/**
 * Parse index value (0-200 scale for CCS)
 */
function parseIndex(value: string): number {
  const num = parseFloat(value.replace(/[^\d.-]/g, ''));
  if (isNaN(num)) return 0;
  // Clamp to valid range
  return Math.max(0, Math.min(200, num));
}

/**
 * Parse percentage value
 */
function parsePercentage(value: string): number {
  const num = parseFloat(value.replace(/[^\d.-]/g, ''));
  if (isNaN(num)) return 0;
  // Clamp to valid range
  return Math.max(0, Math.min(100, num));
}

/**
 * Normalize rural/urban designation
 */
function normalizeRuralUrban(value: string): 'rural' | 'urban' | null {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes('rural') || normalized === 'r') return 'rural';
  if (normalized.includes('urban') || normalized === 'u') return 'urban';
  return null;
}

/**
 * Parse CSV format RBI data
 */
function parseCSVFormat(text: string): RBIRawData[] {
  const results: RBIRawData[] = [];
  const lines = text.trim().split('\n');

  if (lines.length < 2) return results;

  // Find header row and column indices
  const headerLine = (lines[0] ?? '').toLowerCase();
  const headers = headerLine.split(',').map((h) => h.trim());

  const colIndices = {
    round: headers.findIndex(
      (h) => h.includes('round') || h.includes('survey') || h.includes('period')
    ),
    ruralUrban: headers.findIndex(
      (h) => h.includes('rural') || h.includes('urban') || h.includes('sector') || h.includes('area')
    ),
    currentIndex: headers.findIndex(
      (h) => h.includes('current') || h.includes('perception') || h.includes('csi')
    ),
    futureIndex: headers.findIndex(
      (h) => h.includes('future') || h.includes('expectation') || h.includes('fei')
    ),
    spendingIntent: headers.findIndex(
      (h) => h.includes('spending') || h.includes('intent') || h.includes('consumption')
    ),
  };

  // If no rural/urban column, we'll generate both
  const hasRuralUrbanColumn = colIndices.ruralUrban >= 0;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;

    const fields = line.split(',').map((f) => f.trim());

    const { round, date } = parseSurveyRound(
      colIndices.round >= 0 ? (fields[colIndices.round] ?? `Row ${i}`) : `Row ${i}`
    );

    const currentPerceptionIndex = parseIndex(
      colIndices.currentIndex >= 0 ? (fields[colIndices.currentIndex] ?? '100') : '100'
    );

    const futureExpectationIndex = parseIndex(
      colIndices.futureIndex >= 0 ? (fields[colIndices.futureIndex] ?? '100') : '100'
    );

    const spendingIntentPct = parsePercentage(
      colIndices.spendingIntent >= 0 ? (fields[colIndices.spendingIntent] ?? '50') : '50'
    );

    if (hasRuralUrbanColumn) {
      const ruralUrban = normalizeRuralUrban(fields[colIndices.ruralUrban] ?? '');
      if (ruralUrban) {
        results.push({
          surveyRound: round,
          ruralUrban,
          currentPerceptionIndex,
          futureExpectationIndex,
          spendingIntentPct,
          surveyDate: date,
        });
      }
    } else {
      // Generate both rural and urban entries
      results.push({
        surveyRound: round,
        ruralUrban: 'rural',
        currentPerceptionIndex,
        futureExpectationIndex,
        spendingIntentPct,
        surveyDate: date,
      });
      results.push({
        surveyRound: round,
        ruralUrban: 'urban',
        currentPerceptionIndex,
        futureExpectationIndex,
        spendingIntentPct,
        surveyDate: date,
      });
    }
  }

  return results;
}

/**
 * Parse extracted table text format
 */
function parseTableFormat(text: string): RBIRawData[] {
  const results: RBIRawData[] = [];
  const lines = text.trim().split('\n');

  // Pattern: Survey Round | Rural/Urban | Current Index | Future Index | Spending %
  const rowPattern = /([A-Za-z\s\d()]+(?:Round\s*\d+)?)\s+(Rural|Urban)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i;

  // Alternative: Survey Round | Current Index | Future Index | Spending %
  // (no rural/urban split)
  const simpleRowPattern = /([A-Za-z\s\d()]+(?:Round\s*\d+)?)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/;

  for (const line of lines) {
    const match = line.match(rowPattern);
    if (match) {
      const { round, date } = parseSurveyRound(match[1] ?? '');
      const ruralUrban = normalizeRuralUrban(match[2] ?? '');

      if (ruralUrban) {
        results.push({
          surveyRound: round,
          ruralUrban,
          currentPerceptionIndex: parseIndex(match[3] ?? ''),
          futureExpectationIndex: parseIndex(match[4] ?? ''),
          spendingIntentPct: parsePercentage(match[5] ?? ''),
          surveyDate: date,
        });
      }
      continue;
    }

    const simpleMatch = line.match(simpleRowPattern);
    if (simpleMatch) {
      const { round, date } = parseSurveyRound(simpleMatch[1] ?? '');

      // Generate both rural and urban entries
      const currentIndex = parseIndex(simpleMatch[2] ?? '');
      const futureIndex = parseIndex(simpleMatch[3] ?? '');
      const spendingPct = parsePercentage(simpleMatch[4] ?? '');

      results.push({
        surveyRound: round,
        ruralUrban: 'rural',
        currentPerceptionIndex: currentIndex,
        futureExpectationIndex: futureIndex,
        spendingIntentPct: spendingPct,
        surveyDate: date,
      });
      results.push({
        surveyRound: round,
        ruralUrban: 'urban',
        currentPerceptionIndex: currentIndex,
        futureExpectationIndex: futureIndex,
        spendingIntentPct: spendingPct,
        surveyDate: date,
      });
    }
  }

  return results;
}

/**
 * Parse JSON format (from LLM extraction)
 */
function parseJSONFormat(text: string): RBIRawData[] {
  const results: RBIRawData[] = [];

  try {
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as Array<{
        survey_round?: string;
        surveyRound?: string;
        round?: string;
        rural_urban?: string;
        ruralUrban?: string;
        sector?: string;
        current_perception_index?: number;
        currentPerceptionIndex?: number;
        current_index?: number;
        future_expectation_index?: number;
        futureExpectationIndex?: number;
        future_index?: number;
        spending_intent_pct?: number;
        spendingIntentPct?: number;
        spending_pct?: number;
        survey_date?: string;
        surveyDate?: string;
        date?: string;
      }>;

      for (const item of parsed) {
        const roundStr = item.survey_round || item.surveyRound || item.round || '';
        const { round, date } = parseSurveyRound(roundStr);

        const ruralUrbanStr = item.rural_urban || item.ruralUrban || item.sector || '';
        const ruralUrban = normalizeRuralUrban(ruralUrbanStr);

        if (!ruralUrban) continue;

        const surveyDate = item.survey_date || item.surveyDate || item.date || date;

        results.push({
          surveyRound: round,
          ruralUrban,
          currentPerceptionIndex:
            item.current_perception_index || item.currentPerceptionIndex || item.current_index || 100,
          futureExpectationIndex:
            item.future_expectation_index || item.futureExpectationIndex || item.future_index || 100,
          spendingIntentPct:
            item.spending_intent_pct || item.spendingIntentPct || item.spending_pct || 50,
          surveyDate,
        });
      }
    }
  } catch {
    // JSON parse failed, continue with other formats
  }

  return results;
}

export interface RBIParseResult {
  data: DemographicRBIConfidence[];
  roundCount: number;
  errors: string[];
}

/**
 * Parse RBI Consumer Confidence Survey data
 * @param text - CSV or extracted table text
 * @returns Parsed RBI confidence data ready for Neon insert
 */
export function parseRBI(text: string): RBIParseResult {
  const errors: string[] = [];

  if (!text || text.trim().length === 0) {
    return { data: [], roundCount: 0, errors: ['Empty input text'] };
  }

  // Try different formats
  let rawData: RBIRawData[] = [];

  // Try JSON first (most structured)
  rawData = parseJSONFormat(text);

  // Try CSV if JSON failed
  if (rawData.length === 0 && text.includes(',')) {
    rawData = parseCSVFormat(text);
  }

  // Try table format
  if (rawData.length === 0) {
    rawData = parseTableFormat(text);
  }

  if (rawData.length === 0) {
    errors.push('No valid RBI confidence data found in input');
    return { data: [], roundCount: 0, errors };
  }

  // Deduplicate by surveyRound + ruralUrban
  const deduped = new Map<string, RBIRawData>();
  for (const item of rawData) {
    const key = `${item.surveyRound}|${item.ruralUrban}`;
    deduped.set(key, item);
  }

  // Convert to output format
  const data: DemographicRBIConfidence[] = [];
  const rounds = new Set<string>();

  for (const item of deduped.values()) {
    rounds.add(item.surveyRound);

    data.push({
      surveyRound: item.surveyRound,
      ruralUrban: item.ruralUrban,
      currentPerceptionIndex: Math.round(item.currentPerceptionIndex * 100) / 100,
      futureExpectationIndex: Math.round(item.futureExpectationIndex * 100) / 100,
      spendingIntentPct: Math.round(item.spendingIntentPct * 100) / 100,
      surveyDate: item.surveyDate,
    });
  }

  // Sort by date descending
  data.sort((a, b) => b.surveyDate.localeCompare(a.surveyDate));

  return {
    data,
    roundCount: rounds.size,
    errors,
  };
}
