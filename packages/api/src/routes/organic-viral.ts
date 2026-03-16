import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
// @ts-ignore — pg types not installed, runtime works with nodejs_compat
import pg from 'pg';
import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type {
  ApiResponse,
  CommentSentimentAnalysis,
  FBPostType,
  GeoArbitrageAnalysis,
  HashtagVelocityMetric,
  HookPatternAnalysis,
  HookPatternType,
  OrganicViralDecayAnalysis,
  OrganicViralKeyframe,
  OrganicViralTimingSnapshot,
  OrganicViralVelocitySnapshot,
  OrganicViralVelocityRadar,
  PaginatedResponse,
  SoundGenome,
  ViralDNA,
} from '@synthetica/shared';
import { generateId, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@synthetica/shared';
import { createLLMClient } from '../lib/llm.js';
import {
  analyzeCommentSentiment,
  fetchTopPostComments,
} from '../services/organic-viral/comment-sentiment.js';
import {
  buildContagionMap,
  generatePerceptualHashFromImageUrl,
  hammingDistance,
  type ContagionCandidatePost,
  type ContagionMap,
} from '../services/organic-viral/contagion.js';
import { isFacebookUrl, normalizeFBUrl, detectPageFromPostUrl } from '../services/organic-viral/fb-scraper.js';
import { analyzeGeoArbitrage } from '../services/organic-viral/geo-arbitrage.js';
import {
  createHashtagVelocitySnapshot,
  loadHashtagVelocity,
} from '../services/organic-viral/hashtags.js';
import { matchHookPattern } from '../services/organic-viral/hook-pattern-matcher.js';
import { analyzeSoundGenome } from '../services/organic-viral/sound-genome.js';
import { buildVelocityRadar, floorToQuarterHour } from '../services/organic-viral/velocity-radar.js';
import {
  createMonitoredPage,
  getMonitoredPagesByOrg,
  getMonitoredPageById,
  deleteMonitoredPage,
  getFBPostById,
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
import {
  insertCommentSentiment,
  insertEngagementSnapshot,
  insertGeoArbitrage,
  insertHookPattern,
  insertSoundGenome,
  insertVelocitySnapshot as insertVelocitySnapshotRecord,
  insertViralDNA,
  listCommentSentimentByPostId,
  listEngagementSnapshotsByPostId,
  listGeoArbitrageByPostId,
  listHookPatternsByPostId,
  listSoundGenomeByPostId,
  listVelocitySnapshotsByPostId,
  listViralDNAByPostId,
  type CommentSentimentRecord,
  type GeoArbitrageRecord,
  type HookPatternRecord,
  type SoundGenomeRecord,
  type VelocitySnapshotRecord,
  type ViralDNARecord,
} from '../db/viral-analytics.js';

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

interface PostVelocityBody {
  likesCount?: number;
  viewsCount?: number;
}

interface PostSentimentBody {
  force?: boolean;
}

interface HookPatternBody {
  caption?: string | null;
  keyframes?: OrganicViralKeyframe[];
}

interface ViralDNAAnalysisPayload {
  hookType: string | null;
  musicMood: string | null;
  textOverlayPattern: string | null;
  emotionalArc: string | null;
  cutRhythm: string | null;
  analysisNotes: string | null;
  keyframes: ViralDNA['keyframes'];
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

interface ContagionCandidateWithDistance extends ContagionCandidatePost {
  hammingDistance: number;
}

interface PostContagionResponse {
  post: FBOrganicPost;
  contagion_map: ContagionMap;
}

interface OrganicViralCommentSentiment extends CommentSentimentAnalysis {
  id: string;
  postId: number;
  orgId: string;
  pageId: string;
  createdAt: string;
  updatedAt: string;
}

interface OrganicViralPageStatsResponse {
  totalPosts: number;
  viralPosts: number;
  avgEngagement: number;
  topContentType: string | null;
  lastScanAt: string | null;
  activeScanJob: boolean;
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

function toAbsoluteUrl(value: string | null | undefined, requestUrl: string): string | null {
  if (!value) {
    return null;
  }

  try {
    return new URL(value, requestUrl).toString();
  } catch {
    return null;
  }
}

function isSupportedLlmProvider(value: string | undefined): value is 'anthropic' | 'openai' {
  return value === 'anthropic' || value === 'openai';
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

async function parseOptionalJsonBody<T>(c: { req: { text(): Promise<string> } }): Promise<T> {
  const raw = await c.req.text();
  if (!raw.trim()) {
    return {} as T;
  }

  return JSON.parse(raw) as T;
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

function toJsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((entry) => String(entry)) : [];
}

function estimateViewsCount(
  post: Pick<FBOrganicPost, 'viewsCount' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'rawEngagement'>
): number {
  if (post.viewsCount > 0) {
    return post.viewsCount;
  }

  return Math.max(
    post.likesCount * 12,
    post.rawEngagement * 4,
    post.commentsCount * 30,
    post.sharesCount * 45,
    post.likesCount,
  );
}

function isHookPatternType(value: string): value is HookPatternType {
  return [
    'surprise_reveal',
    'before_after',
    'challenge_dare',
    'tutorial',
    'emotional',
    'comedy',
    'transformation',
  ].includes(value);
}

function mapStoredViralDNA(record: ViralDNARecord): ViralDNA {
  const metadata = toJsonObject(record.metadata);
  const keyframes = Array.isArray(metadata['keyframes'])
    ? (metadata['keyframes'] as ViralDNA['keyframes'])
    : [];

  return {
    id: String(record.id),
    orgId: String(metadata['orgId'] ?? ''),
    postId: record.postId,
    hookType: record.hookStyle,
    musicMood: toNullableString(metadata['musicMood']),
    textOverlayPattern: toNullableString(metadata['textOverlayPattern']),
    emotionalArc: record.storyArc ?? record.primaryEmotion,
    cutRhythm: record.payoffStyle,
    analysisNotes: toNullableString(metadata['analysisNotes']),
    sourceVideoUrl: toNullableString(metadata['sourceVideoUrl']),
    keyframes,
    llmProvider: toNullableString(metadata['llmProvider']),
    llmModel: toNullableString(metadata['llmModel']),
    analyzedAt: String(metadata['analyzedAt'] ?? record.updatedAt ?? record.createdAt),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapVelocitySnapshot(
  orgId: string,
  record: VelocitySnapshotRecord
): OrganicViralVelocitySnapshot {
  return {
    id: record.id,
    orgId,
    postId: record.postId,
    likesCount: record.likesCount ?? 0,
    viewsCount: record.viewsCount ?? 0,
    bucketAt: record.snapshotAt,
    capturedAt: record.createdAt,
  };
}

function mapStoredSoundGenome(post: FBOrganicPost, record: SoundGenomeRecord): SoundGenome {
  const metadata = toJsonObject(record.metadata);
  return {
    id: String(record.id),
    orgId: post.orgId,
    postId: record.postId,
    sourceUrl: record.soundUrl,
    status: 'completed',
    bpm: record.bpm,
    genre: record.soundType,
    mood: toNullableString(metadata['mood']),
    trendingSound:
      typeof metadata['trendingSound'] === 'boolean' ? (metadata['trendingSound'] as boolean) : null,
    confidence: toNullableNumber(metadata['confidence']),
    summary: toNullableString(metadata['summary']),
    analysis: toJsonObject(metadata['analysis']),
    error: null,
    audioExtractedAt: toNullableString(metadata['audioExtractedAt']),
    analyzedAt: toNullableString(metadata['analyzedAt']) ?? record.updatedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapStoredCommentSentiment(record: CommentSentimentRecord): OrganicViralCommentSentiment {
  const sampleSize = Math.max(1, record.sampleSize ?? 0);
  const positive = Math.round((record.positiveRatio ?? 0) * sampleSize);
  const neutral = Math.round((record.neutralRatio ?? 0) * sampleSize);
  const negative = Math.max(0, sampleSize - positive - neutral);
  const themes = [
    ...toStringArray(record.topPositiveThemes).map((label) => ({ label, count: positive, sentiment: 'positive' as const })),
    ...toStringArray(record.topNegativeThemes).map((label) => ({ label, count: negative, sentiment: 'negative' as const })),
  ];

  return {
    id: String(record.id),
    postId: record.postId,
    orgId: '',
    pageId: '',
    distribution: {
      positive,
      negative,
      neutral,
      thirst: 0,
      controversial: 0,
    },
    themes,
    toxicity: {
      score: 0,
      level: 'low',
      flaggedCount: 0,
      notes: [],
    },
    tagFriend: {
      density: 0,
      signal: 'low',
      taggedComments: 0,
      totalComments: record.sampleSize ?? 0,
      examples: [],
    },
    analyzedComments: record.sampleSize ?? 0,
    totalComments: record.sampleSize ?? 0,
    dominantSentiment:
      positive > negative ? 'positive' : negative > positive ? 'negative' : 'neutral',
    analyzedAt: record.updatedAt,
    samples: [],
    llmModel: null,
    source: 'stored',
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapStoredHookPattern(post: FBOrganicPost, record: HookPatternRecord): HookPatternAnalysis | null {
  if (!record.patternType || !isHookPatternType(record.patternType)) {
    return null;
  }

  return {
    id: String(record.id),
    orgId: post.orgId,
    postId: record.postId,
    pattern: record.patternType,
    confidence: clamp((record.strengthScore ?? 0) / 100, 0, 1),
    reasoning: record.hookText,
    remixAngle: 'Reuse the opening structure with a category-specific payoff.',
    keyframes: [],
    captionSnapshot: post.caption,
    analyzedAt: record.updatedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapStoredGeoArbitrage(record: GeoArbitrageRecord): GeoArbitrageAnalysis {
  return {
    category: null,
    textSource: 'insufficient_text',
    sourceText: null,
    dominantLanguage: (record.languageCode as GeoArbitrageAnalysis['dominantLanguage']) ?? null,
    dominantLanguageShare: record.audienceFit ?? 0,
    detectedLanguages: {},
    benchmarkLanguages: {},
    opportunities: record.regionCode
      ? [{
          language: (record.languageCode as GeoArbitrageAnalysis['dominantLanguage']) ?? 'en',
          geo: record.regionName ?? record.regionCode,
          benchmarkShare: 0,
          detectedShare: 0,
          gapShare: 0,
          opportunityScore: record.engagementLift ?? 0,
          reason: 'Loaded from stored geo-arbitrage snapshot.',
        }]
      : [],
    flagged: (record.engagementLift ?? 0) > 0,
    topLanguage: (record.languageCode as GeoArbitrageAnalysis['topLanguage']) ?? null,
    topGeo: record.regionName ?? record.regionCode,
    topOpportunityScore: record.engagementLift,
    analyzedAt: record.updatedAt,
  };
}

function mapContagionCandidateRow(row: Record<string, unknown>): ContagionCandidatePost {
  const post = mapFBOrganicPostRow(row);
  return {
    id: post.id,
    pageId: post.pageId,
    pageName: toNullableString(row['page_name']),
    postUrl: post.postUrl,
    postType: post.postType,
    caption: post.caption,
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    sharesCount: post.sharesCount,
    viralScore: post.viralScore,
    thumbnailUrl: post.thumbnailUrl,
    perceptualHash: post.perceptualHash,
    postedAt: post.postedAt,
    scrapedAt: post.scrapedAt,
    createdAt: post.createdAt,
  };
}

async function persistPerceptualHash(
  sql: NeonQueryFunction<false, false>,
  postId: string | number,
  perceptualHash: string
): Promise<void> {
  await sql`
    UPDATE fb_organic_posts
    SET perceptual_hash = ${perceptualHash}, updated_at = NOW()
    WHERE id = ${postId}
  `;
}

async function ensurePerceptualHash(
  sql: NeonQueryFunction<false, false>,
  post: FBOrganicPost
): Promise<string | null> {
  if (post.perceptualHash) {
    return post.perceptualHash;
  }

  if (!post.thumbnailUrl) {
    return null;
  }

  try {
    const perceptualHash = await generatePerceptualHashFromImageUrl(post.thumbnailUrl);
    if (perceptualHash) {
      await persistPerceptualHash(sql, post.id, perceptualHash);
    }
    return perceptualHash;
  } catch (error) {
    console.warn('[organic-viral] Failed to generate perceptual hash', {
      postId: post.id,
      thumbnailUrl: post.thumbnailUrl,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

function hoursBetween(from: string | null, to: string): number {
  if (!from) {
    return 0;
  }

  const start = Date.parse(from);
  const end = Date.parse(to);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return 0;
  }

  return Math.max(0, (end - start) / 3_600_000);
}

function classifyHalfLife(halfLifeHours: number | null): OrganicViralDecayAnalysis['classification'] {
  if (halfLifeHours === null || !Number.isFinite(halfLifeHours) || halfLifeHours <= 0) {
    return null;
  }

  if (halfLifeHours < 12) {
    return 'flash';
  }

  if (halfLifeHours <= 48) {
    return 'standard';
  }

  return 'evergreen';
}

function buildDecayAnalysis(
  post: FBOrganicPost,
  snapshots: Awaited<ReturnType<typeof listEngagementSnapshotsByPostId>>
): OrganicViralDecayAnalysis {
  const originAt = post.postedAt ?? snapshots[0]?.snapshotAt ?? null;

  const points = snapshots.map((snapshot, index) => {
    const previous = index > 0 ? snapshots[index - 1] : null;
    const ageHours = hoursBetween(originAt, snapshot.snapshotAt);
    let engagementDelta: number | null = null;
    let engagementRatePerHour: number | null = null;

    if (previous) {
      engagementDelta = Math.max(0, (snapshot.reactionsCount ?? 0) - (previous.reactionsCount ?? 0));
      const deltaHours = hoursBetween(previous.snapshotAt, snapshot.snapshotAt);
      engagementRatePerHour = deltaHours > 0 ? engagementDelta / deltaHours : null;
    }

    return {
      snapshotAt: snapshot.snapshotAt,
      ageHours,
      rawEngagement: snapshot.reactionsCount ?? 0,
      engagementDelta,
      engagementRatePerHour,
      predictedRatePerHour: null,
    };
  });

  const fitSamples = points.filter(
    (point) =>
      point.engagementRatePerHour !== null &&
      point.engagementRatePerHour > 0 &&
      point.ageHours >= 0,
  );

  let lambda: number | null = null;
  let halfLifeHours: number | null = null;
  let intercept: number | null = null;

  if (fitSamples.length >= 2) {
    const sampleCount = fitSamples.length;
    const sumX = fitSamples.reduce((sum, point) => sum + point.ageHours, 0);
    const sumY = fitSamples.reduce((sum, point) => sum + Math.log(point.engagementRatePerHour ?? 1), 0);
    const sumXX = fitSamples.reduce((sum, point) => sum + point.ageHours * point.ageHours, 0);
    const sumXY = fitSamples.reduce(
      (sum, point) => sum + point.ageHours * Math.log(point.engagementRatePerHour ?? 1),
      0,
    );
    const denominator = sampleCount * sumXX - sumX * sumX;

    if (denominator !== 0) {
      const slope = (sampleCount * sumXY - sumX * sumY) / denominator;
      if (slope < 0) {
        lambda = -slope;
        halfLifeHours = Math.log(2) / lambda;
        intercept = (sumY - slope * sumX) / sampleCount;
      }
    }
  }

  const predictedPoints =
    intercept === null
      ? points
      : points.map((point) => ({
          ...point,
          predictedRatePerHour: Math.exp(intercept - (lambda ?? 0) * point.ageHours),
        }));

  return {
    postId: post.id,
    halfLifeHours,
    lambda,
    classification: classifyHalfLife(halfLifeHours),
    snapshotCount: snapshots.length,
    sampleCount: fitSamples.length,
    originAt,
    latestSnapshotAt: snapshots.at(-1)?.snapshotAt ?? null,
    currentRawEngagement:
      snapshots.at(-1)?.reactionsCount ?? post.rawEngagement ?? null,
    points: predictedPoints,
  };
}

async function analyzeViralDNA(
  env: HonoEnv['Bindings'],
  requestUrl: string,
  post: FBOrganicPost & { r2VideoUrl?: string | null }
): Promise<{
  analysis: ViralDNAAnalysisPayload;
  provider: string;
  model: string;
  sourceVideoUrl: string | null;
}> {
  const sourceVideoUrl = toAbsoluteUrl(post.r2VideoUrl || post.mediaUrl || post.postUrl || null, requestUrl);
  const thumbnailUrl = toAbsoluteUrl(post.thumbnailUrl, requestUrl);
  const providerOverride = isSupportedLlmProvider(env.LLM_PROVIDER)
    ? { primaryProvider: env.LLM_PROVIDER }
    : {};
  const llmClient = createLLMClient(env, providerOverride);
  const postSnapshot = {
    postType: post.postType,
    caption: post.caption,
    postedAt: post.postedAt,
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    sharesCount: post.sharesCount,
    viralScore: post.viralScore,
    mediaType: post.mediaType,
    mediaUrl: toAbsoluteUrl(post.mediaUrl, requestUrl),
    thumbnailUrl,
    sourceVideoUrl,
  };
  const userContent: Array<
    { type: 'text'; text: string } |
    { type: 'image_url'; imageUrl: string; detail: 'low' }
  > = [
    {
      type: 'text',
      text: [
        'Analyze this Facebook organic post and extract its viral DNA.',
        'Return JSON only with keys: hookType, musicMood, textOverlayPattern, emotionalArc, cutRhythm, analysisNotes, keyframes.',
        'Set any field to null when the evidence is insufficient.',
        'Use an empty array for keyframes unless distinct beats can be inferred from the provided evidence.',
        'Keep analysisNotes concise and evidence-based.',
        `Post data: ${JSON.stringify(postSnapshot)}`,
      ].join('\n'),
    },
  ];

  if (thumbnailUrl) {
    userContent.push({
      type: 'image_url',
      imageUrl: thumbnailUrl,
      detail: 'low',
    });
  }

  const response = await llmClient.generateJson<ViralDNAAnalysisPayload>(
    [
      {
        role: 'system',
        content: [
          'You are a creative strategist extracting repeatable viral creative patterns from social posts.',
          'Be conservative. Only infer what the post metadata and thumbnail support.',
          'Prefer null instead of guessing.',
          'Return valid JSON only.',
        ].join(' '),
      },
      {
        role: 'user',
        content: userContent,
      },
    ],
    {
      temperature: 0.2,
      maxTokens: 700,
    },
  );

  if (!response.parsed) {
    throw new Error('Failed to parse viral DNA analysis');
  }

  return {
    analysis: {
      hookType: response.parsed.hookType ?? null,
      musicMood: response.parsed.musicMood ?? null,
      textOverlayPattern: response.parsed.textOverlayPattern ?? null,
      emotionalArc: response.parsed.emotionalArc ?? null,
      cutRhythm: response.parsed.cutRhythm ?? null,
      analysisNotes: response.parsed.analysisNotes ?? null,
      keyframes: Array.isArray(response.parsed.keyframes) ? response.parsed.keyframes : [],
    },
    provider: response.provider,
    model: response.model,
    sourceVideoUrl,
  };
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

function toAbsoluteApiUrl(relativeUrl: string | null): string | null {
  if (!relativeUrl) return null;
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) return relativeUrl;
  if (relativeUrl.startsWith('/api/')) {
    return `https://synthetica-api.ashwinsokke.workers.dev${relativeUrl}`;
  }
  return relativeUrl;
}

export function mapFBOrganicPostRow(row: Record<string, unknown>): FBOrganicPost & { filterOutcome: string | null; filterReason: string | null; needsReview: boolean } & { r2VideoUrl?: string | null } {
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
    viewsCount: toNumber(row['views_count']),
    commentsCount: toNumber(row['comments_count']),
    sharesCount: toNumber(row['shares_count']),
    viralScore: Number(row['viral_score'] ?? 0),
    rawEngagement: toNumber(row['raw_engagement']),
    videoDurationSec: toNullableNumber(row['video_duration_sec']),
    thumbnailUrl: toAbsoluteApiUrl(toNullableString(row['thumbnail_url'])),
    r2ThumbnailKey: toNullableString(row['r2_thumbnail_key']),
    perceptualHash: toNullableString(row['perceptual_hash']),
    mediaType: (row['media_type'] as FBOrganicPost['mediaType']) ?? null,
    mediaUrl: toNullableString(row['media_url']),
    r2VideoKey,
    r2VideoUrl: toAbsoluteApiUrl(r2KeyToMediaUrl(r2VideoKey)),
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
    filterOutcome: toNullableString(row['filter_outcome']),
    filterReason: toNullableString(row['filter_reason']),
    needsReview: Boolean(row['needs_review'] ?? false),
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

// POST /api/v1/organic-viral/posts/:id/dna - Extract or fetch stored viral DNA analysis
app.post('/posts/:id/dna', async (c) => {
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
    const post = await getFBPostById(sql, postId);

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

    const existing = await listViralDNAByPostId(sql, post.id);
    if (existing[0]) {
      return c.json<ApiResponse<ViralDNA>>({
        success: true,
        data: mapStoredViralDNA(existing[0]),
      });
    }

    const analysisResult = await analyzeViralDNA(c.env, c.req.url, post);
    const stored = await insertViralDNA(sql, {
      postId: post.id,
      primaryEmotion: analysisResult.analysis.emotionalArc,
      hookStyle: analysisResult.analysis.hookType,
      payoffStyle: analysisResult.analysis.cutRhythm,
      storyArc: analysisResult.analysis.emotionalArc,
      ctaStyle: analysisResult.analysis.textOverlayPattern,
      metadata: {
        orgId: post.orgId,
        musicMood: analysisResult.analysis.musicMood,
        textOverlayPattern: analysisResult.analysis.textOverlayPattern,
        analysisNotes: analysisResult.analysis.analysisNotes,
        sourceVideoUrl: analysisResult.sourceVideoUrl,
        keyframes: analysisResult.analysis.keyframes,
        llmProvider: analysisResult.provider,
        llmModel: analysisResult.model,
        analyzedAt: new Date().toISOString(),
      },
    });

    return c.json<ApiResponse<ViralDNA>>({
      success: true,
      data: mapStoredViralDNA(stored),
    });
  } catch (error) {
    console.error('Error extracting viral DNA:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to extract viral DNA',
    }, 500);
  }
});

// POST /api/v1/organic-viral/posts/:id/velocity - Capture a velocity snapshot and return radar analysis
app.post('/posts/:id/velocity', async (c) => {
  const user = c.get('user');
  const postId = c.req.param('id');

  if (!isNonEmptyString(postId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Post ID is required',
    }, 400);
  }

  let body: PostVelocityBody = {};
  try {
    body = await c.req.json<PostVelocityBody>();
  } catch {
    body = {};
  }

  if (body.likesCount !== undefined && !isNonNegativeFiniteNumber(body.likesCount)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'likesCount must be a non-negative number',
    }, 400);
  }

  if (body.viewsCount !== undefined && !isNonNegativeFiniteNumber(body.viewsCount)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'viewsCount must be a non-negative number',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    let post = await getFBPostById(sql, postId);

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

    const likesCount = body.likesCount ?? post.likesCount;
    const providedViewsCount = body.viewsCount ?? post.viewsCount;
    const viewsCount = providedViewsCount > 0 ? providedViewsCount : estimateViewsCount(post);
    const viewsEstimated = providedViewsCount <= 0 && viewsCount > 0;

    if (body.likesCount !== undefined || body.viewsCount !== undefined) {
      const updatedPost = await updatePostEnrichment(sql, String(post.id), {
        likesCount,
        viewsCount,
      });
      if (updatedPost) {
        post = updatedPost;
      }
    }

    const bucketAt = floorToQuarterHour(new Date()).toISOString();
    await insertVelocitySnapshotRecord(sql, {
      postId: post.id,
      snapshotAt: bucketAt,
      minutesSincePublish: post.postedAt ? Math.round(hoursBetween(post.postedAt, bucketAt) * 60) : null,
      viewsCount,
      likesCount,
      commentsCount: post.commentsCount,
      sharesCount: post.sharesCount,
    });

    const snapshots = (await listVelocitySnapshotsByPostId(sql, post.id))
      .slice(0, 96)
      .map((record) => mapVelocitySnapshot(post.orgId, record));

    const radar = buildVelocityRadar({
      postId: post.id,
      likesCount,
      viewsCount,
      viewsEstimated,
      snapshots,
    });

    return c.json<ApiResponse<OrganicViralVelocityRadar>>({
      success: true,
      data: radar,
    });
  } catch (error) {
    console.error('Error building organic viral velocity radar:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to build velocity radar',
    }, 500);
  }
});

// GET /api/v1/organic-viral/posts/:id/contagion - Find similar mirrors by perceptual hash
app.get('/posts/:id/contagion', async (c) => {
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
    const sourceRows = await sql`
      SELECT p.*, m.page_name
      FROM fb_organic_posts p
      LEFT JOIN monitored_fb_pages m ON m.id = p.page_id
      WHERE p.id = ${postId}
      LIMIT 1
    `;
    const sourceRow = sourceRows[0];

    if (!sourceRow) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Post not found',
      }, 404);
    }

    const sourcePost = mapFBOrganicPostRow(sourceRow as Record<string, unknown>);
    if (sourcePost.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    const sourceHash = await ensurePerceptualHash(sql, sourcePost);
    const sourceCandidate: ContagionCandidatePost = {
      ...mapContagionCandidateRow(sourceRow as Record<string, unknown>),
      perceptualHash: sourceHash,
    };

    if (!sourceHash) {
      return c.json<ApiResponse<PostContagionResponse>>({
        success: true,
        data: {
          post: {
            ...sourcePost,
            perceptualHash: null,
            mirrorsCount: 0,
          },
          contagion_map: buildContagionMap(sourceCandidate, []),
        },
      });
    }

    const candidateRows = await sql`
      SELECT p.*, m.page_name
      FROM fb_organic_posts p
      LEFT JOIN monitored_fb_pages m ON m.id = p.page_id
      WHERE p.org_id = ${user.orgId}
        AND p.id <> ${sourcePost.id}
        AND p.perceptual_hash IS NOT NULL
    `;

    const similarPosts = candidateRows
      .map((row) => mapContagionCandidateRow(row as Record<string, unknown>))
      .map((candidate) => ({
        ...candidate,
        hammingDistance: hammingDistance(sourceHash, candidate.perceptualHash),
      }))
      .filter((candidate): candidate is ContagionCandidateWithDistance => candidate.hammingDistance < 10)
      .sort((left, right) => left.hammingDistance - right.hammingDistance);

    const contagionMap = buildContagionMap(sourceCandidate, similarPosts);

    return c.json<ApiResponse<PostContagionResponse>>({
      success: true,
      data: {
        post: {
          ...sourcePost,
          perceptualHash: sourceHash,
          mirrorsCount: contagionMap.mirrorsCount,
        },
        contagion_map: contagionMap,
      },
    });
  } catch (error) {
    console.error('Error fetching contagion map:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch contagion map',
    }, 500);
  }
});

// POST /api/v1/organic-viral/posts/:id/sound-genome - Analyze a post's sound profile
app.post('/posts/:id/sound-genome', async (c) => {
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
    const post = await getFBPostById(sql, postId);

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

    const existing = await listSoundGenomeByPostId(sql, post.id);
    if (existing[0]) {
      return c.json<ApiResponse<SoundGenome>>({
        success: true,
        data: mapStoredSoundGenome(post, existing[0]),
      });
    }

    const analysis = await analyzeSoundGenome(c.env, {
      postUrl: post.postUrl,
      mediaUrl: post.mediaUrl,
      r2VideoUrl: (post as any).r2VideoUrl ?? null,
      caption: post.caption,
      postType: post.postType,
    });

    const stored = await insertSoundGenome(sql, {
      postId: post.id,
      soundName: analysis.summary,
      soundCreator: analysis.mood,
      soundUrl: analysis.sourceUrl,
      soundType: analysis.genre,
      bpm: analysis.bpm,
      isOriginalAudio: analysis.trendingSound ?? false,
      metadata: {
        mood: analysis.mood,
        trendingSound: analysis.trendingSound,
        confidence: analysis.confidence,
        summary: analysis.summary,
        analysis: analysis.analysis,
        audioExtractedAt: analysis.audioExtractedAt,
        analyzedAt: analysis.analyzedAt,
      },
    });

    return c.json<ApiResponse<SoundGenome>>({
      success: true,
      data: mapStoredSoundGenome(post, stored),
    });
  } catch (error) {
    console.error('Error analyzing organic viral sound genome:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to analyze sound genome',
    }, 500);
  }
});

// GET /api/v1/organic-viral/posts/:id/decay - Fit engagement decay and return half-life analysis
app.get('/posts/:id/decay', async (c) => {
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
    const post = await getFBPostById(sql, postId);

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

    let snapshots = await listEngagementSnapshotsByPostId(sql, post.id);
    if (snapshots.length === 0) {
      await insertEngagementSnapshot(sql, {
        postId: post.id,
        snapshotAt: new Date().toISOString(),
        reactionsCount: post.likesCount,
        commentsCount: post.commentsCount,
        sharesCount: post.sharesCount,
        engagementRate: post.viralScore,
      });
      snapshots = await listEngagementSnapshotsByPostId(sql, post.id);
    }

    return c.json<ApiResponse<OrganicViralDecayAnalysis>>({
      success: true,
      data: buildDecayAnalysis(post, snapshots),
    });
  } catch (error) {
    console.error('Error fetching engagement decay analysis:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch engagement decay analysis',
    }, 500);
  }
});

// POST /api/v1/organic-viral/posts/:id/sentiment - Analyze and persist comment sentiment
app.post('/posts/:id/sentiment', async (c) => {
  const user = c.get('user');
  const postId = c.req.param('id');

  if (!isNonEmptyString(postId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Post ID is required',
    }, 400);
  }

  let body: PostSentimentBody = {};
  if ((c.req.header('content-type') ?? '').includes('application/json')) {
    try {
      body = await c.req.json<PostSentimentBody>();
    } catch {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Invalid JSON body',
      }, 400);
    }
  }

  if (body.force !== undefined && typeof body.force !== 'boolean') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'force must be a boolean',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const post = await getFBPostById(sql, postId);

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

    const existing = await listCommentSentimentByPostId(sql, post.id);
    if (existing[0] && body.force !== true) {
      return c.json<ApiResponse<OrganicViralCommentSentiment>>({
        success: true,
        data: {
          ...mapStoredCommentSentiment(existing[0]),
          orgId: post.orgId,
          pageId: post.pageId,
        },
      });
    }

    const fetchedComments = await fetchTopPostComments(post.postUrl, {
      scraperEndpointUrl: c.env.SCRAPER_ENDPOINT_URL,
    });
    const analysis = await analyzeCommentSentiment(fetchedComments.comments, {
      scraperEndpointUrl: c.env.SCRAPER_ENDPOINT_URL,
      openaiApiKey: c.env.OPENAI_API_KEY,
      anthropicApiKey: c.env.ANTHROPIC_API_KEY,
      totalCommentsHint: post.commentsCount,
    });

    const total = Math.max(1, analysis.analyzedComments);
    await insertCommentSentiment(sql, {
      postId: post.id,
      positiveRatio: analysis.distribution.positive / total,
      neutralRatio: analysis.distribution.neutral / total,
      negativeRatio: analysis.distribution.negative / total,
      sentimentScore:
        (analysis.distribution.positive - analysis.distribution.negative) / total,
      sampleSize: analysis.analyzedComments,
      topPositiveThemes: analysis.themes
        .filter((theme) => theme.sentiment === 'positive')
        .map((theme) => theme.label)
        .slice(0, 3),
      topNegativeThemes: analysis.themes
        .filter((theme) => theme.sentiment === 'negative')
        .map((theme) => theme.label)
        .slice(0, 3),
    });

    return c.json<ApiResponse<OrganicViralCommentSentiment>>({
      success: true,
      data: {
        id: generateId(),
        postId: post.id,
        orgId: post.orgId,
        pageId: post.pageId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...analysis,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to analyze comment sentiment';
    const status = /No comments available|Could not fetch public comments/i.test(message) ? 422 : 500;

    console.error('Error analyzing organic viral post sentiment:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: message,
    }, status);
  }
});

// POST /api/v1/organic-viral/posts/:id/hook-pattern - Analyze and store the opening hook pattern
app.post('/posts/:id/hook-pattern', async (c) => {
  const user = c.get('user');
  const postId = c.req.param('id');

  if (!isNonEmptyString(postId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Post ID is required',
    }, 400);
  }

  let body: HookPatternBody;
  try {
    body = await parseOptionalJsonBody<HookPatternBody>(c);
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (body.caption !== undefined && body.caption !== null && typeof body.caption !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'caption must be a string or null',
    }, 400);
  }

  if (body.keyframes !== undefined && !Array.isArray(body.keyframes)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'keyframes must be an array when provided',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const post = await getFBPostById(sql, postId);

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

    const existing = await listHookPatternsByPostId(sql, post.id);
    if (existing[0] && body.caption === undefined && body.keyframes === undefined) {
      const stored = mapStoredHookPattern(post, existing[0]);
      if (stored) {
        return c.json<ApiResponse<HookPatternAnalysis>>({
          success: true,
          data: stored,
        });
      }
    }

    const analysis = await matchHookPattern(c.env, {
      caption: body.caption !== undefined ? body.caption : post.caption,
      keyframes: body.keyframes,
      thumbnailUrl: post.thumbnailUrl,
      postType: post.postType,
      videoDurationSec: post.videoDurationSec,
    });

    const inserted = await insertHookPattern(sql, {
      postId: post.id,
      patternType: analysis.pattern,
      hookText: analysis.captionSnapshot,
      hookStartMs: 0,
      hookDurationMs: 3000,
      visualDevice: analysis.keyframes[0]?.textOverlay ?? null,
      strengthScore: analysis.confidence * 100,
    });

    return c.json<ApiResponse<HookPatternAnalysis>>({
      success: true,
      data: {
        id: String(inserted.id),
        orgId: post.orgId,
        postId: post.id,
        pattern: analysis.pattern,
        confidence: analysis.confidence,
        reasoning: analysis.reasoning,
        remixAngle: analysis.remixAngle,
        keyframes: analysis.keyframes,
        captionSnapshot: analysis.captionSnapshot,
        analyzedAt: analysis.analyzedAt,
        createdAt: inserted.createdAt,
        updatedAt: inserted.updatedAt,
      },
    });
  } catch (error) {
    console.error('Error analyzing organic viral hook pattern:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to analyze hook pattern',
    }, 500);
  }
});

// GET /api/v1/organic-viral/posts/:id/geo-arbitrage - Get or compute geo-arbitrage analysis
app.get('/posts/:id/geo-arbitrage', async (c) => {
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
    const post = await getFBPostById(sql, postId);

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

    const existing = await listGeoArbitrageByPostId(sql, post.id);
    if (existing[0]) {
      return c.json<ApiResponse<GeoArbitrageAnalysis>>({
        success: true,
        data: mapStoredGeoArbitrage(existing[0]),
      });
    }

    const page = await getMonitoredPageById(sql, post.pageId);
    const analysis = analyzeGeoArbitrage({
      post,
      pageCategory: page?.pageCategory ?? null,
      pageName: page?.pageName ?? null,
    });

    const topOpportunity = analysis.opportunities[0];
    if (topOpportunity) {
      await insertGeoArbitrage(sql, {
        postId: post.id,
        regionCode: topOpportunity.geo,
        regionName: topOpportunity.geo,
        languageCode: topOpportunity.language,
        engagementLift: topOpportunity.opportunityScore,
        audienceFit: analysis.dominantLanguageShare,
      });
    }

    return c.json<ApiResponse<GeoArbitrageAnalysis>>({
      success: true,
      data: analysis,
    });
  } catch (error) {
    console.error('Error fetching post geo-arbitrage:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch geo-arbitrage analysis',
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

    // Convert to base64 — no spread operator (CF Workers have small stacks)
    const arrayBuffer = await uploadedFile.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]!);
    }
    const base64 = btoa(binary);
    const dataUrl = `data:${uploadedFile.type};base64,${base64}`;

    // Use OpenAI Vision to extract post data
    const apiKey = c.env.OPENAI_API_KEY || c.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'No AI API key configured',
      }, 500);
    }

    const visionPrompt = `Extract Facebook/Instagram post data from this screenshot. Return ONLY valid JSON, no other text:
{"pageName":"exact page name shown","caption":"post caption text (first 200 chars)","likes":0,"comments":0,"shares":0,"postType":"photo|video|reel|text|link","postedAgo":"e.g. 3d, 1d, 5h"}
For engagement numbers: convert K to thousands (5.2K=5200), M to millions. If a field is not visible, use 0 or empty string.`;

    let extractedData: {
      pageName: string;
      caption: string;
      likes: number;
      comments: number;
      shares: number;
      postType: string;
      postedAgo: string;
    };

    // Try Anthropic first (more reliable for vision), fall back to OpenAI
    let visionText: string | null = null;
    let visionError: string | null = null;

    if (c.env.ANTHROPIC_API_KEY) {
      try {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': c.env.ANTHROPIC_API_KEY,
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
                { type: 'text', text: visionPrompt },
              ],
            }],
          }),
        });

        if (!response.ok) {
          const errBody = await response.text();
          console.error('[screenshot] Anthropic API error:', response.status, errBody);
          visionError = `Anthropic ${response.status}: ${errBody.substring(0, 200)}`;
        } else {
          const result = await response.json() as { content?: Array<{ text?: string }>; error?: { message?: string } };
          if (result.error?.message) {
            console.error('[screenshot] Anthropic returned error:', result.error.message);
            visionError = result.error.message;
          } else {
            visionText = result.content?.[0]?.text ?? null;
          }
        }
      } catch (err) {
        console.error('[screenshot] Anthropic call threw:', err);
        visionError = String(err);
      }
    }

    // Fallback to OpenAI if Anthropic failed or unavailable
    if (!visionText && c.env.OPENAI_API_KEY) {
      try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${c.env.OPENAI_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            max_tokens: 500,
            messages: [{
              role: 'user',
              content: [
                { type: 'image_url', image_url: { url: dataUrl, detail: 'low' } },
                { type: 'text', text: visionPrompt },
              ],
            }],
          }),
        });

        if (!response.ok) {
          const errBody = await response.text();
          console.error('[screenshot] OpenAI API error:', response.status, errBody);
          visionError = `OpenAI ${response.status}: ${errBody.substring(0, 200)}`;
        } else {
          const result = await response.json() as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
          if (result.error?.message) {
            console.error('[screenshot] OpenAI returned error:', result.error.message);
            visionError = result.error.message;
          } else {
            visionText = result.choices?.[0]?.message?.content ?? null;
          }
        }
      } catch (err) {
        console.error('[screenshot] OpenAI call threw:', err);
        visionError = String(err);
      }
    }

    if (!visionText) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: `AI vision failed: ${visionError || 'No AI API key configured'}`,
      }, 422);
    }

    try {
      extractedData = JSON.parse(visionText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    } catch (parseErr) {
      console.error('[screenshot] Failed to parse AI response:', visionText);
      return c.json<ApiResponse<never>>({
        success: false,
        error: `AI returned unparseable response: ${visionText.substring(0, 200)}`,
      }, 422);
    }

    if (!extractedData.pageName) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: `Could not extract page name. AI response: ${JSON.stringify(extractedData)}`,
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
    const errMsg = error instanceof Error ? error.message : String(error);
    const errStack = error instanceof Error ? error.stack : '';
    console.error('Error processing screenshot:', errMsg, errStack);
    return c.json<ApiResponse<never>>({
      success: false,
      error: `Screenshot processing failed: ${errMsg}`,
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

// GET /api/v1/organic-viral/hashtags/velocity - Latest hashtag velocity metrics
app.get('/hashtags/velocity', async (c) => {
  const user = c.get('user');
  const limit = parsePositiveInteger(c.req.query('limit'), 25);

  if (limit === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'limit must be a positive integer',
    }, 400);
  }

  try {
    const sql = createSql(c.env);
    const metrics = await loadHashtagVelocity(sql, user.orgId);

    return c.json<ApiResponse<HashtagVelocityMetric[]>>({
      success: true,
      data: metrics.slice(0, Math.min(limit, MAX_PAGE_SIZE)),
    });
  } catch (error) {
    console.error('Error fetching hashtag velocity:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch hashtag velocity',
    }, 500);
  }
});

// POST /api/v1/organic-viral/hashtags/velocity/snapshot - Persist latest hashtag velocity metrics
app.post('/hashtags/velocity/snapshot', async (c) => {
  const user = c.get('user');

  try {
    const sql = createSql(c.env);
    const hashtags = await createHashtagVelocitySnapshot(sql, user.orgId);

    return c.json<ApiResponse<{ snapshotId: string; hashtags: HashtagVelocityMetric[] }>>({
      success: true,
      data: {
        snapshotId: generateId(),
        hashtags,
      },
    });
  } catch (error) {
    console.error('Error creating hashtag velocity snapshot:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to create hashtag velocity snapshot',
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

// GET /api/v1/organic-viral/pages/:id/stats - Aggregated stats for a monitored page
app.get('/pages/:id/stats', async (c) => {
  const user = c.get('user');
  const pageId = c.req.param('id');

  try {
    const sql = createSql(c.env);
    const monitoredPageRows = await sql`
      SELECT follower_count, last_scan_at
      FROM monitored_fb_pages
      WHERE id = ${pageId} AND org_id = ${user.orgId}
      LIMIT 1
    `;
    const monitoredPage = monitoredPageRows[0] as Record<string, unknown> | undefined;

    if (!monitoredPage) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Monitored page not found',
      }, 404);
    }

    const followerCount = toNumber(monitoredPage['follower_count']);
    const statsRows = await sql`
      SELECT
        COUNT(*)::int as total_posts,
        COUNT(*) FILTER (WHERE viral_score >= 40)::int as viral_posts,
        AVG(
          CASE WHEN ${followerCount}::int > 0
          THEN (COALESCE(likes_count, 0) + COALESCE(comments_count, 0) + COALESCE(shares_count, 0))::float / ${followerCount}::int
          ELSE 0 END
        ) as avg_engagement,
        mode() WITHIN GROUP (ORDER BY post_type) as top_content_type
      FROM fb_organic_posts
      WHERE page_id = ${pageId} AND org_id = ${user.orgId}
    `;
    const stats = statsRows[0] as Record<string, unknown> | undefined;

    const activeScanJobRows = await sql`
      SELECT id
      FROM organic_viral_scan_jobs
      WHERE status IN ('queued', 'running') AND org_id = ${user.orgId}
      LIMIT 1
    `;

    return c.json<ApiResponse<OrganicViralPageStatsResponse>>({
      success: true,
      data: {
        totalPosts: toNumber(stats?.['total_posts']),
        viralPosts: toNumber(stats?.['viral_posts']),
        avgEngagement: toNullableNumber(stats?.['avg_engagement']) ?? 0,
        topContentType: toNullableString(stats?.['top_content_type']),
        lastScanAt: toNullableString(monitoredPage['last_scan_at']),
        activeScanJob: activeScanJobRows.length > 0,
      },
    });
  } catch (error) {
    console.error('Error fetching monitored page stats:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch page stats',
    }, 500);
  }
});

// POST /pages/:id/refresh-metadata — Start a metadata refresh for a monitored page
app.post('/pages/:id/refresh-metadata', async (c) => {
  const user = c.get('user');
  const pageId = c.req.param('id');

  try {
    const sql = createSql(c.env);
    const page = await getMonitoredPageById(sql, pageId);

    if (!page || page.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Page not found',
      }, 404);
    }

    if (!c.env.APIFY_TOKEN) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Apify integration is not configured',
      }, 500);
    }

    const rateLimitKey = `refresh:${pageId}`;
    const existingRefresh = await c.env.RATE_LIMIT_KV?.get(rateLimitKey);

    if (existingRefresh) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Metadata refresh already requested recently',
      }, 429);
    }

    const apifyUrl = new URL('https://api.apify.com/v2/acts/apify~facebook-pages-scraper/runs');
    apifyUrl.searchParams.set('token', c.env.APIFY_TOKEN);

    const response = await fetch(apifyUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        startUrls: [{ url: page.pageUrl }],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error('Metadata refresh failed:', response.status, errorBody);
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Failed to start metadata refresh',
      }, 500);
    }

    const result = await response.json() as { data?: { id?: string } };
    const runId = result.data?.id;

    if (!runId) {
      console.error('Metadata refresh failed: Missing Apify run ID', result);
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Failed to start metadata refresh',
      }, 500);
    }

    await c.env.RATE_LIMIT_KV?.put(
      rateLimitKey,
      JSON.stringify({ startedAt: Date.now(), runId }),
      { expirationTtl: 60 * 60 }
    );

    return c.json<ApiResponse<{ runId: string; message: string }>>({
      success: true,
      data: {
        runId,
        message: 'Metadata refresh started',
      },
    }, 202);
  } catch (error) {
    console.error('Metadata refresh failed:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to start metadata refresh',
    }, 500);
  }
});

// POST /pages/refresh-all — Start metadata refresh runs for all active monitored pages
app.post('/pages/refresh-all', async (c) => {
  const user = c.get('user');

  try {
    const sql = createSql(c.env);
    const monitoredPages = await getMonitoredPagesByOrg(sql, user.orgId);
    const activePages = monitoredPages.filter((page) => page.status === 'active');

    if (!c.env.APIFY_TOKEN) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Apify integration is not configured',
      }, 500);
    }

    const rateLimitKey = `refresh-all:${user.orgId}`;
    const existingRefresh = await c.env.RATE_LIMIT_KV?.get(rateLimitKey);

    if (existingRefresh) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Bulk metadata refresh already requested recently',
      }, 429);
    }

    const runIds: string[] = [];
    const batchSize = 25;

    for (let i = 0; i < activePages.length; i += batchSize) {
      const batch = activePages.slice(i, i + batchSize);
      const apifyUrl = new URL('https://api.apify.com/v2/acts/apify~facebook-pages-scraper/runs');
      apifyUrl.searchParams.set('token', c.env.APIFY_TOKEN);

      const response = await fetch(apifyUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          startUrls: batch.map((page) => ({ url: page.pageUrl })),
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.error('Bulk metadata refresh failed:', response.status, errorBody);
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Failed to start metadata refresh',
        }, 500);
      }

      const result = await response.json() as { data?: { id?: string } };
      const runId = result.data?.id;

      if (!runId) {
        console.error('Bulk metadata refresh failed: Missing Apify run ID', result);
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Failed to start metadata refresh',
        }, 500);
      }

      runIds.push(runId);
    }

    if (activePages.length > 0) {
      await c.env.RATE_LIMIT_KV?.put(
        rateLimitKey,
        JSON.stringify({ startedAt: Date.now(), runIds }),
        { expirationTtl: 6 * 60 * 60 }
      );
    }

    return c.json<ApiResponse<{ batches: number; totalPages: number; runIds: string[] }>>({
      success: true,
      data: {
        batches: Math.ceil(activePages.length / batchSize),
        totalPages: activePages.length,
        runIds,
      },
    }, 202);
  } catch (error) {
    console.error('Bulk metadata refresh failed:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to start metadata refresh',
    }, 500);
  }
});

export default app;

// --- Helper: update post enrichment fields ---
async function updatePostEnrichment(
  sql: any,
  postId: string,
  updates: { likesCount?: number; viewsCount?: number }
): Promise<FBOrganicPost | null> {
  const setClauses: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  if (updates.likesCount !== undefined) {
    setClauses.push(`likes_count = $${idx++}`);
    values.push(updates.likesCount);
  }
  if (updates.viewsCount !== undefined) {
    setClauses.push(`views_count = $${idx++}`);
    values.push(updates.viewsCount);
  }
  if (setClauses.length === 0) return null;
  setClauses.push(`updated_at = NOW()`);
  values.push(postId);
  const rows = await sql(`UPDATE fb_organic_posts SET ${setClauses.join(', ')} WHERE id = $${idx} RETURNING *`, values);
  return rows.length > 0 ? mapFBOrganicPostRow(rows[0] as Record<string, unknown>) : null;
}
