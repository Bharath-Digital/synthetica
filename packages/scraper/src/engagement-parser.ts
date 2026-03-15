const ABBREVIATED_NUMBER_RE = /^\+?((?:\d+\.?\d*|\.\d+))\s*([kmb])?$/i;
const ABBREVIATED_NUMBER_WITH_LABEL_RE =
  /^\+?((?:\d+\.?\d*|\.\d+))\s*([kmb])?\s*(likes?|shares?|comments?|views?)?$/i;
const SUFFIX_MULTIPLIER: Record<string, number> = {
  B: 1_000_000_000,
  K: 1_000,
  M: 1_000_000,
};

/**
 * Parse abbreviated engagement numbers from Facebook DOM text.
 * Handles plain numbers, comma-separated numbers, abbreviated suffixes,
 * and optional trailing engagement labels.
 *
 * Examples: `"1.2K"`, `"2.3M"`, `"500"`, `"1,234"`, `"1.5B"`, `"1.2K likes"`
 *
 * @param text Raw DOM text or numeric value.
 * @returns The parsed integer value, or `null` when the input is empty, negative,
 * non-finite, or otherwise unparseable.
 */
export function parseAbbreviatedNumber(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) {
    return null;
  }

  if (typeof text === 'number') {
    if (!Number.isFinite(text) || Number.isNaN(text) || text < 0) {
      return null;
    }

    return Math.round(text);
  }

  const normalized = text.trim().replace(/,/g, '');
  if (!normalized || normalized === '-') {
    return null;
  }

  if (/^-/.test(normalized) || /^(\+|-)?(?:nan|infinity)$/i.test(normalized)) {
    return null;
  }

  const match =
    normalized.match(ABBREVIATED_NUMBER_RE) ??
    normalized.match(ABBREVIATED_NUMBER_WITH_LABEL_RE);

  if (!match) {
    return null;
  }

  const rawValue = match[1];
  if (!rawValue) {
    return null;
  }

  const value = Number.parseFloat(rawValue);
  if (!Number.isFinite(value) || Number.isNaN(value) || value < 0) {
    return null;
  }

  const suffix = (match[2] ?? '').toUpperCase();
  const multiplier = SUFFIX_MULTIPLIER[suffix] ?? 1;
  const parsed = value * multiplier;

  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return Math.round(parsed);
}

/**
 * Structured engagement values parsed from a scraped post.
 */
export interface ParsedEngagement {
  likes: number | null;
  shares: number | null;
  comments: number | null;
  views: number | null;
  allNull: boolean;
  parseErrors: string[];
}

/**
 * Parse engagement fields from a raw scraped post object.
 *
 * Fields that are `undefined` or `null` are treated as absent.
 * Fields that are present but unparseable are reported in `parseErrors`.
 *
 * @param raw Raw engagement values scraped from the DOM.
 * @returns Parsed engagement values plus aggregate parsing metadata.
 */
export function parsePostEngagement(raw: {
  likes?: string | number | null;
  shares?: string | number | null;
  comments?: string | number | null;
  views?: string | number | null;
}): ParsedEngagement {
  const likes = parseAbbreviatedNumber(raw.likes);
  const shares = parseAbbreviatedNumber(raw.shares);
  const comments = parseAbbreviatedNumber(raw.comments);
  const views = parseAbbreviatedNumber(raw.views);

  const parseErrors: string[] = [];

  if (raw.likes !== undefined && raw.likes !== null && likes === null) {
    parseErrors.push('likes');
  }

  if (raw.shares !== undefined && raw.shares !== null && shares === null) {
    parseErrors.push('shares');
  }

  if (raw.comments !== undefined && raw.comments !== null && comments === null) {
    parseErrors.push('comments');
  }

  if (raw.views !== undefined && raw.views !== null && views === null) {
    parseErrors.push('views');
  }

  return {
    likes,
    shares,
    comments,
    views,
    allNull: likes === null && shares === null && comments === null && views === null,
    parseErrors,
  };
}
