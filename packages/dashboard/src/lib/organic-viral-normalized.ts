export type RecordLike = Record<string, unknown>;

export type AnalysisKey =
  | 'dna'
  | 'velocity'
  | 'mirrors'
  | 'sound'
  | 'halfLife'
  | 'sentiment'
  | 'hook'
  | 'geo'
  | 'hashtags'
  | 'timing';

export type VelocityTone = 'red' | 'yellow' | 'green';
export type SentimentTone = 'negative' | 'neutral' | 'positive';
export type HashtagTrend = 'surging' | 'steady' | 'cooling';

export interface GeoSignal {
  code: string;
  emoji: string;
  label: string;
}

export interface SentimentBreakdown {
  score: number;
  label: string;
  tone: SentimentTone;
  positive: number;
  neutral: number;
  negative: number;
}

export interface HashtagSignal {
  icon: string;
  trend: HashtagTrend;
  label: string;
  tags: string[];
}

export interface TimingSignal {
  label: string;
  window: string;
}

export interface PostAnalysis {
  dnaBadge: string;
  velocity: VelocityTone;
  velocityLabel: string;
  velocityScore: number;
  mirrorsCount: number | null;
  soundGenre: string;
  halfLifeHours: number | null;
  sentiment: SentimentBreakdown;
  hookBadge: string;
  geoFlags: GeoSignal[];
  hashtags: HashtagSignal;
  timing: TimingSignal;
}

export interface NormalizedPost {
  id: string;
  pageId: string | null;
  caption: string | null;
  postType: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viralScore: number;
  postedAt: string | null;
  thumbnailUrl: string | null;
  postUrl: string | null;
  videoUrl: string | null;
  downloadUrl: string | null;
  status: string;
  isVideo: boolean;
  analysis: PostAnalysis;
}

export interface AnalysisDefinition {
  key: AnalysisKey;
  label: string;
  shortLabel: string;
}

export const ANALYSIS_DEFINITIONS: AnalysisDefinition[] = [
  { key: 'dna', label: 'DNA badge', shortLabel: 'DNA' },
  { key: 'velocity', label: 'Velocity', shortLabel: 'Velocity 🔴🟡🟢' },
  { key: 'mirrors', label: 'Mirrors', shortLabel: 'Mirrors count' },
  { key: 'sound', label: 'Sound', shortLabel: 'Sound genre' },
  { key: 'halfLife', label: 't½', shortLabel: 't½ hours' },
  { key: 'sentiment', label: 'Sentiment', shortLabel: 'Sentiment donut' },
  { key: 'hook', label: 'Hook', shortLabel: 'Hook badge' },
  { key: 'geo', label: 'Geo', shortLabel: 'Geo flags' },
  { key: 'hashtags', label: 'Hashtags', shortLabel: 'Hashtags 🚀⚡📉' },
  { key: 'timing', label: 'Timing', shortLabel: 'Timing ⏰' },
];

export const DEFAULT_VISIBLE_ANALYSIS_COLUMNS: AnalysisKey[] = [
  'velocity',
  'hook',
  'halfLife',
  'sentiment',
];

const POSITIVE_WORDS = [
  'love',
  'best',
  'win',
  'amazing',
  'viral',
  'fresh',
  'easy',
  'ready',
  'hot',
  'perfect',
  'must',
  'wow',
];
const NEGATIVE_WORDS = ['fail', 'broken', 'late', 'hard', 'slow', 'bad', 'drop', 'problem', 'issue', 'miss'];
const GEO_LABELS: Record<string, { emoji: string; label: string }> = {
  AE: { emoji: '🇦🇪', label: 'UAE' },
  AU: { emoji: '🇦🇺', label: 'Australia' },
  CA: { emoji: '🇨🇦', label: 'Canada' },
  GB: { emoji: '🇬🇧', label: 'United Kingdom' },
  GLOBAL: { emoji: '🌍', label: 'Global' },
  IN: { emoji: '🇮🇳', label: 'India' },
  SG: { emoji: '🇸🇬', label: 'Singapore' },
  US: { emoji: '🇺🇸', label: 'United States' },
};
const GEO_PATTERNS: Array<{ code: string; pattern: RegExp }> = [
  { code: 'IN', pattern: /\b(india|indian|mumbai|delhi|bangalore|bengaluru|hyderabad|chennai)\b/i },
  { code: 'US', pattern: /\b(usa|u\.s\.|united states|new york|la|los angeles|texas|america)\b/i },
  { code: 'AE', pattern: /\b(uae|dubai|abu dhabi|emirates)\b/i },
  { code: 'GB', pattern: /\b(uk|united kingdom|london|britain)\b/i },
  { code: 'SG', pattern: /\b(singapore|sg)\b/i },
  { code: 'CA', pattern: /\b(canada|toronto|vancouver)\b/i },
  { code: 'AU', pattern: /\b(australia|sydney|melbourne)\b/i },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function asRecord(value: unknown): RecordLike {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordLike)
    : {};
}

export function readString(record: RecordLike, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }

  return null;
}

export function readNumber(record: RecordLike, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return null;
}

function readStringArray(record: RecordLike, keys: string[]): string[] {
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value)) {
      const items = value
        .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
        .filter(Boolean);
      if (items.length > 0) {
        return items;
      }
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const items = value
        .split(/[,\s]+/)
        .map((entry) => entry.replace(/^#+/, '').trim())
        .filter(Boolean);
      if (items.length > 0) {
        return items;
      }
    }
  }

  return [];
}

function readNestedRecord(record: RecordLike, keys: string[]): RecordLike {
  for (const key of keys) {
    const value = record[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as RecordLike;
    }
  }

  return {};
}

function getAnalysisRecord(record: RecordLike): RecordLike {
  const nested = readNestedRecord(record, [
    'analysis',
    'analytics',
    'viralAnalytics',
    'derivedAnalytics',
    'insights',
    'meta',
  ]);

  if (Object.keys(nested).length > 0) {
    return nested;
  }

  return record;
}

function normalizeScore(value: number | null, fallback = 0): number {
  if (value === null || !Number.isFinite(value)) {
    return fallback;
  }

  if (Math.abs(value) <= 1) {
    return clamp(value, -1, 1);
  }

  return clamp(value / 100, -1, 1);
}

function getHoursSincePosted(postedAt: string | null): number | null {
  if (!postedAt) {
    return null;
  }

  const timestamp = Date.parse(postedAt);
  if (Number.isNaN(timestamp)) {
    return null;
  }

  return Math.max(1, (Date.now() - timestamp) / 3_600_000);
}

function extractHashtags(caption: string | null, record: RecordLike, analysis: RecordLike): string[] {
  const explicitTags = readStringArray(analysis, ['hashtags', 'tags', 'topHashtags']);
  if (explicitTags.length > 0) {
    return explicitTags.slice(0, 3).map((tag) => (tag.startsWith('#') ? tag : `#${tag}`));
  }

  const recordTags = readStringArray(record, ['hashtags', 'tags']);
  if (recordTags.length > 0) {
    return recordTags.slice(0, 3).map((tag) => (tag.startsWith('#') ? tag : `#${tag}`));
  }

  if (!caption) {
    return [];
  }

  return Array.from(new Set(caption.match(/#[\p{L}\p{N}_]+/gu) ?? [])).slice(0, 3);
}

function deriveSentiment(
  caption: string | null,
  engagementScore: number,
  explicitScore: number | null
): SentimentBreakdown {
  const source = (caption || '').toLowerCase();
  const positiveHits = POSITIVE_WORDS.filter((word) => source.includes(word)).length;
  const negativeHits = NEGATIVE_WORDS.filter((word) => source.includes(word)).length;
  const lexicalScore =
    positiveHits === 0 && negativeHits === 0
      ? 0
      : (positiveHits - negativeHits) / Math.max(positiveHits + negativeHits, 1);
  const engagementLift = clamp((engagementScore - 0.5) * 0.18, -0.12, 0.12);
  const score = clamp(
    explicitScore ?? lexicalScore + engagementLift,
    -1,
    1
  );

  const tone: SentimentTone = score >= 0.25 ? 'positive' : score <= -0.25 ? 'negative' : 'neutral';
  const label = tone === 'positive' ? 'Positive' : tone === 'negative' ? 'Negative' : 'Mixed';
  const positive = clamp(Math.round(42 + score * 32), 12, 82);
  const negative = clamp(Math.round(18 - score * 28), 8, 68);
  const neutral = Math.max(0, 100 - positive - negative);

  return {
    score,
    label,
    tone,
    positive,
    neutral,
    negative,
  };
}

function deriveVelocityLabel(velocity: VelocityTone): string {
  switch (velocity) {
    case 'green':
      return 'Accelerating';
    case 'yellow':
      return 'Stable';
    default:
      return 'Cooling';
  }
}

function deriveVelocity(postedAt: string | null, engagementValue: number, explicitValue: unknown): {
  tone: VelocityTone;
  score: number;
  label: string;
} {
  if (typeof explicitValue === 'string') {
    const normalized = explicitValue.toLowerCase();
    if (normalized.includes('green') || normalized.includes('fast') || normalized.includes('high')) {
      return { tone: 'green', score: 0.82, label: deriveVelocityLabel('green') };
    }

    if (normalized.includes('yellow') || normalized.includes('steady') || normalized.includes('medium')) {
      return { tone: 'yellow', score: 0.56, label: deriveVelocityLabel('yellow') };
    }

    return { tone: 'red', score: 0.24, label: deriveVelocityLabel('red') };
  }

  const explicitScore =
    typeof explicitValue === 'number' && Number.isFinite(explicitValue)
      ? explicitValue > 1
        ? explicitValue / 100
        : explicitValue
      : null;

  const hoursSincePosted = getHoursSincePosted(postedAt) ?? 24;
  const freshnessFactor = clamp(1 - hoursSincePosted / 120, 0.1, 1);
  const heuristicScore = clamp((engagementValue / 10000) * freshnessFactor, 0.08, 0.95);
  const score = clamp(explicitScore ?? heuristicScore, 0, 1);
  const tone: VelocityTone = score >= 0.66 ? 'green' : score >= 0.38 ? 'yellow' : 'red';

  return {
    tone,
    score,
    label: deriveVelocityLabel(tone),
  };
}

function deriveSoundGenre(
  caption: string | null,
  postType: string,
  isVideo: boolean,
  explicitValue: string | null
): string {
  if (explicitValue) {
    return explicitValue;
  }

  if (!isVideo) {
    return postType === 'photo' ? 'Visual-led' : 'Caption-led';
  }

  const source = (caption || '').toLowerCase();
  if (source.includes('remix') || source.includes('beat') || source.includes('dance')) {
    return 'Dance / remix';
  }

  if (source.includes('story') || source.includes('listen') || source.includes('voice')) {
    return 'Spoken word';
  }

  if (source.includes('trend') || source.includes('viral')) {
    return 'Trend audio';
  }

  return 'Original audio';
}

function deriveDnaBadge(caption: string | null, postType: string, explicitValue: string | null): string {
  if (explicitValue) {
    return explicitValue;
  }

  const source = (caption || '').toLowerCase();
  if (/\b(sale|offer|drop|buy|shop|launch)\b/.test(source)) {
    return 'Conversion';
  }

  if (/\b(how|why|learn|step|tip|guide)\b/.test(source)) {
    return 'Educator';
  }

  if (/\b(i |we |our |behind the scenes|story)\b/.test(source)) {
    return 'Personal';
  }

  if (postType === 'reel' || postType === 'video') {
    return 'Entertainer';
  }

  return 'Community';
}

function deriveHookBadge(caption: string | null, explicitValue: string | null): string {
  if (explicitValue) {
    return explicitValue;
  }

  const source = caption || '';
  if (/^\s*\d/.test(source)) {
    return 'List hook';
  }

  if (source.includes('?')) {
    return 'Question';
  }

  if (/^\s*(how|why|when)\b/i.test(source)) {
    return 'Explainer';
  }

  if (/\b(now|today|limited|only|last chance)\b/i.test(source)) {
    return 'Urgency';
  }

  if ((source.split(/\s+/).filter(Boolean)[0] || '').length <= 4) {
    return 'Pattern break';
  }

  return 'Narrative';
}

function toGeoSignal(code: string): GeoSignal | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  if (GEO_LABELS[normalized]) {
    return { code: normalized, ...GEO_LABELS[normalized] };
  }

  if (normalized.length === 2 && /^[A-Z]{2}$/.test(normalized)) {
    const emoji = String.fromCodePoint(
      normalized.charCodeAt(0) + 127397,
      normalized.charCodeAt(1) + 127397,
    );
    return { code: normalized, emoji, label: normalized };
  }

  return null;
}

function deriveGeoFlags(caption: string | null, record: RecordLike, analysis: RecordLike): GeoSignal[] {
  const explicitCodes = [
    ...readStringArray(analysis, ['geoFlags', 'geoCodes', 'countries', 'markets']),
    ...readStringArray(record, ['geoFlags', 'geoCodes', 'countries', 'markets']),
  ];

  const signals = explicitCodes
    .map((code) => toGeoSignal(code))
    .filter((value): value is GeoSignal => value !== null);

  if (signals.length > 0) {
    return signals.slice(0, 3);
  }

  const source = caption || '';
  const inferred = GEO_PATTERNS
    .filter(({ pattern }) => pattern.test(source))
    .map(({ code }) => toGeoSignal(code))
    .filter((value): value is GeoSignal => value !== null);

  if (inferred.length > 0) {
    return inferred.slice(0, 3);
  }

  const global = toGeoSignal('GLOBAL');
  return global ? [global] : [];
}

function deriveHashtagSignal(
  tags: string[],
  viralScore: number,
  engagementValue: number,
  explicitValue: string | null
): HashtagSignal {
  let trend: HashtagTrend = 'steady';

  if (explicitValue) {
    const normalized = explicitValue.toLowerCase();
    if (normalized.includes('rocket') || normalized.includes('surging') || normalized.includes('hot')) {
      trend = 'surging';
    } else if (normalized.includes('cool') || normalized.includes('down') || normalized.includes('drop')) {
      trend = 'cooling';
    }
  } else if (viralScore >= 50 || engagementValue >= 12000) {
    trend = 'surging';
  } else if (viralScore < 12 && engagementValue < 2000) {
    trend = 'cooling';
  }

  const label = trend === 'surging' ? 'Surging' : trend === 'cooling' ? 'Cooling' : 'Steady';
  const icon = trend === 'surging' ? '🚀' : trend === 'cooling' ? '📉' : '⚡';

  return {
    icon,
    trend,
    label,
    tags: tags.slice(0, 3),
  };
}

function deriveTiming(postedAt: string | null, explicitValue: string | null): TimingSignal {
  if (explicitValue) {
    return {
      label: explicitValue,
      window: explicitValue,
    };
  }

  const timestamp = postedAt ? Date.parse(postedAt) : Number.NaN;
  if (Number.isNaN(timestamp)) {
    return {
      label: 'Unknown window',
      window: 'Timing unavailable',
    };
  }

  const hour = new Date(timestamp).getHours();
  if (hour < 6) {
    return { label: 'Night owl', window: '12 AM-6 AM' };
  }

  if (hour < 11) {
    return { label: 'Morning spark', window: '6 AM-11 AM' };
  }

  if (hour < 15) {
    return { label: 'Lunch scroll', window: '11 AM-3 PM' };
  }

  if (hour < 19) {
    return { label: 'Commute peak', window: '3 PM-7 PM' };
  }

  return { label: 'Prime night', window: '7 PM-12 AM' };
}

function deriveHalfLifeHours(
  explicitValue: number | null,
  velocityScore: number,
  viralScore: number,
  sharesCount: number
): number {
  if (explicitValue !== null && Number.isFinite(explicitValue)) {
    return explicitValue;
  }

  const base = 10 + velocityScore * 22 + clamp(viralScore, 0, 100) * 0.18 + clamp(sharesCount, 0, 5000) * 0.004;
  return Math.round(clamp(base, 6, 72));
}

const ORGANIC_VIRAL_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');

/** Resolve relative API paths to absolute URLs */
function resolveApiUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/api/')) return `${ORGANIC_VIRAL_API_BASE}${url}`;
  return url;
}

export function normalizeOrganicViralPost(payload: unknown): NormalizedPost {
  const record = asRecord(payload);
  const analysis = getAnalysisRecord(record);
  const postType = (readString(record, ['postType', 'post_type', 'type']) || 'post').toLowerCase();
  const caption = readString(record, ['caption', 'content', 'description', 'message', 'title']);
  const videoUrl =
    readString(record, [
      'videoUrl',
      'video_url',
      'streamUrl',
      'stream_url',
      'mediaUrl',
      'media_url',
      'sourceUrl',
      'source_url',
      'r2VideoUrl',
      'r2_video_url',
    ]) ?? null;
  const downloadUrl =
    readString(record, ['r2VideoUrl', 'r2_video_url', 'downloadUrl', 'download_url']) ?? null;
  const thumbnailUrl =
    readString(record, [
      'thumbnailUrl',
      'thumbnail_url',
      'previewImageUrl',
      'preview_image_url',
      'coverUrl',
      'cover_url',
      'imageUrl',
      'image_url',
      'attachmentUrl',
      'attachment_url',
    ]) ?? null;
  const status =
    readString(record, [
      'enrichmentStatus',
      'enrichment_status',
      'processingStatus',
      'processing_status',
      'status',
    ]) || (thumbnailUrl || videoUrl ? 'enriched' : 'captured');
  const likesCount = readNumber(record, ['likesCount', 'likes_count', 'likes']) ?? 0;
  const commentsCount = readNumber(record, ['commentsCount', 'comments_count', 'comments']) ?? 0;
  const sharesCount = readNumber(record, ['sharesCount', 'shares_count', 'shares']) ?? 0;
  const viralScore = readNumber(record, ['viralScore', 'viral_score']) ?? 0;
  const postedAt = readString(record, [
    'postedAt',
    'posted_at',
    'publishedAt',
    'published_at',
    'createdAt',
    'created_at',
  ]);
  const isVideo = postType === 'reel' || postType === 'video' || Boolean(videoUrl) || Boolean(downloadUrl);
  const engagementValue = likesCount + commentsCount * 4 + sharesCount * 6;
  const engagementScore = clamp(engagementValue / 12000, 0, 1);
  const velocity = deriveVelocity(
    postedAt,
    engagementValue,
    readString(analysis, ['velocity', 'velocityBand', 'velocityLabel']) ??
      readNumber(analysis, ['velocityScore', 'velocity_score', 'engagementVelocity'])
  );
  const tags = extractHashtags(caption, record, analysis);
  const sentiment = deriveSentiment(
    caption,
    engagementScore,
    normalizeScore(readNumber(analysis, ['sentimentScore', 'sentiment_score', 'sentiment']), 0)
  );

  return {
    id: String(record.id ?? record.postId ?? record.post_id ?? ''),
    pageId: readString(record, ['pageId', 'page_id']),
    caption,
    postType,
    likesCount,
    commentsCount,
    sharesCount,
    viralScore,
    postedAt,
    thumbnailUrl: resolveApiUrl(thumbnailUrl),
    postUrl:
      readString(record, [
        'postUrl',
        'post_url',
        'permalinkUrl',
        'permalink_url',
        'facebookUrl',
        'facebook_url',
        'url',
      ]) ?? null,
    videoUrl: resolveApiUrl(videoUrl),
    downloadUrl: resolveApiUrl(downloadUrl),
    status,
    isVideo,
    analysis: {
      dnaBadge: deriveDnaBadge(caption, postType, readString(analysis, ['dnaBadge', 'dna', 'creativeDna', 'contentDna'])),
      velocity: velocity.tone,
      velocityLabel: velocity.label,
      velocityScore: velocity.score,
      mirrorsCount:
        readNumber(analysis, ['mirrorsCount', 'mirrorCount', 'remixCount', 'remixesCount', 'cloneCount']) ??
        Math.round(clamp(sharesCount / 30 + commentsCount / 90, 0, 99)),
      soundGenre: deriveSoundGenre(
        caption,
        postType,
        isVideo,
        readString(analysis, ['soundGenre', 'audioGenre', 'genre', 'musicGenre'])
      ),
      halfLifeHours: deriveHalfLifeHours(
        readNumber(analysis, ['halfLifeHours', 'half_life_hours', 'tHalfHours', 't_half_hours', 'halfLife']),
        velocity.score,
        viralScore,
        sharesCount
      ),
      sentiment,
      hookBadge: deriveHookBadge(caption, readString(analysis, ['hookBadge', 'hookType', 'hook', 'openingPattern'])),
      geoFlags: deriveGeoFlags(caption, record, analysis),
      hashtags: deriveHashtagSignal(
        tags,
        viralScore,
        engagementValue,
        readString(analysis, ['hashtagTrend', 'hashtagMomentum', 'hashtagVelocity'])
      ),
      timing: deriveTiming(
        postedAt,
        readString(analysis, ['timingWindow', 'timing', 'publishWindow', 'bestWindow'])
      ),
    },
  };
}
