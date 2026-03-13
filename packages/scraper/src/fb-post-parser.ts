import type { Page } from 'playwright-core';

import { extractFBPostId, normalizeFBUrl, parseEngagementText } from './utils.js';

export interface ParsedFBPost {
  postUrl: string;
  postType: 'reel' | 'video' | 'photo' | 'text' | 'link' | 'carousel';
  caption: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  thumbnailUrl: string | null;
  postedAt: string | null;
  fbPostId: string | null;
}

export interface PageMetadata {
  pageName: string | null;
  pageCategory: string | null;
  followerCount: number | null;
}

interface RawParsedPost {
  postUrl: string | null;
  caption: string | null;
  likesText: string | null;
  commentsText: string | null;
  sharesText: string | null;
  postedAt: string | null;
  thumbnailUrl: string | null;
  interactionLabels: string[];
  visibleTexts: string[];
}

const POST_CONTAINER_SELECTORS = [
  '[role="article"]',
  'div[data-pagelet^="FeedUnit"]',
  'div[data-pagelet*="ProfileTimeline"]',
];

export async function extractPageMetadata(page: Page): Promise<PageMetadata> {
  console.log('Extracting Facebook page metadata');

  const metadata = await page.evaluate(() => {
    const browserDocument = (globalThis as typeof globalThis & {
      document?: {
        body?: {
          textContent?: string | null;
          querySelectorAll?: (selector: string) => Iterable<{
            textContent?: string | null;
          }>;
        } | null;
        querySelector: (selector: string) => {
          textContent?: string | null;
          querySelectorAll?: (selector: string) => Iterable<{
            textContent?: string | null;
          }>;
        } | null;
      };
    }).document;

    if (!browserDocument) {
      return {
        pageName: null,
        pageCategory: null,
        followerText: null,
      };
    }

    const cleanText = (value: string | null | undefined): string | null => {
      if (!value) {
        return null;
      }

      const collapsed = value.replace(/\s+/g, ' ').trim();
      return collapsed || null;
    };

    const textFromElement = (element: { textContent?: string | null } | null): string | null => {
      if (!element) {
        return null;
      }

      return cleanText(element.textContent);
    };

    const pageName =
      textFromElement(browserDocument.querySelector('h1')) ??
      textFromElement(browserDocument.querySelector('[role="main"] h2')) ??
      textFromElement(browserDocument.querySelector('[role="main"] strong'));

    const headerRoot =
      browserDocument.querySelector('[role="main"]') ??
      browserDocument.querySelector('main') ??
      browserDocument.body;

    const candidateTexts = Array.from(headerRoot?.querySelectorAll?.('span, a, div') ?? [])
      .slice(0, 120)
      .map((node: { textContent?: string | null }) => cleanText(node.textContent))
      .filter((value): value is string => Boolean(value));

    let pageCategory: string | null = null;
    let followerText: string | null = null;

    for (const value of candidateTexts) {
      const lower = value.toLowerCase();

      if (!followerText && (lower.includes('followers') || lower.includes('likes'))) {
        followerText = value;
      }

      if (
        !pageCategory &&
        value !== pageName &&
        !lower.includes('follow') &&
        !lower.includes('like') &&
        !lower.includes('message') &&
        !lower.includes('send email') &&
        !lower.includes('whatsapp')
      ) {
        pageCategory = value;
      }

      if (pageCategory && followerText) {
        break;
      }
    }

    return {
      pageName,
      pageCategory,
      followerText,
    };
  });

  return {
    pageName: metadata.pageName,
    pageCategory: metadata.pageCategory,
    followerCount: metadata.followerText ? parseEngagementText(metadata.followerText) : null,
  };
}

export async function extractPostCards(page: Page, maxPosts: number): Promise<ParsedFBPost[]> {
  console.log(`Extracting Facebook post cards (target ${maxPosts})`);

  const rawPosts = await page.evaluate(
    ({ selectors, limit }) => {
      const browserDocument = (globalThis as typeof globalThis & {
        document?: {
          querySelectorAll: (selector: string) => Iterable<unknown>;
        };
        location?: { origin?: string };
      }).document;
      const locationOrigin = (globalThis as typeof globalThis & {
        location?: { origin?: string };
      }).location?.origin ?? 'https://www.facebook.com';

      if (!browserDocument) {
        return [];
      }

      const cleanText = (value: string | null | undefined): string | null => {
        if (!value) {
          return null;
        }

        const collapsed = value.replace(/\s+/g, ' ').trim();
        return collapsed || null;
      };

      const toAbsoluteUrl = (href: string | null): string | null => {
        if (!href) {
          return null;
        }

        try {
          return new URL(href, locationOrigin).toString();
        } catch {
          return null;
        }
      };

      const collectTexts = (root: {
        textContent?: string | null;
        getAttribute?: (name: string) => string | null;
        querySelectorAll?: (selector: string) => Iterable<{
          textContent?: string | null;
          getAttribute?: (name: string) => string | null;
        }>;
      }): string[] => {
        const values = new Set<string>();

        const push = (value: string | null | undefined) => {
          const cleaned = cleanText(value);
          if (cleaned) {
            values.add(cleaned);
          }
        };

        push(root.textContent);
        push(root.getAttribute?.('aria-label'));

        for (const element of root.querySelectorAll?.('[aria-label], span, a, div') ?? []) {
          push(element.getAttribute?.('aria-label'));
          push(element.textContent);
        }

        return Array.from(values);
      };

      const findPostUrl = (root: {
        querySelectorAll?: (selector: string) => Iterable<{
          href?: string;
          getAttribute?: (name: string) => string | null;
        }>;
      }): string | null => {
        const anchors = Array.from(root.querySelectorAll?.('a[href]') ?? []);
        const priorityPatterns = ['/posts/', '/reel/', '/videos/', '/photos/', '/permalink/', 'story_fbid=', 'fbid='];

        for (const pattern of priorityPatterns) {
          const match = anchors.find((anchor) => anchor.href?.includes(pattern));
          const absolute = toAbsoluteUrl(match?.getAttribute?.('href') ?? match?.href ?? null);
          if (absolute) {
            return absolute;
          }
        }

        const fallback = anchors.find((anchor) => anchor.href?.includes('facebook.com'));
        return toAbsoluteUrl(fallback?.getAttribute?.('href') ?? fallback?.href ?? null);
      };

      const findCaption = (root: {
        querySelectorAll?: (selector: string) => Iterable<{
          textContent?: string | null;
        }>;
      }): string | null => {
        const selectorsToTry = [
          'div[data-ad-preview="message"]',
          'div[dir="auto"]',
          '[data-testid="post_message"]',
          '[data-ad-comet-preview="message"]',
        ];

        for (const selector of selectorsToTry) {
          const nodes = Array.from(root.querySelectorAll?.(selector) ?? []);
          for (const node of nodes) {
            const text = cleanText(node.textContent);
            if (text && text.length > 1) {
              return text;
            }
          }
        }

        return null;
      };

      const getCountText = (texts: string[], patterns: RegExp[]): string | null => {
        for (const text of texts) {
          if (patterns.some((pattern) => pattern.test(text))) {
            return text;
          }
        }

        return null;
      };

      const results: RawParsedPost[] = [];
      const seen = new Set<unknown>();

      for (const selector of selectors) {
        const nodes = Array.from(browserDocument.querySelectorAll(selector) ?? []);
        for (const node of nodes) {
          if (seen.has(node)) {
            continue;
          }

          seen.add(node);
          const articleNode = node as {
            querySelector?: (selector: string) => {
              getAttribute?: (name: string) => string | null;
              src?: string | null;
            } | null;
            querySelectorAll?: (selector: string) => Iterable<{
              textContent?: string | null;
              getAttribute?: (name: string) => string | null;
            }>;
            textContent?: string | null;
            getAttribute?: (name: string) => string | null;
          };
          const texts = collectTexts(articleNode);
          const interactionLabels = Array.from(
            new Set(
              Array.from(articleNode.querySelectorAll?.('[aria-label]') ?? [])
                .map((element) => cleanText(element.getAttribute?.('aria-label')))
                .filter((value): value is string => Boolean(value)),
            ),
          );

          const postedAt =
            cleanText(articleNode.querySelector?.('a[aria-label][href*="/posts/"]')?.getAttribute?.('aria-label')) ??
            cleanText(articleNode.querySelector?.('a[aria-label][href*="/reel/"]')?.getAttribute?.('aria-label')) ??
            cleanText(articleNode.querySelector?.('a[aria-label][href*="/videos/"]')?.getAttribute?.('aria-label')) ??
            cleanText(articleNode.querySelector?.('abbr')?.getAttribute?.('title')) ??
            cleanText(articleNode.querySelector?.('time')?.getAttribute?.('datetime'));

          results.push({
            postUrl: findPostUrl(articleNode),
            caption: findCaption(articleNode),
            likesText: getCountText(texts, [/\blikes?\b/i, /\breactions?\b/i, /^[0-9.,]+\s*[kmb]?\s*$/i]),
            commentsText: getCountText(texts, [/\bcomments?\b/i]),
            sharesText: getCountText(texts, [/\bshares?\b/i]),
            postedAt,
            thumbnailUrl:
              articleNode.querySelector?.('img[src]')?.src ??
              articleNode.querySelector?.('image[xlink\\:href]')?.getAttribute?.('xlink:href') ??
              null,
            interactionLabels,
            visibleTexts: texts,
          });

          if (results.length >= limit * 3) {
            return results;
          }
        }
      }

      return results;
    },
    { selectors: POST_CONTAINER_SELECTORS, limit: maxPosts },
  );

  const dedupedPosts = new Map<string, ParsedFBPost>();

  for (const rawPost of rawPosts) {
    try {
      const normalizedUrl = rawPost.postUrl ? normalizeFBUrl(rawPost.postUrl) : null;
      if (!normalizedUrl || dedupedPosts.has(normalizedUrl)) {
        continue;
      }

      const interactionText = [...rawPost.interactionLabels, ...rawPost.visibleTexts].join(' | ');
      const post = buildParsedPost(normalizedUrl, rawPost, interactionText);

      dedupedPosts.set(normalizedUrl, post);
      if (dedupedPosts.size >= maxPosts) {
        break;
      }
    } catch (error) {
      console.log('Skipping malformed Facebook post card', error);
    }
  }

  return Array.from(dedupedPosts.values());
}

function buildParsedPost(postUrl: string, rawPost: RawParsedPost, interactionText: string): ParsedFBPost {
  const likesCount = pickEngagementCount(rawPost.likesText, interactionText, ['like', 'reaction']);
  const commentsCount = pickEngagementCount(rawPost.commentsText, interactionText, ['comment']);
  const sharesCount = pickEngagementCount(rawPost.sharesText, interactionText, ['share']);

  return {
    postUrl,
    postType: inferPostType(postUrl, rawPost.thumbnailUrl, rawPost.caption),
    caption: rawPost.caption,
    likesCount,
    commentsCount,
    sharesCount,
    thumbnailUrl: rawPost.thumbnailUrl,
    postedAt: rawPost.postedAt,
    fbPostId: extractFBPostId(postUrl),
  };
}

function inferPostType(
  postUrl: string,
  thumbnailUrl: string | null,
  caption: string | null,
): ParsedFBPost['postType'] {
  const lowerUrl = postUrl.toLowerCase();

  if (lowerUrl.includes('/reel/') || lowerUrl.includes('fb.watch')) {
    return 'reel';
  }

  if (lowerUrl.includes('/videos/') || lowerUrl.includes('/watch/')) {
    return 'video';
  }

  if (lowerUrl.includes('/photos/') || lowerUrl.includes('/photo.php')) {
    return 'photo';
  }

  if (lowerUrl.includes('/posts/')) {
    return thumbnailUrl ? 'photo' : 'text';
  }

  if (thumbnailUrl && caption) {
    return 'link';
  }

  return thumbnailUrl ? 'carousel' : 'text';
}

function pickEngagementCount(
  primaryText: string | null,
  fallbackText: string,
  keywords: string[],
): number {
  const preferred = primaryText ? parseEngagementText(primaryText) : 0;
  if (preferred > 0) {
    return preferred;
  }

  const patterns = keywords.map((keyword) => new RegExp(`(\\d[\\d.,]*\\s*[kmb]?)\\s+${keyword}s?`, 'i'));

  for (const pattern of patterns) {
    const match = fallbackText.match(pattern);
    if (match?.[1]) {
      return parseEngagementText(match[1]);
    }
  }

  return 0;
}
