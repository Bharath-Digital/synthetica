import { chromium, type Browser, type BrowserContext, type LaunchOptions, type Page } from 'playwright-core';

import { extractPageMetadata, extractPostCards, type PageMetadata, type ParsedFBPost } from './fb-post-parser.js';
import { isFacebookUrl, normalizeFBUrl, randomDelay, sleep } from './utils.js';

const DEFAULT_MAX_POSTS = 50;
const DEFAULT_SCROLL_PASSES = 5;
const DEFAULT_SCROLL_DELAY = 2_000;
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';

export interface FBPageScraperOptions {
  maxPosts?: number;
  scrollPasses?: number;
  scrollDelay?: number;
  headless?: boolean;
  executablePath?: string;
  proxyUrl?: string;
}

export interface FBPageScraperResult {
  posts: ParsedFBPost[];
  metadata: PageMetadata;
  scrapedAt: string;
  scrollsPerformed: number;
  error: string | null;
}

export async function scrapePageWithBrowser(
  pageUrl: string,
  options: FBPageScraperOptions = {},
): Promise<FBPageScraperResult> {
  const metadataFallback: PageMetadata = {
    pageName: null,
    pageCategory: null,
    followerCount: null,
  };
  const maxPosts = options.maxPosts ?? DEFAULT_MAX_POSTS;
  const scrollPasses = options.scrollPasses ?? DEFAULT_SCROLL_PASSES;
  const scrollDelay = options.scrollDelay ?? DEFAULT_SCROLL_DELAY;

  if (!isFacebookUrl(pageUrl)) {
    return {
      posts: [],
      metadata: metadataFallback,
      scrapedAt: new Date().toISOString(),
      scrollsPerformed: 0,
      error: 'URL is not a valid Facebook domain. Only facebook.com and related domains are allowed.',
    };
  }

  const normalizedUrl = normalizeFBUrl(pageUrl);

  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  let page: Page | null = null;
  let metadata = metadataFallback;
  let scrollsPerformed = 0;
  const postsByUrl = new Map<string, ParsedFBPost>();

  try {
    console.log(`Launching browser for Facebook scrape: ${normalizedUrl}`);
    browser = await launchBrowser(options);
    context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: DEFAULT_USER_AGENT,
      locale: 'en-US',
      timezoneId: 'America/New_York',
    });

    page = await context.newPage();
    page.setDefaultTimeout(30_000);

    console.log(`Navigating to ${normalizedUrl}`);
    await page.goto(normalizedUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });

    await Promise.allSettled([
      page.waitForSelector('[role="main"]', { timeout: 15_000 }),
      page.waitForLoadState('networkidle', { timeout: 15_000 }),
      page.waitForSelector('body', { timeout: 15_000 }),
    ]);
    await randomDelay(800, 1_600);

    metadata = await safeExtractMetadata(page, metadataFallback);
    await collectPosts(page, maxPosts, postsByUrl);

    for (let pass = 0; pass < scrollPasses && postsByUrl.size < maxPosts; pass += 1) {
      scrollsPerformed = pass + 1;
      console.log(`Scrolling Facebook page (${scrollsPerformed}/${scrollPasses})`);

      await page.evaluate(() => {
        const browserWindow = globalThis as typeof globalThis & {
          innerHeight?: number;
          scrollBy?: (options: { top: number; behavior: 'smooth' | 'auto' }) => void;
        };
        const viewportHeight = browserWindow.innerHeight ?? 1_080;

        browserWindow.scrollBy?.({ top: viewportHeight * 0.9, behavior: 'smooth' });
      });
      await sleep(scrollDelay);
      await randomDelay(Math.floor(scrollDelay * 0.25), Math.floor(scrollDelay * 0.75));
      await collectPosts(page, maxPosts, postsByUrl);
    }

    return {
      posts: Array.from(postsByUrl.values()).slice(0, maxPosts),
      metadata,
      scrapedAt: new Date().toISOString(),
      scrollsPerformed,
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown scraper error';
    console.log('Facebook page scrape failed', error);

    return {
      posts: Array.from(postsByUrl.values()).slice(0, maxPosts),
      metadata,
      scrapedAt: new Date().toISOString(),
      scrollsPerformed,
      error: message,
    };
  } finally {
    if (context) {
      await context.close().catch(() => undefined);
    }

    if (browser) {
      await closeBrowser(browser);
    }
  }
}

export async function closeBrowser(browser: Browser): Promise<void> {
  try {
    await browser.close();
  } catch (error) {
    console.log('Browser close failed', error);
  }
}

async function launchBrowser(options: FBPageScraperOptions): Promise<Browser> {
  const launchOptions: LaunchOptions = {
    headless: options.headless ?? true,
  };

  if (options.executablePath) {
    launchOptions.executablePath = options.executablePath;
  }

  if (options.proxyUrl) {
    launchOptions.proxy = { server: options.proxyUrl };
  }

  return chromium.launch(launchOptions);
}

async function safeExtractMetadata(page: Page, fallback: PageMetadata): Promise<PageMetadata> {
  try {
    return await extractPageMetadata(page);
  } catch (error) {
    console.log('Facebook metadata extraction failed', error);
    return fallback;
  }
}

async function collectPosts(
  page: Page,
  maxPosts: number,
  postsByUrl: Map<string, ParsedFBPost>,
): Promise<void> {
  try {
    const posts = await extractPostCards(page, maxPosts);
    for (const post of posts) {
      if (!postsByUrl.has(post.postUrl)) {
        postsByUrl.set(post.postUrl, post);
      }

      if (postsByUrl.size >= maxPosts) {
        break;
      }
    }

    console.log(`Collected ${postsByUrl.size} Facebook posts so far`);
  } catch (error) {
    console.log('Facebook post extraction pass failed', error);
  }
}
