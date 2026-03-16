const MAX_COUNT = 1_000_000_000;
const ALLOWED_DOMAINS = ['facebook.com', 'fb.watch', 'fb.com', 'instagram.com'] as const;
const SCRIPT_STYLE_PATTERN = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
const BLOCK_TAG_PATTERN = /<(?:\/?(?:p|div|section|article|header|footer|aside|main|li|ul|ol|blockquote|pre|table|tr|td|th|h[1-6])\b[^>]*|br\s*\/?)>/gi;
const TAG_PATTERN = /<[^>]+>/g;
const HTML_ENTITY_PATTERN = /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]+);/gi;

const HTML_ENTITY_MAP: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  nbsp: ' ',
  quot: '"',
  '#39': "'",
  '#039': "'",
  '#x27': "'",
};

export interface SanitizedPageData {
  title: string | null;
  intro: string | null;
  email: string | null;
  website: string | null;
  pageUrl: string | null;
  likes: number | null;
  followers: number | null;
}

export interface SanitizedPostData {
  caption: string | null;
  text: string | null;
  postUrl: string | null;
  mediaUrls: string[];
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
}

export function sanitizeText(input: string | null | undefined): string | null {
  if (typeof input !== 'string') {
    return null;
  }

  let cleaned = stripMarkup(input.replace(/\r\n?/g, '\n'));
  cleaned = stripMarkup(decodeHtmlEntities(cleaned));

  cleaned = cleaned
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return cleaned.length > 0 ? cleaned : null;
}

export function sanitizeUrl(input: string | null | undefined): string | null {
  const sanitizedInput = sanitizeText(input);
  if (!sanitizedInput) {
    return null;
  }

  const normalizedInput = hasScheme(sanitizedInput) ? sanitizedInput : `https://${sanitizedInput}`;

  try {
    const parsed = new URL(normalizedInput);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    if (parsed.username || parsed.password) {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase();
    if (!isAllowedHostname(hostname)) {
      return null;
    }

    parsed.protocol = 'https:';
    parsed.hostname = hostname;
    parsed.port = '';

    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizePageData(data: Record<string, unknown>): SanitizedPageData {
  return {
    title: sanitizeText(getStringValue(data, 'title')),
    intro: sanitizeText(getStringValue(data, 'intro')),
    email: sanitizeText(getStringValue(data, 'email')),
    website: sanitizeText(getStringValue(data, 'website')),
    pageUrl: sanitizeUrl(getFirstStringValue(data, ['pageUrl', 'url'])),
    likes: sanitizeCount(getFirstValue(data, ['likes', 'likesCount'])),
    followers: sanitizeCount(getFirstValue(data, ['followers', 'followerCount'])),
  };
}

export function sanitizePostData(data: Record<string, unknown>): SanitizedPostData {
  return {
    caption: sanitizeText(getStringValue(data, 'caption')),
    text: sanitizeText(getStringValue(data, 'text')),
    postUrl: sanitizeUrl(getFirstStringValue(data, ['postUrl', 'url'])),
    mediaUrls: sanitizeMediaUrls(data),
    likes: sanitizeCount(getFirstValue(data, ['likes', 'likesCount'])),
    comments: sanitizeCount(getFirstValue(data, ['comments', 'commentsCount'])),
    shares: sanitizeCount(getFirstValue(data, ['shares', 'sharesCount'])),
    views: sanitizeCount(getFirstValue(data, ['views', 'viewsCount'])),
  };
}

function sanitizeMediaUrls(data: Record<string, unknown>): string[] {
  const directMediaUrls = data['mediaUrls'];
  if (Array.isArray(directMediaUrls)) {
    return directMediaUrls
      .map((value) => sanitizeUrl(typeof value === 'string' ? value : null))
      .filter((value): value is string => value !== null);
  }

  const singleMediaUrl = sanitizeUrl(getFirstStringValue(data, ['mediaUrl', 'thumbnailUrl']));
  return singleMediaUrl ? [singleMediaUrl] : [];
}

function sanitizeCount(value: unknown): number | null {
  const parsed = parseCount(value);
  if (parsed === null) {
    return null;
  }

  return Math.min(MAX_COUNT, Math.max(0, Math.trunc(parsed)));
}

function parseCount(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().replace(/,/g, '').replace(/\+/g, '');
  if (!normalized) {
    return null;
  }

  const match = normalized.match(/^(-?\d+(?:\.\d+)?)\s*([kmb])?$/i);
  if (!match) {
    return null;
  }

  const capturedValue = match[1];
  if (!capturedValue) {
    return null;
  }

  const numericValue = Number.parseFloat(capturedValue);
  if (!Number.isFinite(numericValue)) {
    return null;
  }

  const suffix = match[2]?.toLowerCase();
  const multiplier = suffix === 'k'
    ? 1_000
    : suffix === 'm'
      ? 1_000_000
      : suffix === 'b'
        ? 1_000_000_000
        : 1;

  return numericValue * multiplier;
}

function decodeHtmlEntities(value: string): string {
  return value.replace(HTML_ENTITY_PATTERN, (match) => {
    const normalized = match.slice(1, -1).toLowerCase();

    if (normalized.startsWith('#x')) {
      const codePoint = Number.parseInt(normalized.slice(2), 16);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }

    if (normalized.startsWith('#')) {
      const codePoint = Number.parseInt(normalized.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }

    return HTML_ENTITY_MAP[normalized] ?? match;
  });
}

function stripMarkup(value: string): string {
  return value
    .replace(SCRIPT_STYLE_PATTERN, '')
    .replace(BLOCK_TAG_PATTERN, '\n')
    .replace(TAG_PATTERN, ' ');
}

function hasScheme(value: string): boolean {
  return /^[a-z][a-z\d+.-]*:\/\//i.test(value);
}

function isAllowedHostname(hostname: string): boolean {
  return ALLOWED_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

function getFirstValue(data: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (Object.hasOwn(data, key)) {
      return data[key];
    }
  }

  return undefined;
}

function getStringValue(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  return typeof value === 'string' ? value : null;
}

function getFirstStringValue(data: Record<string, unknown>, keys: string[]): string | null {
  const value = getFirstValue(data, keys);
  return typeof value === 'string' ? value : null;
}
