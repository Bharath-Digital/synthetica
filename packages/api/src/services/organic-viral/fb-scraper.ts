const DEFAULT_MAX_POSTS = 200;
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
const ALLOWED_FB_DOMAINS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'mbasic.facebook.com',
  'web.facebook.com',
  'fb.watch',
  'fb.me',
]);

export interface ScrapedFBPost {
  postUrl: string;
  postType: 'reel' | 'video' | 'photo' | 'text' | 'link' | 'carousel';
  caption: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  videoDurationSec: number | null;
  thumbnailUrl: string | null;
  postedAt: string | null;
  fbPostId: string | null;
}

export interface FBScraperOptions {
  maxPosts?: number;
  sinceDate?: string;
  proxyUrl?: string;
  scraperEndpointUrl?: string;
  userAgent?: string;
}

export interface FBScraperResult {
  posts: ScrapedFBPost[];
  pageName: string | null;
  pageCategory: string | null;
  followerCount: number | null;
  scrapedAt: string;
  error: string | null;
}

export function isFacebookUrl(url: string): boolean {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    const hostname = parsed.hostname.toLowerCase();
    return ALLOWED_FB_DOMAINS.has(hostname);
  } catch {
    return false;
  }
}

export async function scrapePagePosts(
  pageUrl: string,
  options: FBScraperOptions = {},
): Promise<FBScraperResult> {
  if (!isFacebookUrl(pageUrl)) {
    return {
      posts: [],
      pageName: null,
      pageCategory: null,
      followerCount: null,
      scrapedAt: new Date().toISOString(),
      error: 'URL is not a valid Facebook domain. Only facebook.com and related domains are allowed.',
    };
  }

  const normalizedPageUrl = normalizeFBUrl(pageUrl);
  const maxPosts = options.maxPosts ?? DEFAULT_MAX_POSTS;

  if (options.scraperEndpointUrl) {
    try {
      const response = await fetch(options.scraperEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageUrl: normalizedPageUrl,
          maxPosts,
          proxyUrl: options.proxyUrl,
        }),
      });

      if (response.ok) {
        const data = await response.json() as FBScraperResult;
        return {
          ...data,
          scrapedAt: new Date().toISOString(),
        };
      }
    } catch (error) {
      console.error('External scraper failed, falling back', error);
    }
  }

  return {
    posts: [],
    pageName: null,
    pageCategory: null,
    followerCount: null,
    scrapedAt: new Date().toISOString(),
    error: 'External scraper not available. Set SCRAPER_ENDPOINT_URL to enable full page scraping.',
  };
}

export async function scrapeIndividualPost(
  postUrl: string,
  options: Pick<FBScraperOptions, 'proxyUrl' | 'userAgent'> = {},
): Promise<ScrapedFBPost | null> {
  if (!isFacebookUrl(postUrl)) {
    return null;
  }

  const normalizedUrl = normalizeFBUrl(postUrl);

  try {
    const response = await fetch(buildFetchUrl(normalizedUrl, options.proxyUrl), {
      headers: {
        'accept':
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'user-agent': options.userAgent ?? DEFAULT_USER_AGENT,
      },
      redirect: 'follow',
    });

    if (!response.ok) {
      return null;
    }

    const html = await response.text();
    const ogTitle = extractMetaContent(html, 'property', 'og:title');
    const ogDescription = extractMetaContent(html, 'property', 'og:description');
    const ogImage = extractMetaContent(html, 'property', 'og:image');
    const ogVideo = extractMetaContent(html, 'property', 'og:video');
    const publishedTime =
      extractMetaContent(html, 'property', 'article:published_time') ??
      extractMetaContent(html, 'name', 'article:published_time');
    const videoDurationRaw =
      extractMetaContent(html, 'property', 'og:video:duration') ??
      extractMetaContent(html, 'name', 'og:video:duration');

    const caption = firstNonEmpty(ogDescription, ogTitle);
    const thumbnailUrl = ogImage ?? null;
    const videoDurationSec = parseInteger(videoDurationRaw);
    const postType = inferPostType(normalizedUrl, ogVideo, ogImage);

    return {
      postUrl: normalizedUrl,
      postType,
      caption,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      videoDurationSec,
      thumbnailUrl,
      postedAt: publishedTime ?? null,
      fbPostId: extractFBPostId(normalizedUrl),
    };
  } catch {
    return null;
  }
}

export function parseEngagementText(text: string): number {
  const normalized = text.trim().replace(/,/g, '').replace(/\+/g, '');

  if (!normalized) {
    return 0;
  }

  const match = normalized.match(/(-?\d+(?:\.\d+)?)\s*([kmb])?/i);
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

export function extractFBPostId(url: string): string | null {
  const normalizedUrl = normalizeFBUrl(url);

  try {
    const parsedUrl = new URL(normalizedUrl);
    const segments = parsedUrl.pathname.split('/').filter(Boolean);

    const directSegmentPatterns = [
      { marker: 'reel', offset: 1 },
      { marker: 'posts', offset: 1 },
      { marker: 'permalink', offset: 1 },
      { marker: 'videos', offset: 1 },
    ];

    for (const pattern of directSegmentPatterns) {
      const markerIndex = segments.findIndex((segment) => segment === pattern.marker);
      const candidate = markerIndex >= 0 ? segments[markerIndex + pattern.offset] : null;
      const sanitizedCandidate = sanitizeId(candidate);
      if (sanitizedCandidate) {
        return sanitizedCandidate;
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

/**
 * Extract the Facebook page name/URL from a reel or post URL.
 * Tries: 1) path segment before /reel/ or /posts/, 2) OG metadata fetch
 * Returns { pageUrl, pageName } or null if can't detect.
 */
export async function detectPageFromPostUrl(
  postUrl: string,
  options: Pick<FBScraperOptions, 'proxyUrl' | 'userAgent'> = {},
): Promise<{ pageUrl: string; pageName: string } | null> {
  if (!isFacebookUrl(postUrl)) {
    return null;
  }

  const normalizedUrl = normalizeFBUrl(postUrl);

  try {
    const parsedUrl = new URL(normalizedUrl);
    const segments = parsedUrl.pathname.split('/').filter(Boolean);

    // Check if page name is in URL path: /PageName/reel/123 or /PageName/posts/123
    const contentMarkers = ['reel', 'reels', 'posts', 'videos', 'photos', 'permalink'];
    for (const marker of contentMarkers) {
      const markerIndex = segments.findIndex((s) => s === marker);
      if (markerIndex > 0) {
        const candidatePage = segments[markerIndex - 1];
        // Skip numeric-only segments (user IDs, not page names)
        if (candidatePage && !/^\d+$/.test(candidatePage)) {
          return {
            pageUrl: `https://www.facebook.com/${candidatePage}`,
            pageName: candidatePage,
          };
        }
      }
    }

    // Fallback: fetch the post and extract page info from OG tags
    const response = await fetch(buildFetchUrl(normalizedUrl, options.proxyUrl), {
      headers: {
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'user-agent': options.userAgent ?? DEFAULT_USER_AGENT,
      },
      redirect: 'follow',
    });

    if (!response.ok) {
      return null;
    }

    const html = await response.text();

    // Try og:site_name or article:author for page name
    const siteName = extractMetaContent(html, 'property', 'og:site_name');
    const articleAuthor = extractMetaContent(html, 'property', 'article:author');

    // Extract page URL from article:author (usually https://www.facebook.com/PageName)
    if (articleAuthor && isFacebookUrl(articleAuthor)) {
      const authorUrl = new URL(articleAuthor);
      const authorSegments = authorUrl.pathname.split('/').filter(Boolean);
      const pageName = authorSegments[0];
      if (pageName && !/^\d+$/.test(pageName)) {
        return {
          pageUrl: `https://www.facebook.com/${pageName}`,
          pageName: siteName || pageName,
        };
      }
    }

    // Try to extract from og:url — sometimes it includes the page name
    const ogUrl = extractMetaContent(html, 'property', 'og:url');
    if (ogUrl && isFacebookUrl(ogUrl)) {
      const ogParsed = new URL(ogUrl);
      const ogSegments = ogParsed.pathname.split('/').filter(Boolean);
      for (const marker of contentMarkers) {
        const mi = ogSegments.findIndex((s) => s === marker);
        if (mi > 0) {
          const candidate = ogSegments[mi - 1];
          if (candidate && !/^\d+$/.test(candidate)) {
            return {
              pageUrl: `https://www.facebook.com/${candidate}`,
              pageName: siteName || candidate,
            };
          }
        }
      }
    }

    // Last resort: if we have a site_name, use it
    if (siteName && siteName !== 'Facebook') {
      return {
        pageUrl: `https://www.facebook.com/${encodeURIComponent(siteName)}`,
        pageName: siteName,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function normalizeFBUrl(url: string): string {
  const input = url.trim();
  if (!input) {
    return input;
  }

  const withScheme = /^[a-z]+:\/\//i.test(input) ? input : `https://${input}`;

  try {
    const parsedUrl = new URL(withScheme);
    const hostname = parsedUrl.hostname.toLowerCase();
    const normalizedHost = normalizeHost(hostname);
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

function buildFetchUrl(normalizedUrl: string, proxyUrl?: string): string {
  if (!proxyUrl) {
    return normalizedUrl;
  }

  return normalizedUrl;
}

function extractMetaContent(html: string, attribute: 'property' | 'name', value: string): string | null {
  const escapedValue = escapeRegExp(value);
  const patterns = [
    new RegExp(
      `<meta[^>]*${attribute}=["']${escapedValue}["'][^>]*content=["']([^"']*)["'][^>]*>`,
      'i',
    ),
    new RegExp(
      `<meta[^>]*content=["']([^"']*)["'][^>]*${attribute}=["']${escapedValue}["'][^>]*>`,
      'i',
    ),
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    const content = match?.[1];
    if (content) {
      return decodeHtmlEntities(content.trim());
    }
  }

  return null;
}

function inferPostType(
  normalizedUrl: string,
  ogVideo: string | null,
  ogImage: string | null,
): ScrapedFBPost['postType'] {
  const lowerUrl = normalizedUrl.toLowerCase();

  if (lowerUrl.includes('/reel/') || lowerUrl.includes('fb.watch')) {
    return 'reel';
  }

  if (lowerUrl.includes('/videos/') || lowerUrl.includes('/watch/') || ogVideo) {
    return 'video';
  }

  if (lowerUrl.includes('/photos/') || lowerUrl.includes('/photo.php')) {
    return 'photo';
  }

  if (lowerUrl.includes('/posts/')) {
    return ogImage ? 'photo' : 'text';
  }

  return ogImage ? 'link' : 'text';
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

  const match = value.match(/[A-Za-z0-9_-]+/);
  return match?.[0] ?? null;
}

function parseInteger(value: string | null): number | null {
  if (!value) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function firstNonEmpty(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    if (value && value.trim()) {
      return value.trim();
    }
  }

  return null;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
