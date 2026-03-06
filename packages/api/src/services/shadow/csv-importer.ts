/**
 * CSV Importer for Shadow Campaigns
 *
 * Parses and validates CSV files containing historical campaign data,
 * then batch inserts into the shadow_campaigns table in D1.
 */

import type { D1Database } from '@cloudflare/workers-types';

/**
 * Expected CSV columns for shadow campaign import
 */
export interface CSVCampaignRow {
  campaign_name: string;
  ad_text: string;
  format: string;
  platform: string;
  start_date: string;
  end_date: string;
  impressions: string;
  clicks: string;
  conversions: string;
  spend: string;
  roas: string;
}

/**
 * Validated and parsed campaign data
 */
export interface ParsedCampaign {
  campaignName: string;
  adText: string;
  format: string;
  platform: string;
  startDate: string;
  endDate: string;
  impressions: number;
  clicks: number;
  conversions: number;
  spend: number;
  roas: number;
}

/**
 * Error entry for a row that failed validation
 */
export interface ImportError {
  row: number;
  reason: string;
}

/**
 * Import summary returned after processing
 */
export interface ImportSummary {
  total: number;
  imported: number;
  skipped: number;
  errors: ImportError[];
}

/** Maximum file size in bytes (5MB) */
const MAX_FILE_SIZE = 5 * 1024 * 1024;

/** Required CSV columns */
const REQUIRED_COLUMNS = [
  'campaign_name',
  'ad_text',
  'format',
  'platform',
  'start_date',
  'end_date',
  'impressions',
  'clicks',
  'conversions',
  'spend',
  'roas',
] as const;

/** Supported ad formats */
const VALID_FORMATS = [
  'static_image',
  'carousel',
  'video_15s',
  'video_30s',
  'video_60s',
  'story',
  'reel',
  'collection',
  'lead_form',
  'search',
  'display',
];

/** Supported platforms */
const VALID_PLATFORMS = ['meta', 'google', 'youtube', 'tiktok', 'linkedin'];

/**
 * CSV Importer for shadow campaign data
 */
export class CSVImporter {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  /**
   * Import campaigns from CSV file content
   *
   * @param orgId - Organization ID for the import
   * @param brandId - Brand ID for the campaigns
   * @param fileContent - Raw CSV file content (string or ArrayBuffer)
   * @param fileSize - File size in bytes for validation
   * @returns Import summary with counts and errors
   */
  async importFromCSV(
    orgId: string,
    brandId: string,
    fileContent: string | ArrayBuffer,
    fileSize: number
  ): Promise<ImportSummary> {
    // Validate file size
    if (fileSize > MAX_FILE_SIZE) {
      return {
        total: 0,
        imported: 0,
        skipped: 0,
        errors: [{ row: 0, reason: `File size exceeds maximum of 5MB (got ${Math.round(fileSize / 1024 / 1024)}MB)` }],
      };
    }

    // Convert ArrayBuffer to string if needed
    let csvText: string;
    if (fileContent instanceof ArrayBuffer) {
      csvText = this.decodeWithBOMHandling(fileContent);
    } else {
      csvText = this.handleBOM(fileContent);
    }

    // Normalize line endings (handle Windows \r\n and old Mac \r)
    csvText = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // Parse CSV
    const lines = csvText.split('\n').filter(line => line.trim().length > 0);

    if (lines.length < 2) {
      return {
        total: 0,
        imported: 0,
        skipped: 0,
        errors: [{ row: 0, reason: 'CSV must have a header row and at least one data row' }],
      };
    }

    // Parse header
    const header = this.parseCSVLine(lines[0]!);
    const columnValidation = this.validateHeader(header);
    if (columnValidation.error) {
      return {
        total: 0,
        imported: 0,
        skipped: 0,
        errors: [{ row: 1, reason: columnValidation.error }],
      };
    }

    const columnMap = columnValidation.columnMap!;
    const errors: ImportError[] = [];
    const validCampaigns: ParsedCampaign[] = [];

    // Parse data rows
    for (let i = 1; i < lines.length; i++) {
      const rowNumber = i + 1; // 1-indexed for user-friendly errors
      const line = lines[i]!;

      try {
        const values = this.parseCSVLine(line);
        const parsed = this.parseRow(values, columnMap, rowNumber);

        if (parsed.error) {
          errors.push({ row: rowNumber, reason: parsed.error });
        } else if (parsed.campaign) {
          validCampaigns.push(parsed.campaign);
        }
      } catch (err) {
        errors.push({
          row: rowNumber,
          reason: `Failed to parse row: ${err instanceof Error ? err.message : 'Unknown error'}`,
        });
      }
    }

    // Batch insert valid campaigns
    let imported = 0;
    if (validCampaigns.length > 0) {
      imported = await this.batchInsert(orgId, brandId, validCampaigns);
    }

    return {
      total: lines.length - 1, // Exclude header
      imported,
      skipped: lines.length - 1 - imported - errors.length,
      errors,
    };
  }

  /**
   * Decode ArrayBuffer handling UTF-8 BOM
   */
  private decodeWithBOMHandling(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);

    // Check for UTF-8 BOM (EF BB BF)
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.slice(3));
    }

    // Check for UTF-16 LE BOM (FF FE)
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.slice(2));
    }

    // Check for UTF-16 BE BOM (FE FF)
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.slice(2));
    }

    // Default to UTF-8
    return new TextDecoder('utf-8').decode(bytes);
  }

  /**
   * Handle BOM in string content
   */
  private handleBOM(text: string): string {
    // Remove UTF-8 BOM if present
    if (text.charCodeAt(0) === 0xfeff) {
      return text.slice(1);
    }
    return text;
  }

  /**
   * Parse a single CSV line handling quoted fields
   */
  private parseCSVLine(line: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;
    let i = 0;

    while (i < line.length) {
      const char = line[i]!;

      if (inQuotes) {
        if (char === '"') {
          // Check for escaped quote
          if (i + 1 < line.length && line[i + 1] === '"') {
            current += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
        } else {
          current += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
        } else if (char === ',') {
          values.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      i++;
    }

    // Add last value
    values.push(current.trim());

    return values;
  }

  /**
   * Validate CSV header has required columns
   */
  private validateHeader(header: string[]): { error?: string; columnMap?: Map<string, number> } {
    const normalizedHeader = header.map(h => h.toLowerCase().trim().replace(/\s+/g, '_'));
    const columnMap = new Map<string, number>();

    for (let i = 0; i < normalizedHeader.length; i++) {
      columnMap.set(normalizedHeader[i]!, i);
    }

    const missingColumns: string[] = [];
    for (const required of REQUIRED_COLUMNS) {
      if (!columnMap.has(required)) {
        missingColumns.push(required);
      }
    }

    if (missingColumns.length > 0) {
      return { error: `Missing required columns: ${missingColumns.join(', ')}` };
    }

    return { columnMap };
  }

  /**
   * Parse and validate a single data row
   */
  private parseRow(
    values: string[],
    columnMap: Map<string, number>,
    rowNumber: number
  ): { campaign?: ParsedCampaign; error?: string } {
    const getValue = (col: string): string => {
      const idx = columnMap.get(col);
      return idx !== undefined && idx < values.length ? values[idx]! : '';
    };

    // Extract values
    const campaignName = getValue('campaign_name');
    const adText = getValue('ad_text');
    const format = getValue('format').toLowerCase();
    const platform = getValue('platform').toLowerCase();
    const startDate = getValue('start_date');
    const endDate = getValue('end_date');
    const impressionsStr = getValue('impressions');
    const clicksStr = getValue('clicks');
    const conversionsStr = getValue('conversions');
    const spendStr = getValue('spend');
    const roasStr = getValue('roas');

    // Validate required fields
    if (!campaignName) {
      return { error: 'campaign_name is required' };
    }

    if (!adText) {
      return { error: 'ad_text is required' };
    }

    // Validate format
    if (!VALID_FORMATS.includes(format)) {
      return { error: `Invalid format '${format}'. Valid formats: ${VALID_FORMATS.join(', ')}` };
    }

    // Validate platform
    if (!VALID_PLATFORMS.includes(platform)) {
      return { error: `Invalid platform '${platform}'. Valid platforms: ${VALID_PLATFORMS.join(', ')}` };
    }

    // Parse and validate dates
    const parsedStartDate = this.parseDate(startDate);
    if (!parsedStartDate) {
      return { error: `Invalid start_date '${startDate}'. Expected ISO 8601 or YYYY-MM-DD format` };
    }

    const parsedEndDate = this.parseDate(endDate);
    if (!parsedEndDate) {
      return { error: `Invalid end_date '${endDate}'. Expected ISO 8601 or YYYY-MM-DD format` };
    }

    if (new Date(parsedStartDate) > new Date(parsedEndDate)) {
      return { error: 'start_date must be before or equal to end_date' };
    }

    // Parse numeric fields
    const impressions = this.parseNumber(impressionsStr);
    if (impressions === null || impressions < 0) {
      return { error: `Invalid impressions '${impressionsStr}'. Must be a non-negative number` };
    }

    const clicks = this.parseNumber(clicksStr);
    if (clicks === null || clicks < 0) {
      return { error: `Invalid clicks '${clicksStr}'. Must be a non-negative number` };
    }

    const conversions = this.parseNumber(conversionsStr);
    if (conversions === null || conversions < 0) {
      return { error: `Invalid conversions '${conversionsStr}'. Must be a non-negative number` };
    }

    const spend = this.parseNumber(spendStr);
    if (spend === null || spend < 0) {
      return { error: `Invalid spend '${spendStr}'. Must be a non-negative number` };
    }

    const roas = this.parseNumber(roasStr);
    if (roas === null || roas < 0) {
      return { error: `Invalid roas '${roasStr}'. Must be a non-negative number` };
    }

    // Validate logical consistency
    if (clicks > impressions) {
      return { error: 'clicks cannot exceed impressions' };
    }

    return {
      campaign: {
        campaignName,
        adText,
        format,
        platform,
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        impressions,
        clicks,
        conversions,
        spend,
        roas,
      },
    };
  }

  /**
   * Parse date string to ISO format
   */
  private parseDate(dateStr: string): string | null {
    if (!dateStr) return null;

    // Try ISO 8601 format
    const isoDate = new Date(dateStr);
    if (!isNaN(isoDate.getTime())) {
      return isoDate.toISOString().split('T')[0]!;
    }

    // Try DD/MM/YYYY format (common in India)
    const ddmmyyyy = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (ddmmyyyy) {
      const [, day, month, year] = ddmmyyyy;
      const date = new Date(`${year}-${month!.padStart(2, '0')}-${day!.padStart(2, '0')}`);
      if (!isNaN(date.getTime())) {
        return date.toISOString().split('T')[0]!;
      }
    }

    // Try MM/DD/YYYY format
    const mmddyyyy = dateStr.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (mmddyyyy) {
      const [, month, day, year] = mmddyyyy;
      const date = new Date(`${year}-${month!.padStart(2, '0')}-${day!.padStart(2, '0')}`);
      if (!isNaN(date.getTime())) {
        return date.toISOString().split('T')[0]!;
      }
    }

    return null;
  }

  /**
   * Parse number string handling commas and currency symbols
   */
  private parseNumber(numStr: string): number | null {
    if (!numStr) return null;

    // Remove currency symbols, commas, and whitespace
    const cleaned = numStr
      .replace(/[₹$€£¥,\s]/g, '')
      .replace(/^-/, '-'); // Keep negative sign

    const num = parseFloat(cleaned);
    return isNaN(num) ? null : num;
  }

  /**
   * Batch insert campaigns into D1
   */
  private async batchInsert(
    orgId: string,
    brandId: string,
    campaigns: ParsedCampaign[]
  ): Promise<number> {
    const BATCH_SIZE = 50;
    let totalInserted = 0;

    for (let i = 0; i < campaigns.length; i += BATCH_SIZE) {
      const batch = campaigns.slice(i, i + BATCH_SIZE);
      const statements = batch.map(campaign => {
        const id = this.generateId();
        const ctr = campaign.impressions > 0 ? campaign.clicks / campaign.impressions : 0;
        const conversionRate = campaign.clicks > 0 ? campaign.conversions / campaign.clicks : 0;
        const cpm = campaign.impressions > 0 ? (campaign.spend / campaign.impressions) * 1000 : 0;

        return this.db
          .prepare(
            `INSERT INTO shadow_campaigns (
              id, org_id, brand_id, campaign_name, ad_text, format, platform,
              start_date, end_date, impressions, clicks, conversions, spend, roas,
              ctr, conversion_rate, cpm, imported_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            id,
            orgId,
            brandId,
            campaign.campaignName,
            campaign.adText,
            campaign.format,
            campaign.platform,
            campaign.startDate,
            campaign.endDate,
            campaign.impressions,
            campaign.clicks,
            campaign.conversions,
            campaign.spend,
            campaign.roas,
            ctr,
            conversionRate,
            cpm,
            new Date().toISOString()
          );
      });

      try {
        await this.db.batch(statements);
        totalInserted += batch.length;
      } catch (err) {
        console.error(`Batch insert failed at offset ${i}:`, err);
        // Continue with next batch
      }
    }

    return totalInserted;
  }

  /**
   * Generate unique campaign ID
   */
  private generateId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 9);
    return `shc_${timestamp}_${random}`;
  }
}
