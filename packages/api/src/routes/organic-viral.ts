import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
// @ts-ignore — pg types not installed, runtime works with nodejs_compat
import pg from 'pg';
import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type {
  ApiResponse,
  PaginatedResponse,
  FBPostType,
  OrganicViralTimingSnapshot,
} from '@synthetica/shared';
import { generateId, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@synthetica/shared';
import { isFacebookUrl, normalizeFBUrl, detectPageFromPostUrl } from '../services/organic-viral/fb-scraper.js';
import {
  createMonitoredPage,
  getMonitoredPagesByOrg,
  getMonitoredPageById,
  deleteMonitoredPage,
  getFBPostsByOrg,
  getFBPostsByPage,
  upsertFBPost,
  getViralHighlights,
  getOptimalTimingSnapshot,
  createScan,
  getScansByOrg,
  updatePostMedia,
  type MonitoredFBPage,
  type FBOrganicPost,
  type OrganicViralScan,
} from '../db/neon.js';

const app = new Hono<HonoEnv>();

type OrganicViralSortBy = 'postedAt' | 'viralScore' | 'createdAt';
type OrganicViralSortOrder = 'asc' | 'desc';
type OrganicViralPostType = FBPostType;

interface CreatePageBody {
  pageUrl: string;
  pageName?: string;
  pageCategory?: string;
}

interface IngestPostsBody {
  urls: string[];
  pageId?: string;
}

interface PostEnrichmentBody {
  mediaType?: FBOrganicPost['mediaType'];
  mediaUrl?: string | null;
  r2VideoKey?: string | null;
  r2OriginalKey?: string | null;
  mediaWidth?: number | null;
  mediaHeight?: number | null;
}

interface BatchAnalyzeBody {
  postIds: Array<number | string>;
}

interface CronAnalyzeBody {
  limit?: number;
}

interface OrganicViralPostsQuery {
  page: number;
  limit: number;
  sortBy: OrganicViralSortBy;
  sortOrder: OrganicViralSortOrder;
  postType?: OrganicViralPostType;
  pageId?: string;
  minViralScore?: number;
  dateFrom?: string;
  dateTo?: string;
}

const ORGANIC_VIRAL_ANALYSIS_TYPES = [
  'dna',
  'velocity',
  'contagion',
  'sound',
  'decay',
  'sentiment',
  'hook',
  'geo',
  'hashtag',
  'timing',
] as const;

type OrganicViralAnalysisName = typeof ORGANIC_VIRAL_ANALYSIS_TYPES[number];

interface OrganicViralAnalysisResult {
  analysis: OrganicViralAnalysisName;
  score: number;
  summary: string;
  data: Record<string, unknown>;
  analyzedAt: string;
}

interface OrganicViralAnalysisFailure {
  analysis: OrganicViralAnalysisName;
  error: string;
}

interface OrganicViralPostAnalysisResponse {
  postId: number;
  completed: number;
  failed: number;
  analyses: Partial<Record<OrganicViralAnalysisName, OrganicViralAnalysisResult>>;
  errors: OrganicViralAnalysisFailure[];
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function parsePositiveInteger(value: string | undefined, fallback: number): number | null {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
}

function parseDate(value: string | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return null;
  }

  return new Date(timestamp).toISOString();
}

function toNullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function toNullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function toNumber(value: unknown): number {
  return Number(value ?? 0);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, precision: number = 2): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function isNullableUrl(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && isValidUrl(value));
}

function isNullableNonEmptyString(value: unknown): value is string | null {
  return value === null || isNonEmptyString(value);
}

function isNullablePositiveNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value) && value > 0);
}

function getNeonUrl(env: HonoEnv['Bindings']): string {
  return env.NEON_DATABASE_URL || env.NEON_URL || '';
}

function parsePostId(value: string | number): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
}

function parsePostIds(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }

  const parsed = value
    .map((item) => (typeof item === 'string' || typeof item === 'number' ? parsePostId(item) : null))
    .filter((item): item is number => item !== null);

  if (parsed.length !== value.length) {
    return null;
  }

  return Array.from(new Set(parsed));
}

function tokenizeCaption(caption: string | null): string[] {
  if (!caption) {
    return [];
  }

  return caption
    .toLowerCase()
    .split(/[^a-z0-9#@]+/g)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3);
}

function extractHashtags(caption: string | null): string[] {
  if (!caption) {
    return [];
  }

  const matches = caption.match(/#[a-z0-9_]+/gi) ?? [];
  return Array.from(new Set(matches.map((tag) => tag.toLowerCase())));
}

function extractLeadingHook(caption: string | null): string {
  if (!caption) {
    return '';
  }

  const [hookCandidate] = caption
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return (hookCandidate ?? caption).slice(0, 140);
}

function getPostTimestamp(post: FBOrganicPost): Date {
  return new Date(post.postedAt ?? post.scrapedAt ?? post.createdAt);
}

function getPostAgeHours(post: FBOrganicPost): number {
  const timestamp = getPostTimestamp(post).getTime();
  if (Number.isNaN(timestamp)) {
    return 0;
  }

  return Math.max(0, (Date.now() - timestamp) / (1000 * 60 * 60));
}

function getEngagementRate(post: FBOrganicPost): number {
  const denominator = Math.max(1, post.likesCount + post.commentsCount + post.sharesCount);
  return post.rawEngagement > 0
    ? post.rawEngagement / denominator
    : (post.likesCount + post.commentsCount * 2 + post.sharesCount * 3) / denominator;
}

function getSentimentStats(caption: string | null): { score: number; positiveHits: number; negativeHits: number } {
  const positiveWords = new Set([
    'amazing', 'best', 'bold', 'easy', 'epic', 'free', 'fresh', 'good', 'great', 'happy',
    'launch', 'love', 'new', 'perfect', 'powerful', 'save', 'smart', 'strong', 'win',
  ]);
  const negativeWords = new Set([
    'bad', 'boring', 'broken', 'cheap', 'delay', 'difficult', 'fail', 'late', 'problem',
    'risk', 'slow', 'stuck', 'tired', 'ugly', 'weak', 'worse', 'worst',
  ]);

  let positiveHits = 0;
  let negativeHits = 0;
  for (const token of tokenizeCaption(caption)) {
    if (positiveWords.has(token)) {
      positiveHits += 1;
    }
    if (negativeWords.has(token)) {
      negativeHits += 1;
    }
  }

  const total = Math.max(1, positiveHits + negativeHits);
  return {
    score: round((positiveHits - negativeHits) / total, 2),
    positiveHits,
    negativeHits,
  };
}

function detectGeoMentions(caption: string | null): string[] {
  if (!caption) {
    return [];
  }

  const geoTerms = [
    'india', 'mumbai', 'delhi', 'bengaluru', 'bangalore', 'hyderabad', 'chennai', 'pune',
    'kolkata', 'ahmedabad', 'kerala', 'tamil nadu', 'maharashtra', 'karnataka', 'goa',
    'dubai', 'london', 'new york', 'usa', 'uk',
  ];
  const normalizedCaption = caption.toLowerCase();

  return geoTerms.filter((term) => normalizedCaption.includes(term));
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function ensureOrganicViralAnalysisTable(sql: NeonQueryFunction<false, false>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS organic_viral_post_analyses (
      post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
      org_id TEXT NOT NULL,
      analysis_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      result JSONB,
      error TEXT,
      analyzed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (post_id, analysis_type)
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_organic_viral_post_analyses_org_post
    ON organic_viral_post_analyses(org_id, post_id)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_organic_viral_post_analyses_org_status
    ON organic_viral_post_analyses(org_id, status, analyzed_at DESC)
  `;
}

async function getOrganicViralPostById(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<FBOrganicPost | null> {
  const rows = await sql`
    SELECT * FROM fb_organic_posts WHERE id = ${postId} LIMIT 1
  `;
  const row = rows[0];
  return row ? mapFBOrganicPostRow(row as Record<string, unknown>) : null;
}

async function upsertOrganicViralPostAnalysis(
  sql: NeonQueryFunction<false, false>,
  input: {
    postId: number;
    orgId: string;
    analysis: OrganicViralAnalysisName;
    status: 'completed' | 'failed';
    result?: OrganicViralAnalysisResult;
    error?: string;
  }
): Promise<void> {
  await sql`
    INSERT INTO organic_viral_post_analyses (
      post_id, org_id, analysis_type, status, result, error, analyzed_at, updated_at
    )
    VALUES (
      ${input.postId},
      ${input.orgId},
      ${input.analysis},
      ${input.status},
      ${input.result ? JSON.stringify(input.result) : null}::jsonb,
      ${input.error ?? null},
      NOW(),
      NOW()
    )
    ON CONFLICT (post_id, analysis_type) DO UPDATE SET
      status = EXCLUDED.status,
      result = EXCLUDED.result,
      error = EXCLUDED.error,
      analyzed_at = EXCLUDED.analyzed_at,
      updated_at = EXCLUDED.updated_at
  `;
}

function buildOrganicViralAnalysis(
  post: FBOrganicPost,
  analysis: OrganicViralAnalysisName
): OrganicViralAnalysisResult {
  const caption = post.caption ?? '';
  const hashtags = extractHashtags(caption);
  const tokens = tokenizeCaption(caption);
  const ageHours = getPostAgeHours(post);
  const hook = extractLeadingHook(caption);
  const sentiment = getSentimentStats(caption);
  const geoMentions = detectGeoMentions(caption);
  const baseEngagement = Math.max(1, post.likesCount + post.commentsCount + post.sharesCount);
  const shareRatio = post.sharesCount / baseEngagement;
  const commentRatio = post.commentsCount / baseEngagement;
  const hookSignal =
    (hook.endsWith('?') ? 18 : 0) +
    (/\d/.test(hook) ? 14 : 0) +
    (/^(how|why|what|stop|watch|meet|this|these)\b/i.test(hook) ? 18 : 0) +
    (hook.length >= 30 && hook.length <= 90 ? 20 : 8);
  const timingDate = getPostTimestamp(post);
  const hour = timingDate.getUTCHours();
  const weekday = timingDate.toLocaleString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const analyzedAt = new Date().toISOString();

  switch (analysis) {
    case 'dna': {
      const uniqueTokens = Array.from(new Set(tokens.filter((token) => !token.startsWith('#')))).slice(0, 6);
      const score = clamp(
        35 +
          post.viralScore * 400 +
          uniqueTokens.length * 5 +
          hashtags.length * 3 +
          (post.postType === 'reel' || post.postType === 'video' ? 8 : 0),
        0,
        100
      );
      return {
        analysis,
        score: round(score),
        summary: `Format ${post.postType} with ${hashtags.length} hashtags and ${uniqueTokens.length} recurring caption signals.`,
        analyzedAt,
        data: {
          format: post.postType,
          mediaType: post.mediaType,
          topCaptionSignals: uniqueTokens,
          hashtagCount: hashtags.length,
          engagementMix: {
            likes: post.likesCount,
            comments: post.commentsCount,
            shares: post.sharesCount,
          },
        },
      };
    }
    case 'velocity': {
      const engagementsPerHour = round(baseEngagement / Math.max(1, ageHours), 2);
      const score = clamp((engagementsPerHour / 5) + post.viralScore * 500, 0, 100);
      return {
        analysis,
        score: round(score),
        summary: `${engagementsPerHour} engagement actions per hour over ${round(ageHours, 1)} hours.`,
        analyzedAt,
        data: {
          postAgeHours: round(ageHours, 2),
          engagementsPerHour,
          viralScore: post.viralScore,
        },
      };
    }
    case 'contagion': {
      const shareDrivenScore = clamp(shareRatio * 280 + commentRatio * 140 + post.viralScore * 300, 0, 100);
      return {
        analysis,
        score: round(shareDrivenScore),
        summary: `Shares contribute ${round(shareRatio * 100, 1)}% of visible engagement.`,
        analyzedAt,
        data: {
          shareRatio: round(shareRatio, 4),
          commentRatio: round(commentRatio, 4),
          reshareLikelihood: shareDrivenScore >= 65 ? 'high' : shareDrivenScore >= 40 ? 'medium' : 'low',
        },
      };
    }
    case 'sound': {
      const soundKeywords = ['sound', 'audio', 'volume', 'listen', 'song', 'music', 'voice', 'beat'];
      const soundMentions = tokens.filter((token) => soundKeywords.includes(token)).length;
      const score = clamp(
        (post.mediaType === 'video' || post.postType === 'reel' || post.postType === 'video' ? 42 : 10) +
          soundMentions * 14 +
          (caption.includes('on') && caption.toLowerCase().includes('sound') ? 12 : 0),
        0,
        100
      );
      return {
        analysis,
        score: round(score),
        summary: soundMentions > 0 ? 'Caption explicitly signals audio-led consumption.' : 'Sound dependence inferred from video format only.',
        analyzedAt,
        data: {
          mediaLed: post.mediaType === 'video' || post.postType === 'reel' || post.postType === 'video',
          soundMentions,
        },
      };
    }
    case 'decay': {
      const halfLifeHours = round(Math.max(6, 72 - post.viralScore * 600 - shareRatio * 60), 1);
      const score = clamp(100 - halfLifeHours, 0, 100);
      return {
        analysis,
        score: round(score),
        summary: `Estimated momentum half-life is ${halfLifeHours} hours.`,
        analyzedAt,
        data: {
          postAgeHours: round(ageHours, 2),
          estimatedHalfLifeHours: halfLifeHours,
          stability: halfLifeHours >= 36 ? 'long_tail' : halfLifeHours >= 18 ? 'moderate' : 'short_spike',
        },
      };
    }
    case 'sentiment': {
      const score = clamp((sentiment.score + 1) * 50, 0, 100);
      return {
        analysis,
        score: round(score),
        summary: `Caption sentiment skews ${sentiment.score >= 0.2 ? 'positive' : sentiment.score <= -0.2 ? 'negative' : 'neutral'}.`,
        analyzedAt,
        data: {
          sentimentScore: sentiment.score,
          positiveHits: sentiment.positiveHits,
          negativeHits: sentiment.negativeHits,
        },
      };
    }
    case 'hook': {
      const score = clamp(hookSignal + post.viralScore * 250, 0, 100);
      return {
        analysis,
        score: round(score),
        summary: hook ? `Opening hook: "${hook}"` : 'No caption hook available; score based on format and engagement only.',
        analyzedAt,
        data: {
          hook,
          startsWithQuestion: hook.endsWith('?'),
          containsNumber: /\d/.test(hook),
          hookLength: hook.length,
        },
      };
    }
    case 'geo': {
      const score = clamp((geoMentions.length > 0 ? 65 : 25) + geoMentions.length * 6, 0, 100);
      return {
        analysis,
        score: round(score),
        summary: geoMentions.length > 0 ? `Geo cues detected: ${geoMentions.join(', ')}.` : 'No clear geography cues found in caption.',
        analyzedAt,
        data: {
          geoMentions,
          targetingMode: geoMentions.length > 0 ? 'localized' : 'broad',
        },
      };
    }
    case 'hashtag': {
      const brandedHashtags = hashtags.filter((tag) => tag.length > 8);
      const score = clamp(hashtags.length * 12 + brandedHashtags.length * 8 + post.viralScore * 150, 0, 100);
      return {
        analysis,
        score: round(score),
        summary: hashtags.length > 0 ? `${hashtags.length} hashtags detected.` : 'No hashtags detected.',
        analyzedAt,
        data: {
          hashtags,
          brandedHashtags,
          density: round(hashtags.length / Math.max(1, tokens.length), 3),
        },
      };
    }
    case 'timing': {
      const timingScore = clamp(
        (hour >= 5 && hour <= 9 ? 24 : 0) +
          (hour >= 11 && hour <= 14 ? 20 : 0) +
          (hour >= 17 && hour <= 22 ? 30 : 0) +
          (weekday === 'Saturday' || weekday === 'Sunday' ? 12 : 0) +
          post.viralScore * 180,
        0,
        100
      );
      return {
        analysis,
        score: round(timingScore),
        summary: `Posted on ${weekday} at ${String(hour).padStart(2, '0')}:00 UTC.`,
        analyzedAt,
        data: {
          postedWeekdayUtc: weekday,
          postedHourUtc: hour,
          slot: hour < 12 ? 'morning' : hour < 17 ? 'midday' : hour < 22 ? 'evening' : 'late',
        },
      };
    }
  }
}

async function analyzeOrganicViralPost(
  sql: NeonQueryFunction<false, false>,
  post: FBOrganicPost
): Promise<OrganicViralPostAnalysisResponse> {
  await ensureOrganicViralAnalysisTable(sql);

  const settled = await Promise.allSettled(
    ORGANIC_VIRAL_ANALYSIS_TYPES.map(async (analysis) => {
      const result = buildOrganicViralAnalysis(post, analysis);
      await upsertOrganicViralPostAnalysis(sql, {
        postId: post.id,
        orgId: post.orgId,
        analysis,
        status: 'completed',
        result,
      });
      return result;
    })
  );

  const analyses: Partial<Record<OrganicViralAnalysisName, OrganicViralAnalysisResult>> = {};
  const errors: OrganicViralAnalysisFailure[] = [];

  settled.forEach((result, index) => {
    const analysis = ORGANIC_VIRAL_ANALYSIS_TYPES[index]!;
    if (result.status === 'fulfilled') {
      analyses[analysis] = result.value;
      return;
    }

    const error = formatError(result.reason);
    errors.push({ analysis, error });
  });

  if (errors.length > 0) {
    await Promise.all(
      errors.map((failure) =>
        upsertOrganicViralPostAnalysis(sql, {
          postId: post.id,
          orgId: post.orgId,
          analysis: failure.analysis,
          status: 'failed',
          error: failure.error,
        })
      )
    );
  }

  return {
    postId: post.id,
    completed: settled.filter((result) => result.status === 'fulfilled').length,
    failed: errors.length,
    analyses,
    errors,
  };
}

async function getUnanalyzedOrganicViralPosts(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  limit: number
): Promise<FBOrganicPost[]> {
  await ensureOrganicViralAnalysisTable(sql);

  const expectedAnalysisCount = ORGANIC_VIRAL_ANALYSIS_TYPES.length;
  const rows = await sql(
    `SELECT p.*
     FROM fb_organic_posts p
     LEFT JOIN organic_viral_post_analyses a
       ON a.post_id = p.id
      AND a.status = 'completed'
     WHERE p.org_id = $1
     GROUP BY p.id
     HAVING COUNT(DISTINCT a.analysis_type) < $2
     ORDER BY COALESCE(p.posted_at, p.created_at) DESC NULLS LAST, p.id DESC
     LIMIT $3`,
    [orgId, expectedAnalysisCount, limit]
  );

  return rows.map((row) => mapFBOrganicPostRow(row as Record<string, unknown>));
}

/**
 * Create a SQL tagged-template function compatible with neon() interface.
 * Uses Hyperdrive (Pool/WebSocket) when available, neon() HTTP for Neon databases.
 */
function createSql(env: HonoEnv['Bindings']): NeonQueryFunction<false, false> {
  if (env.HYPERDRIVE?.connectionString) {
    // Use pg Pool with Hyperdrive TCP proxy for non-Neon databases
    const pool = new pg.Pool({ connectionString: env.HYPERDRIVE.connectionString });
    const sql = (strings: TemplateStringsArray | string, ...values: unknown[]) => {
      if (typeof strings === 'string') {
        return pool.query(strings, values[0] as unknown[]).then((r: pg.QueryResult) => r.rows);
      }
      let query = '';
      const params: unknown[] = [];
      for (let i = 0; i < strings.length; i++) {
        query += strings[i];
        if (i < values.length) {
          params.push(values[i]);
          query += `$${params.length}`;
        }
      }
      return pool.query(query, params).then((r: pg.QueryResult) => r.rows);
    };
    return sql as unknown as NeonQueryFunction<false, false>;
  }
  return neon(getNeonUrl(env));
}

/**
 * Convert an R2 key like "organic-viral/orgId/pageId/postId/video.mp4"
 * into the serving URL "/api/v1/organic-viral/media/orgId/pageId/postId/video.mp4"
 */
export function r2KeyToMediaUrl(r2Key: string | null): string | null {
  if (!r2Key) return null;
  const prefix = 'organic-viral/';
  const normalizedKey = r2Key.trim();
  if (!normalizedKey.startsWith(prefix)) return null;
  const path = normalizedKey.slice(prefix.length);
  const segments = path.split('/');
  if (segments.length !== 4 || segments.some((segment) => segment.length === 0)) {
    return null;
  }
  return `/api/v1/organic-viral/media/${path}`;
}

export function mapFBOrganicPostRow(row: Record<string, unknown>): FBOrganicPost & { r2VideoUrl?: string | null } {
  const r2VideoKey = toNullableString(row['r2_video_key']);
  return {
    id: toNumber(row['id']),
    orgId: String(row['org_id']),
    pageId: String(row['page_id']),
    fbPostId: toNullableString(row['fb_post_id']),
    postUrl: String(row['post_url']),
    postType: String(row['post_type']) as FBOrganicPost['postType'],
    caption: toNullableString(row['caption']),
    likesCount: toNumber(row['likes_count']),
    commentsCount: toNumber(row['comments_count']),
    sharesCount: toNumber(row['shares_count']),
    viralScore: Number(row['viral_score'] ?? 0),
    rawEngagement: toNumber(row['raw_engagement']),
    videoDurationSec: toNullableNumber(row['video_duration_sec']),
    thumbnailUrl: toNullableString(row['thumbnail_url']),
    r2ThumbnailKey: toNullableString(row['r2_thumbnail_key']),
    mediaType: (row['media_type'] as FBOrganicPost['mediaType']) ?? null,
    mediaUrl: toNullableString(row['media_url']),
    r2VideoKey,
    r2VideoUrl: r2KeyToMediaUrl(r2VideoKey),
    r2OriginalKey: toNullableString(row['r2_original_key']),
    mediaWidth: toNullableNumber(row['media_width']),
    mediaHeight: toNullableNumber(row['media_height']),
    enrichmentStatus: (String(row['enrichment_status'] ?? 'pending')) as FBOrganicPost['enrichmentStatus'],
    enrichedAt: toNullableString(row['enriched_at']),
    postedAt: toNullableString(row['posted_at']),
    scrapedAt: String(row['scraped_at']),
    scanId: toNullableString(row['scan_id']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

// ============================================
// Monitored Pages
// ============================================

// POST /api/v1/organic-viral/pages - Add a monitored Facebook page
app.post('/pages', async (c) => {
  const user = c.get('user');

  let body: CreatePageBody;
  try {
    body = await c.req.json<CreatePageBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!isNonEmptyString(body.pageUrl)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageUrl is required',
    }, 400);
  }

  if (!isValidUrl(body.pageUrl)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageUrl must be a valid URL',
    }, 400);
  }

  if (body.pageName !== undefined && !isNonEmptyString(body.pageName)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageName must be a non-empty string',
    }, 400);
  }

  if (body.pageCategory !== undefined && !isNonEmptyString(body.pageCategory)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageCategory must be a non-empty string',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const pageUrl = normalizeFBUrl(body.pageUrl.trim());

    if (!isFacebookUrl(pageUrl)) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Only Facebook URLs are allowed (facebook.com, m.facebook.com, fb.watch)',
      }, 400);
    }

    const page = await createMonitoredPage(sql, {
      id: generateId(),
      orgId: user.orgId,
      pageUrl,
      pageName: body.pageName?.trim() || null,
      pageCategory: body.pageCategory?.trim() || null,
    });

    return c.json<ApiResponse<MonitoredFBPage>>({
      success: true,
      data: page,
    }, 201);
  } catch (error) {
    console.error('Error creating organic viral page:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to create monitored page',
    }, 500);
  }
});

// GET /api/v1/organic-viral/pages - List monitored pages for org
app.get('/pages', async (c) => {
  const user = c.get('user');

  try {
    const sql = createSql(c.env);
    const pages = await getMonitoredPagesByOrg(sql, user.orgId);

    return c.json<ApiResponse<MonitoredFBPage[]>>({
      success: true,
      data: pages,
    });
  } catch (error) {
    console.error('Error fetching organic viral pages:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch monitored pages',
    }, 500);
  }
});

// GET /api/v1/organic-viral/pages/:id - Get a single monitored page
app.get('/pages/:id', async (c) => {
  const user = c.get('user');
  const pageId = c.req.param('id');

  try {
    const sql = createSql(c.env);
    const page = await getMonitoredPageById(sql, pageId);

    if (!page || page.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Not found',
      }, 404);
    }

    return c.json<ApiResponse<MonitoredFBPage>>({
      success: true,
      data: page,
    });
  } catch (error) {
    console.error('Error fetching page detail:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch page',
    }, 500);
  }
});

// DELETE /api/v1/organic-viral/pages/:id - Remove a monitored page
app.delete('/pages/:id', async (c) => {
  const user = c.get('user');
  const pageId = c.req.param('id');

  if (!isNonEmptyString(pageId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Page ID is required',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const page = await getMonitoredPageById(sql, pageId);

    if (!page) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Monitored page not found',
      }, 404);
    }

    if (page.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    await deleteMonitoredPage(sql, pageId);

    return c.json<ApiResponse<{ id: string; deleted: true }>>({
      success: true,
      data: {
        id: pageId,
        deleted: true,
      },
    });
  } catch (error) {
    console.error('Error deleting organic viral page:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to delete monitored page',
    }, 500);
  }
});

// ============================================
// Posts
// ============================================

// POST /api/v1/organic-viral/posts/ingest - Ingest individual post URLs
app.post('/posts/ingest', async (c) => {
  const user = c.get('user');

  let body: IngestPostsBody;
  try {
    body = await c.req.json<IngestPostsBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!Array.isArray(body.urls) || body.urls.length === 0) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'urls must be a non-empty array',
    }, 400);
  }

  const normalizedUrls = body.urls.map((url) => typeof url === 'string' ? url.trim() : '');
  if (normalizedUrls.some((url) => url.length === 0 || !isValidUrl(url))) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Each URL must be a valid absolute URL',
    }, 400);
  }

  const invalidUrls = normalizedUrls.filter((url) => !isFacebookUrl(url));
  if (invalidUrls.length > 0) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: `Non-Facebook URLs not allowed: ${invalidUrls.slice(0, 3).join(', ')}`,
    }, 400);
  }

  if (body.pageId !== undefined && !isNonEmptyString(body.pageId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageId must be a non-empty string',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const ingestionId = generateId();
    const normalizedPageId = body.pageId?.trim() || undefined;

    if (normalizedPageId) {
      const page = await getMonitoredPageById(sql, normalizedPageId);

      if (!page) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Monitored page not found',
        }, 404);
      }

      if (page.orgId !== user.orgId) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Forbidden',
        }, 403);
      }
    }

    // Auto-detect pages from URLs if no pageId provided
    const detectedPages: Map<string, string> = new Map(); // pageUrl → pageId
    let effectivePageId = normalizedPageId;

    if (!effectivePageId) {
      // Try to detect which page each URL belongs to
      const pageDetections = await Promise.allSettled(
        normalizedUrls.slice(0, 3).map((url) => detectPageFromPostUrl(url)),
      );

      const existingPages = await getMonitoredPagesByOrg(sql, user.orgId);

      for (const result of pageDetections) {
        if (result.status === 'fulfilled' && result.value) {
          const { pageUrl, pageName } = result.value;
          const normalizedPageUrl = normalizeFBUrl(pageUrl);

          if (!detectedPages.has(normalizedPageUrl)) {
            const existing = existingPages.find(
              (p) => normalizeFBUrl(p.pageUrl) === normalizedPageUrl,
            );

            if (existing) {
              detectedPages.set(normalizedPageUrl, existing.id);
              if (!effectivePageId) effectivePageId = existing.id;
            } else {
              const newPageId = generateId();
              await createMonitoredPage(sql, {
                id: newPageId,
                orgId: user.orgId,
                pageUrl: normalizedPageUrl,
                pageName,
              });
              detectedPages.set(normalizedPageUrl, newPageId);
              if (!effectivePageId) effectivePageId = newPageId;
              console.log(`[organic-viral] Auto-created page: ${pageName} (${normalizedPageUrl})`);
            }
          }
        }
      }

      // If page detection failed (e.g., Facebook blocks fetch from CF Workers),
      // create/reuse a catch-all "Imported Reels" page so posts still get stored
      if (!effectivePageId) {
        const catchAllUrl = 'https://www.facebook.com/imported-reels';
        const existing = existingPages.find(
          (p) => normalizeFBUrl(p.pageUrl) === catchAllUrl,
        );

        if (existing) {
          effectivePageId = existing.id;
        } else {
          const newPageId = generateId();
          await createMonitoredPage(sql, {
            id: newPageId,
            orgId: user.orgId,
            pageUrl: catchAllUrl,
            pageName: 'Imported Reels (auto)',
          });
          effectivePageId = newPageId;
          detectedPages.set(catchAllUrl, newPageId);
          console.log(`[organic-viral] Created catch-all page for imported reels`);
        }
      }
    }

    await createScan(sql, {
      id: ingestionId,
      orgId: user.orgId,
      scanType: 'manual',
      status: 'queued',
      pagesScanned: effectivePageId ? 1 : 0,
      newPostsFound: 0,
      viralPostsFound: 0,
      startedAt: new Date().toISOString(),
    });

    // Actually run the ingestion (not just queue)
    const { runPostIngestion } = await import('../services/organic-viral/scan-job.js');
    const ingestionResult = await runPostIngestion(sql, user.orgId, normalizedUrls, effectivePageId ?? undefined);

    return c.json<ApiResponse<{
      ingestionId: string;
      pageId?: string;
      detectedPages: Array<{ pageUrl: string; pageId: string }>;
      ingested: number;
      failed: number;
      posts: FBOrganicPost[];
    }>>({
      success: true,
      data: {
        ingestionId,
        pageId: effectivePageId,
        detectedPages: Array.from(detectedPages.entries()).map(([pageUrl, pageId]) => ({ pageUrl, pageId })),
        ...ingestionResult,
      },
    });
  } catch (error) {
    console.error('Error ingesting organic viral posts:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to ingest post URLs',
    }, 500);
  }
});

// GET /api/v1/organic-viral/posts - List posts
app.get('/posts', async (c) => {
  const user = c.get('user');
  const page = parsePositiveInteger(c.req.query('page'), 1);
  const limit = parsePositiveInteger(c.req.query('limit'), DEFAULT_PAGE_SIZE);

  if (page === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'page must be a positive integer',
    }, 400);
  }

  if (limit === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'limit must be a positive integer',
    }, 400);
  }

  const sortByQuery = c.req.query('sortBy');
  const sortOrderQuery = c.req.query('sortOrder');
  const postTypeQuery = c.req.query('postType');
  const pageIdQuery = c.req.query('pageId');
  const minViralScoreQuery = c.req.query('minViralScore');
  const dateFrom = parseDate(c.req.query('dateFrom'));
  const dateTo = parseDate(c.req.query('dateTo'));

  const sortBy: OrganicViralSortBy = sortByQuery === 'viralScore' || sortByQuery === 'createdAt'
    ? sortByQuery
    : 'postedAt';

  if (sortByQuery !== undefined && !['postedAt', 'viralScore', 'createdAt'].includes(sortByQuery)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'sortBy must be one of postedAt, viralScore, or createdAt',
    }, 400);
  }

  const sortOrder: OrganicViralSortOrder = sortOrderQuery === 'asc' ? 'asc' : 'desc';
  if (sortOrderQuery !== undefined && sortOrderQuery !== 'asc' && sortOrderQuery !== 'desc') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'sortOrder must be asc or desc',
    }, 400);
  }

  let postType: OrganicViralPostType | undefined;
  if (postTypeQuery !== undefined) {
    if (!['post', 'reel', 'video', 'image', 'carousel', 'text'].includes(postTypeQuery)) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'postType must be one of post, reel, video, image, carousel, or text',
      }, 400);
    }

    postType = postTypeQuery as OrganicViralPostType;
  }

  if (pageIdQuery !== undefined && !isNonEmptyString(pageIdQuery)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageId must be a non-empty string',
    }, 400);
  }

  let minViralScore: number | undefined;
  if (minViralScoreQuery !== undefined) {
    const parsed = Number(minViralScoreQuery);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'minViralScore must be a non-negative number',
      }, 400);
    }

    minViralScore = parsed;
  }

  if (dateFrom === null || dateTo === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'dateFrom and dateTo must be valid dates',
    }, 400);
  }

  if (dateFrom && dateTo && Date.parse(dateFrom) > Date.parse(dateTo)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'dateFrom must be earlier than or equal to dateTo',
    }, 400);
  }

  const query: OrganicViralPostsQuery = {
    page,
    limit: Math.min(limit, MAX_PAGE_SIZE),
    sortBy,
    sortOrder,
    postType,
    pageId: pageIdQuery?.trim() || undefined,
    minViralScore,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  };

  try {
    const sql = createSql(c.env);
    const queryOptions = {
      page: query.page,
      pageSize: query.limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      postType: query.postType,
      minViralScore: query.minViralScore,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
    };

    let posts: FBOrganicPost[] = [];
    let total = 0;

    if (query.pageId) {
      const monitoredPage = await getMonitoredPageById(sql, query.pageId);

      if (!monitoredPage) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Monitored page not found',
        }, 404);
      }

      if (monitoredPage.orgId !== user.orgId) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Forbidden',
        }, 403);
      }

      ({ posts, total } = await getFBPostsByPage(sql, query.pageId, queryOptions));
    } else {
      ({ posts, total } = await getFBPostsByOrg(sql, user.orgId, queryOptions));
    }

    return c.json<PaginatedResponse<FBOrganicPost>>({
      success: true,
      data: posts,
      pagination: {
        page: query.page,
        pageSize: query.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
      },
    });
  } catch (error) {
    console.error('Error fetching organic viral posts:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch posts',
    }, 500);
  }
});

// GET /api/v1/organic-viral/posts/:id - Get post detail
app.get('/posts/:id', async (c) => {
  const user = c.get('user');
  const postId = c.req.param('id');

  if (!isNonEmptyString(postId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Post ID is required',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const rows = await sql`
      SELECT * FROM fb_organic_posts WHERE id = ${postId}
    `;
    const row = rows[0];

    if (!row) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Post not found',
      }, 404);
    }

    const post = mapFBOrganicPostRow(row as Record<string, unknown>);

    if (post.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    return c.json<ApiResponse<FBOrganicPost>>({
      success: true,
      data: post,
    });
  } catch (error) {
    console.error('Error fetching organic viral post:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch post detail',
    }, 500);
  }
});

// POST /api/v1/organic-viral/posts/:id/enrich - Accept local worker enrichment results
app.post('/posts/:id/enrich', async (c) => {
  const user = c.get('user');
  const postId = c.req.param('id');

  if (!isNonEmptyString(postId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Post ID is required',
    }, 400);
  }

  let body: PostEnrichmentBody;
  try {
    body = await c.req.json<PostEnrichmentBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  const allowedMediaTypes = new Set<NonNullable<FBOrganicPost['mediaType']>>(['video', 'image', 'link', 'carousel']);
  if (body.mediaType !== undefined && body.mediaType !== null && !allowedMediaTypes.has(body.mediaType)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'mediaType must be one of: video, image, link, carousel',
    }, 400);
  }

  if (body.mediaUrl !== undefined && !isNullableUrl(body.mediaUrl)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'mediaUrl must be a valid absolute URL or null',
    }, 400);
  }

  if (body.r2VideoKey !== undefined && !isNullableNonEmptyString(body.r2VideoKey)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'r2VideoKey must be a non-empty string or null',
    }, 400);
  }

  if (body.r2OriginalKey !== undefined && !isNullableNonEmptyString(body.r2OriginalKey)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'r2OriginalKey must be a non-empty string or null',
    }, 400);
  }

  if (body.mediaWidth !== undefined && !isNullablePositiveNumber(body.mediaWidth)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'mediaWidth must be a positive number or null',
    }, 400);
  }

  if (body.mediaHeight !== undefined && !isNullablePositiveNumber(body.mediaHeight)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'mediaHeight must be a positive number or null',
    }, 400);
  }

  const hasPayload =
    body.mediaType !== undefined ||
    body.mediaUrl !== undefined ||
    body.r2VideoKey !== undefined ||
    body.r2OriginalKey !== undefined ||
    body.mediaWidth !== undefined ||
    body.mediaHeight !== undefined;

  if (!hasPayload) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'At least one enrichment field is required',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const rows = await sql`
      SELECT * FROM fb_organic_posts WHERE id = ${postId}
    `;
    const row = rows[0];

    if (!row) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Post not found',
      }, 404);
    }

    const post = mapFBOrganicPostRow(row as Record<string, unknown>);
    if (post.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    const updatedPost = await updatePostMedia(sql, postId, {
      mediaType: body.mediaType !== undefined ? body.mediaType : undefined,
      mediaUrl: body.mediaUrl !== undefined ? body.mediaUrl : undefined,
      r2VideoKey: body.r2VideoKey !== undefined ? body.r2VideoKey : undefined,
      r2OriginalKey: body.r2OriginalKey !== undefined ? body.r2OriginalKey : undefined,
      mediaWidth: body.mediaWidth !== undefined ? body.mediaWidth : undefined,
      mediaHeight: body.mediaHeight !== undefined ? body.mediaHeight : undefined,
      enrichmentStatus: 'enriched',
      enrichedAt: new Date().toISOString(),
    });

    if (!updatedPost) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Post not found',
      }, 404);
    }

    return c.json<ApiResponse<FBOrganicPost>>({
      success: true,
      data: updatedPost,
    });
  } catch (error) {
    console.error('Error enriching organic viral post:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to update post enrichment',
    }, 500);
  }
});

// POST /api/v1/organic-viral/posts/:id/analyze-all - Run all analyses for a single post
app.post('/posts/:id/analyze-all', async (c) => {
  const user = c.get('user');
  const rawPostId = c.req.param('id');
  const postId = parsePostId(rawPostId);

  if (postId === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Post ID must be a positive integer',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const post = await getOrganicViralPostById(sql, postId);

    if (!post) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Post not found',
      }, 404);
    }

    if (post.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    const analysis = await analyzeOrganicViralPost(sql, post);

    return c.json<ApiResponse<OrganicViralPostAnalysisResponse>>({
      success: true,
      data: analysis,
    });
  } catch (error) {
    console.error('Error analyzing organic viral post:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to analyze post',
    }, 500);
  }
});

// POST /api/v1/organic-viral/batch-analyze - Run analyses for multiple posts
app.post('/batch-analyze', async (c) => {
  const user = c.get('user');

  let body: BatchAnalyzeBody;
  try {
    body = await c.req.json<BatchAnalyzeBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  const postIds = parsePostIds(body.postIds);
  if (!postIds) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'postIds must be a non-empty array of positive integers',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const settled = await Promise.allSettled(
      postIds.map(async (postId) => {
        const post = await getOrganicViralPostById(sql, postId);

        if (!post) {
          throw new Error(`Post ${postId} not found`);
        }

        if (post.orgId !== user.orgId) {
          throw new Error(`Post ${postId} is not accessible for this org`);
        }

        return analyzeOrganicViralPost(sql, post);
      })
    );

    return c.json<ApiResponse<{
      requested: number;
      completed: number;
      failed: number;
      results: Array<
        | { postId: number; status: 'fulfilled'; data: OrganicViralPostAnalysisResponse }
        | { postId: number; status: 'rejected'; error: string }
      >;
    }>>({
      success: true,
      data: {
        requested: postIds.length,
        completed: settled.filter((result) => result.status === 'fulfilled').length,
        failed: settled.filter((result) => result.status === 'rejected').length,
        results: settled.map((result, index) => {
          const postId = postIds[index]!;
          if (result.status === 'fulfilled') {
            return {
              postId,
              status: 'fulfilled' as const,
              data: result.value,
            };
          }

          return {
            postId,
            status: 'rejected' as const,
            error: formatError(result.reason),
          };
        }),
      },
    });
  } catch (error) {
    console.error('Error batch analyzing organic viral posts:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to batch analyze posts',
    }, 500);
  }
});

// POST /api/v1/organic-viral/cron/analyze-new - Analyze new posts for cron jobs
app.post('/cron/analyze-new', async (c) => {
  const user = c.get('user');

  let body: CronAnalyzeBody = {};
  if (c.req.header('content-type')?.includes('application/json')) {
    try {
      body = await c.req.json<CronAnalyzeBody>();
    } catch {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Invalid JSON body',
      }, 400);
    }
  }

  const queryLimit = parsePositiveInteger(c.req.query('limit'), 20);
  if (queryLimit === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'limit must be a positive integer',
    }, 400);
  }

  const requestedLimit = body.limit ?? queryLimit;
  if (!Number.isFinite(requestedLimit) || requestedLimit < 1) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'limit must be a positive integer',
    }, 400);
  }

  const limit = Math.min(20, requestedLimit);

  try {
    const sql = createSql(c.env);
    const posts = await getUnanalyzedOrganicViralPosts(sql, user.orgId, limit);

    const settled = await Promise.allSettled(
      posts.map((post) => analyzeOrganicViralPost(sql, post))
    );

    return c.json<ApiResponse<{
      scanned: number;
      completed: number;
      failed: number;
      results: Array<
        | { postId: number; status: 'fulfilled'; data: OrganicViralPostAnalysisResponse }
        | { postId: number; status: 'rejected'; error: string }
      >;
    }>>({
      success: true,
      data: {
        scanned: posts.length,
        completed: settled.filter((result) => result.status === 'fulfilled').length,
        failed: settled.filter((result) => result.status === 'rejected').length,
        results: settled.map((result, index) => {
          const postId = posts[index]!.id;
          if (result.status === 'fulfilled') {
            return {
              postId,
              status: 'fulfilled' as const,
              data: result.value,
            };
          }

          return {
            postId,
            status: 'rejected' as const,
            error: formatError(result.reason),
          };
        }),
      },
    });
  } catch (error) {
    console.error('Error running organic viral cron analysis:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to analyze new posts',
    }, 500);
  }
});

// ============================================
// Scan Jobs
// ============================================

// POST /api/v1/organic-viral/scan - Trigger an on-demand scan
app.post('/scan', async (c) => {
  const user = c.get('user');

  try {
    const { checkScanRateLimit, incrementScanCount } = await import('../services/organic-viral/rate-limiter.js');
    const rateLimitResult = await checkScanRateLimit(c.env.SYNTHETICA_DB, user.orgId);

    c.header('X-RateLimit-Limit', String(rateLimitResult.limit));
    c.header('X-RateLimit-Reset', rateLimitResult.resetAt);

    if (!rateLimitResult.allowed) {
      c.header('X-RateLimit-Remaining', String(rateLimitResult.remaining));
      return c.json<ApiResponse<never>>({
        success: false,
        error: `Rate limit exceeded. Max ${rateLimitResult.limit} on-demand scans per day. Resets at ${rateLimitResult.resetAt}`,
      }, 429);
    }

    const sql = createSql(c.env);
    const scanJob = await createScan(sql, {
      id: generateId(),
      orgId: user.orgId,
      scanType: 'manual',
      status: 'queued',
      pagesScanned: 0,
      newPostsFound: 0,
      viralPostsFound: 0,
      startedAt: new Date().toISOString(),
    });

    await incrementScanCount(c.env.SYNTHETICA_DB, user.orgId);
    c.header('X-RateLimit-Remaining', String(Math.max(0, rateLimitResult.remaining - 1)));

    // Fire and forget - run the scan asynchronously
    // The scan-job will update the scan record status on completion
    const neonUrl = getNeonUrl(c.env);
    const scraperUrl = c.env.SCRAPER_ENDPOINT_URL;
    const { handleOnDemandScan } = await import('../services/organic-viral/scan-job.js');

    // Use waitUntil if available (Cloudflare Workers)
    const executionCtx = c.executionCtx;
    if (executionCtx && typeof executionCtx.waitUntil === 'function') {
      executionCtx.waitUntil(
        handleOnDemandScan(neonUrl, user.orgId, { scraperEndpointUrl: scraperUrl })
          .catch((err) => console.error('[organic-viral] On-demand scan failed:', err))
      );
    } else {
      // Fallback: run synchronously
      void handleOnDemandScan(neonUrl, user.orgId, { scraperEndpointUrl: scraperUrl })
        .catch((err) => console.error('[organic-viral] On-demand scan failed:', err));
    }

    return c.json<ApiResponse<OrganicViralScan>>({
      success: true,
      data: scanJob,
    }, 202);
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error('Error triggering organic viral scan:', errMsg, error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: `Failed to trigger scan: ${errMsg}`,
    }, 500);
  }
});

// GET /api/v1/organic-viral/scans - List scan history
app.get('/scans', async (c) => {
  const user = c.get('user');

  try {
    const sql = createSql(c.env);
    const scans = await getScansByOrg(sql, user.orgId);

    return c.json<ApiResponse<OrganicViralScan[]>>({
      success: true,
      data: scans,
    });
  } catch (error) {
    console.error('Error fetching organic viral scans:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch scan history',
    }, 500);
  }
});

// ============================================
// Highlights
// ============================================

// POST /api/v1/organic-viral/posts/ingest-screenshot - Extract post data from screenshot using AI vision
app.post('/posts/ingest-screenshot', async (c) => {
  const user = c.get('user');

  try {
    const formData = await c.req.formData();
    const file = formData.get('screenshot');

    if (!file || typeof file === 'string') {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'No screenshot file provided',
      }, 400);
    }

    const uploadedFile = file as unknown as { type: string; size: number; arrayBuffer(): Promise<ArrayBuffer> };

    // Validate file type
    if (!uploadedFile.type.startsWith('image/')) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'File must be an image (PNG, JPG, etc.)',
      }, 400);
    }

    // Validate file size (max 10MB)
    if (uploadedFile.size > 10 * 1024 * 1024) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'File too large (max 10MB)',
      }, 400);
    }

    // Convert to base64
    const arrayBuffer = await uploadedFile.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));
    const dataUrl = `data:${uploadedFile.type};base64,${base64}`;

    // Use OpenAI Vision to extract post data
    const apiKey = c.env.OPENAI_API_KEY || c.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'No AI API key configured',
      }, 500);
    }

    const isAnthropic = !c.env.OPENAI_API_KEY && !!c.env.ANTHROPIC_API_KEY;

    let extractedData: {
      pageName: string;
      caption: string;
      likes: number;
      comments: number;
      shares: number;
      postType: string;
      postedAgo: string;
    };

    if (isAnthropic) {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5',
          max_tokens: 500,
          messages: [{
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: uploadedFile.type, data: base64 },
              },
              {
                type: 'text',
                text: `Extract Facebook/Instagram post data from this screenshot. Return ONLY valid JSON, no other text:
{"pageName":"exact page name shown","caption":"post caption text (first 200 chars)","likes":0,"comments":0,"shares":0,"postType":"photo|video|reel|text|link","postedAgo":"e.g. 3d, 1d, 5h"}
For engagement numbers: convert K to thousands (5.2K=5200), M to millions. If a field is not visible, use 0 or empty string.`,
              },
            ],
          }],
        }),
      });

      const result = await response.json() as { content?: Array<{ text?: string }> };
      const text = result.content?.[0]?.text ?? '{}';
      extractedData = JSON.parse(text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    } else {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          max_tokens: 500,
          messages: [{
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: { url: dataUrl, detail: 'low' },
              },
              {
                type: 'text',
                text: `Extract Facebook/Instagram post data from this screenshot. Return ONLY valid JSON, no other text:
{"pageName":"exact page name shown","caption":"post caption text (first 200 chars)","likes":0,"comments":0,"shares":0,"postType":"photo|video|reel|text|link","postedAgo":"e.g. 3d, 1d, 5h"}
For engagement numbers: convert K to thousands (5.2K=5200), M to millions. If a field is not visible, use 0 or empty string.`,
              },
            ],
          }],
        }),
      });

      const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const text = result.choices?.[0]?.message?.content ?? '{}';
      extractedData = JSON.parse(text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    }

    if (!extractedData.pageName) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Could not extract page name from screenshot',
      }, 422);
    }

    // Create or find the monitored page
    const sql = createSql(c.env);
    const pageUrl = `https://www.facebook.com/${encodeURIComponent(extractedData.pageName.replace(/\s+/g, ''))}`;
    const normalizedPageUrl = normalizeFBUrl(pageUrl);

    const existingPages = await getMonitoredPagesByOrg(sql, user.orgId);
    let page = existingPages.find((p) => normalizeFBUrl(p.pageUrl) === normalizedPageUrl);

    if (!page) {
      page = await createMonitoredPage(sql, {
        id: generateId(),
        orgId: user.orgId,
        pageUrl: normalizedPageUrl,
        pageName: extractedData.pageName,
      });
      console.log(`[organic-viral] Auto-created page from screenshot: ${extractedData.pageName}`);
    }

    // Calculate viral score
    const { calculateViralScore } = await import('../services/organic-viral/viral-scorer.js');
    const scoreResult = calculateViralScore({
      likes: extractedData.likes,
      comments: extractedData.comments,
      shares: extractedData.shares,
      followers: page.followerCount ?? null,
    });

    // Create the post record
    const postUrl = `https://www.facebook.com/${encodeURIComponent(extractedData.pageName.replace(/\s+/g, ''))}/posts/screenshot-${Date.now()}`;
    const post = await upsertFBPost(sql, {
      orgId: user.orgId,
      pageId: page.id,
      postUrl,
      postType: extractedData.postType || 'photo',
      caption: extractedData.caption || null,
      likesCount: extractedData.likes || 0,
      commentsCount: extractedData.comments || 0,
      sharesCount: extractedData.shares || 0,
      viralScore: scoreResult.viralScore,
      rawEngagement: scoreResult.rawEngagement,
      postedAt: null,
    });

    // Store original screenshot in R2
    try {
      await c.env.SYNTHETICA_ASSETS.put(
        `screenshots/${user.orgId}/${page.id}/${Date.now()}.${uploadedFile.type.split('/')[1] || 'png'}`,
        arrayBuffer,
        { httpMetadata: { contentType: uploadedFile.type } },
      );
    } catch {
      // Non-critical — continue even if R2 upload fails
    }

    return c.json({
      success: true,
      data: {
        extracted: extractedData,
        page: { id: page.id, pageName: page.pageName, pageUrl: page.pageUrl, isNew: !existingPages.find((p) => p.id === page.id) },
        post,
      },
    });
  } catch (error) {
    console.error('Error processing screenshot:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to process screenshot',
    }, 500);
  }
});

// GET /api/v1/organic-viral/highlights - Top viral posts from the last 7 days
app.get('/highlights', async (c) => {
  const user = c.get('user');

  try {
    const sql = createSql(c.env);
    const highlights = await getViralHighlights(sql, user.orgId, 10);

    return c.json<ApiResponse<FBOrganicPost[]>>({
      success: true,
      data: highlights,
    });
  } catch (error) {
    console.error('Error fetching organic viral highlights:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch viral highlights',
    }, 500);
  }
});

// GET /api/v1/organic-viral/timing/optimal - Best posting windows + heatmap
app.get('/timing/optimal', async (c) => {
  const user = c.get('user');
  const pageIdQuery = c.req.query('pageId');
  const pageId = pageIdQuery?.trim();

  try {
    const sql = createSql(c.env);

    if (pageId) {
      const monitoredPage = await getMonitoredPageById(sql, pageId);

      if (!monitoredPage) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Monitored page not found',
        }, 404);
      }

      if (monitoredPage.orgId !== user.orgId) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Forbidden',
        }, 403);
      }
    }

    const timing = await getOptimalTimingSnapshot(sql, user.orgId, pageId || undefined);

    return c.json<ApiResponse<OrganicViralTimingSnapshot>>({
      success: true,
      data: timing,
    });
  } catch (error) {
    console.error('Error fetching optimal organic timing:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch optimal timing',
    }, 500);
  }
});

// POST /cleanup - Trigger manual cleanup (admin only)
app.post('/cleanup', async (c) => {
  const user = c.get('user');

  // Admin-only endpoint
  if (user.role !== 'admin' && user.role !== 'owner') {
    return c.json({ success: false, error: 'Admin access required' }, 403);
  }

  // Also scope cleanup to org
  try {
    const { runFullCleanup } = await import('../services/organic-viral/cleanup.js');
    const neonUrl = getNeonUrl(c.env);
    const result = await runFullCleanup(neonUrl, user.orgId);

    return c.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Cleanup failed:', error);
    return c.json({ success: false, error: 'Cleanup failed' }, 500);
  }
});

// GET /health — Scraper health check
app.get('/health', async (c) => {
  try {
    const { runHealthCheck } = await import('../services/organic-viral/health-check.js');
    const scraperUrl = c.env.SCRAPER_ENDPOINT_URL;
    const result = await runHealthCheck(scraperUrl);

    const httpStatus = result.status === 'healthy' ? 200 : result.status === 'degraded' ? 200 : 503;
    return c.json({ success: true, data: result }, httpStatus);
  } catch (error) {
    console.error('Health check failed:', error);
    return c.json({ success: false, error: 'Health check failed' }, 500);
  }
});

// POST /pages/:id/reactivate — Reactivate a paused/error page
app.post('/pages/:id/reactivate', async (c) => {
  const user = c.get('user');
  const pageId = c.req.param('id');

  try {
    const sql = neon(c.env.NEON_URL);

    const { getMonitoredPageById } = await import('../db/neon.js');
    const page = await getMonitoredPageById(sql, pageId);
    if (!page || page.orgId !== user.orgId) {
      return c.json({ success: false, error: 'Page not found' }, 404);
    }

    const { reactivatePage } = await import('../services/organic-viral/page-manager.js');
    const result = await reactivatePage(sql, pageId);

    return c.json({ success: true, data: result });
  } catch (error) {
    console.error('Page reactivation failed:', error);
    return c.json({ success: false, error: 'Reactivation failed' }, 500);
  }
});

export default app;
