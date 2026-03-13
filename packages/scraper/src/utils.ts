const FB_PROTOCOL_RE = /^[a-z]+:\/\//i;
const FB_NUMERIC_RE = /(-?\d+(?:\.\d+)?)\s*([kmb])?/i;
const FB_ID_RE = /[A-Za-z0-9_-]+/;
const ALLOWED_FB_DOMAINS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'mbasic.facebook.com',
  'web.facebook.com',
  'fb.watch',
  'fb.me',
]);

export function parseEngagementText(text: string): number {
  const normalized = text.trim().replace(/,/g, '').replace(/\+/g, '');

  if (!normalized) {
    return 0;
  }

  const match = normalized.match(FB_NUMERIC_RE);
  if (!match) {
    return 0;
  }

  const capturedValue = match[1];
  if (!capturedValue) {
    return 0;
  }

  const value = Number.parseFloat(capturedValue);
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }

  const suffix = match[2]?.toLowerCase();
  const multiplier = suffix === 'k'
    ? 1_000
    : suffix === 'm'
      ? 1_000_000
      : suffix === 'b'
        ? 1_000_000_000
        : 1;

  return Math.round(value * multiplier);
}

export function isFacebookUrl(url: string): boolean {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    return ALLOWED_FB_DOMAINS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function normalizeFBUrl(url: string): string {
  const input = url.trim();
  if (!input) {
    return input;
  }

  const withScheme = FB_PROTOCOL_RE.test(input) ? input : `https://${input}`;

  try {
    const parsedUrl = new URL(withScheme);
    const normalizedHost = normalizeHost(parsedUrl.hostname.toLowerCase());
    const normalizedPath = parsedUrl.pathname.replace(/\/{2,}/g, '/').replace(/\/$/, '') || '/';
    const normalizedUrl = new URL(`https://${normalizedHost}${normalizedPath}`);

    if (normalizedHost === 'www.facebook.com') {
      for (const key of ['v', 'story_fbid', 'fbid', 'id']) {
        const value = parsedUrl.searchParams.get(key);
        if (value) {
          normalizedUrl.searchParams.set(key, value);
        }
      }
    }

    return normalizedUrl.toString().replace(/\/$/, normalizedPath === '/' ? '/' : '');
  } catch {
    return withScheme;
  }
}

export function extractFBPostId(url: string): string | null {
  const normalizedUrl = normalizeFBUrl(url);

  try {
    const parsedUrl = new URL(normalizedUrl);
    const segments = parsedUrl.pathname.split('/').filter(Boolean);
    const patterns = [
      { marker: 'reel', offset: 1 },
      { marker: 'posts', offset: 1 },
      { marker: 'permalink', offset: 1 },
      { marker: 'videos', offset: 1 },
    ];

    for (const pattern of patterns) {
      const markerIndex = segments.findIndex((segment) => segment === pattern.marker);
      const candidate = markerIndex >= 0 ? segments[markerIndex + pattern.offset] : null;
      const sanitized = sanitizeId(candidate);
      if (sanitized) {
        return sanitized;
      }
    }

    const watchId = sanitizeId(parsedUrl.searchParams.get('v'));
    if (watchId) {
      return watchId;
    }

    const storyId =
      sanitizeId(parsedUrl.searchParams.get('story_fbid')) ??
      sanitizeId(parsedUrl.searchParams.get('fbid'));
    if (storyId) {
      return storyId;
    }

    if (parsedUrl.hostname === 'fb.watch') {
      return sanitizeId(segments[0]);
    }

    return null;
  } catch {
    return null;
  }
}

export async function sleep(ms: number): Promise<void> {
  const duration = Math.max(0, ms);
  await new Promise((resolve) => setTimeout(resolve, duration));
}

export async function randomDelay(min: number, max: number): Promise<void> {
  const lower = Math.min(min, max);
  const upper = Math.max(min, max);
  const duration = Math.floor(Math.random() * (upper - lower + 1)) + lower;
  await sleep(duration);
}

function normalizeHost(hostname: string): string {
  if (hostname === 'fb.watch' || hostname === 'www.fb.watch') {
    return 'fb.watch';
  }

  if (
    hostname === 'facebook.com' ||
    hostname === 'www.facebook.com' ||
    hostname === 'm.facebook.com' ||
    hostname === 'mbasic.facebook.com'
  ) {
    return 'www.facebook.com';
  }

  return hostname;
}

function sanitizeId(value: string | undefined | null): string | null {
  if (!value) {
    return null;
  }

  const match = value.match(FB_ID_RE);
  return match?.[0] ?? null;
}
