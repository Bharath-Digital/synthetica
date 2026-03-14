/**
 * Scan Job Service — Stub-only ingestion
 * 
 * CF Worker does NOT scrape Facebook. It stores stub posts in the DB.
 * The local Camoufox scraper agent enriches them with real engagement data.
 */
import type { NeonQueryFunction } from '@neondatabase/serverless';
import { upsertFBPost } from '../../db/neon.js';
import { normalizeFBUrl } from './fb-scraper.js';

type StoredFBPost = Awaited<ReturnType<typeof upsertFBPost>>;

export interface PostIngestionResult {
  ingested: number;
  failed: number;
  posts: StoredFBPost[];
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
// This function is kept for type compatibility with the route handler.

export async function runPostIngestion(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  urls: string[],
  pageId?: string
): Promise<PostIngestionResult> {
  const posts: StoredFBPost[] = [];
  const scrapedAt = new Date().toISOString();
  let ingested = 0;
  let failed = 0;

  console.log('[organic-viral] Starting post ingestion', {
    orgId,
    urls: urls.length,
    pageId: pageId ?? null,
  });

  for (const url of urls) {
    try {
      // Store stub post — Camoufox local scraper will enrich with real data
      if (!pageId) {
        failed += 1;
        console.log('[organic-viral] Post ingestion skipped (no pageId)', { orgId, url });
        continue;
      }

      const storedPost = await upsertFBPost(sql, {
        orgId,
        pageId,
        postUrl: normalizeFBUrl(url),
        postType: url.includes('/reel/') ? 'reel' : url.includes('/videos/') ? 'video' : 'text',
        caption: null,
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        viralScore: 0,
        rawEngagement: 0,
        postedAt: null,
      });

      posts.push(storedPost);
      ingested += 1;
      console.log('[organic-viral] Stored stub post (pending Camoufox enrichment)', { orgId, url });
    } catch (error) {
      failed += 1;
      console.log('[organic-viral] Post ingestion failed', {
        orgId,
        url,
        error: formatError(error),
      });
    }
  }

  console.log('[organic-viral] Finished post ingestion', {
    orgId,
    ingested,
    failed,
  });

  return {
    ingested,
    failed,
    posts,
  };
}

// Scan execution is handled by the local Camoufox scraper agent.
// CF Worker only creates scan jobs — the local cron polls for pending jobs.
export async function handleWeeklyScan(
  _neonUrl: string,
  _orgId: string,
  _options?: { scraperEndpointUrl?: string }
): Promise<void> {
  // No-op: Camoufox local agent handles actual scraping
  console.log('[organic-viral] Weekly scan triggered — pending Camoufox pickup');
}

export async function handleOnDemandScan(
  _neonUrl: string,
  _orgId: string,
  _options?: { scraperEndpointUrl?: string }
): Promise<void> {
  // No-op: Camoufox local agent handles actual scraping
  console.log('[organic-viral] On-demand scan triggered — pending Camoufox pickup');
}
