import type { NeonQueryFunction } from '@neondatabase/serverless';

type DbRow = Record<string, unknown>;
type JsonObject = Record<string, unknown>;

function toNullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function toNullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function toNumber(value: unknown): number {
  return Number(value ?? 0);
}

function toBoolean(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function toJsonObject(value: unknown): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return value as JsonObject;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((entry) => String(entry));
}

async function getRecordById<T>(
  sql: NeonQueryFunction<false, false>,
  tableName: string,
  id: number,
  mapRow: (row: DbRow) => T
): Promise<T | null> {
  const rows = await sql(`SELECT * FROM ${tableName} WHERE id = $1 LIMIT 1`, [id]);
  const row = rows[0];
  return row ? mapRow(row as DbRow) : null;
}

async function listRecordsByPostId<T>(
  sql: NeonQueryFunction<false, false>,
  tableName: string,
  postId: number,
  orderBy: string,
  mapRow: (row: DbRow) => T
): Promise<T[]> {
  const rows = await sql(
    `SELECT * FROM ${tableName} WHERE post_id = $1 ORDER BY ${orderBy}`,
    [postId]
  );

  return rows.map((row) => mapRow(row as DbRow));
}

export interface ViralDNARecord {
  id: number;
  postId: number;
  primaryEmotion: string | null;
  hookStyle: string | null;
  payoffStyle: string | null;
  storyArc: string | null;
  ctaStyle: string | null;
  noveltyScore: number | null;
  retentionScore: number | null;
  metadata: JsonObject;
  createdAt: string;
  updatedAt: string;
}

export interface InsertViralDNAInput {
  postId: number;
  primaryEmotion?: string | null;
  hookStyle?: string | null;
  payoffStyle?: string | null;
  storyArc?: string | null;
  ctaStyle?: string | null;
  noveltyScore?: number | null;
  retentionScore?: number | null;
  metadata?: JsonObject;
}

function mapViralDNA(row: DbRow): ViralDNARecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    primaryEmotion: toNullableString(row['primary_emotion']),
    hookStyle: toNullableString(row['hook_style']),
    payoffStyle: toNullableString(row['payoff_style']),
    storyArc: toNullableString(row['story_arc']),
    ctaStyle: toNullableString(row['cta_style']),
    noveltyScore: toNullableNumber(row['novelty_score']),
    retentionScore: toNullableNumber(row['retention_score']),
    metadata: toJsonObject(row['metadata']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

export async function insertViralDNA(
  sql: NeonQueryFunction<false, false>,
  input: InsertViralDNAInput
): Promise<ViralDNARecord> {
  const rows = await sql`
    INSERT INTO viral_dna (
      post_id, primary_emotion, hook_style, payoff_style, story_arc,
      cta_style, novelty_score, retention_score, metadata
    )
    VALUES (
      ${input.postId}, ${input.primaryEmotion ?? null}, ${input.hookStyle ?? null},
      ${input.payoffStyle ?? null}, ${input.storyArc ?? null}, ${input.ctaStyle ?? null},
      ${input.noveltyScore ?? null}, ${input.retentionScore ?? null},
      ${JSON.stringify(input.metadata ?? {})}
    )
    RETURNING *
  `;

  return mapViralDNA(rows[0] as DbRow);
}

export function getViralDNAById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<ViralDNARecord | null> {
  return getRecordById(sql, 'viral_dna', id, mapViralDNA);
}

export function listViralDNAByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<ViralDNARecord[]> {
  return listRecordsByPostId(sql, 'viral_dna', postId, 'created_at DESC, id DESC', mapViralDNA);
}

export interface VelocitySnapshotRecord {
  id: number;
  postId: number;
  snapshotAt: string;
  minutesSincePublish: number | null;
  viewsCount: number | null;
  likesCount: number | null;
  commentsCount: number | null;
  sharesCount: number | null;
  savesCount: number | null;
  velocityScore: number | null;
  createdAt: string;
}

export interface InsertVelocitySnapshotInput {
  postId: number;
  snapshotAt?: string;
  minutesSincePublish?: number | null;
  viewsCount?: number | null;
  likesCount?: number | null;
  commentsCount?: number | null;
  sharesCount?: number | null;
  savesCount?: number | null;
  velocityScore?: number | null;
}

function mapVelocitySnapshot(row: DbRow): VelocitySnapshotRecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    snapshotAt: String(row['snapshot_at']),
    minutesSincePublish: toNullableNumber(row['minutes_since_publish']),
    viewsCount: toNullableNumber(row['views_count']),
    likesCount: toNullableNumber(row['likes_count']),
    commentsCount: toNullableNumber(row['comments_count']),
    sharesCount: toNullableNumber(row['shares_count']),
    savesCount: toNullableNumber(row['saves_count']),
    velocityScore: toNullableNumber(row['velocity_score']),
    createdAt: String(row['created_at']),
  };
}

export async function insertVelocitySnapshot(
  sql: NeonQueryFunction<false, false>,
  input: InsertVelocitySnapshotInput
): Promise<VelocitySnapshotRecord> {
  const rows = await sql`
    INSERT INTO velocity_snapshots (
      post_id, snapshot_at, minutes_since_publish, views_count, likes_count,
      comments_count, shares_count, saves_count, velocity_score
    )
    VALUES (
      ${input.postId}, ${input.snapshotAt ?? new Date().toISOString()},
      ${input.minutesSincePublish ?? null}, ${input.viewsCount ?? null},
      ${input.likesCount ?? null}, ${input.commentsCount ?? null},
      ${input.sharesCount ?? null}, ${input.savesCount ?? null},
      ${input.velocityScore ?? null}
    )
    RETURNING *
  `;

  return mapVelocitySnapshot(rows[0] as DbRow);
}

export function getVelocitySnapshotById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<VelocitySnapshotRecord | null> {
  return getRecordById(sql, 'velocity_snapshots', id, mapVelocitySnapshot);
}

export function listVelocitySnapshotsByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<VelocitySnapshotRecord[]> {
  return listRecordsByPostId(
    sql,
    'velocity_snapshots',
    postId,
    'snapshot_at DESC, id DESC',
    mapVelocitySnapshot
  );
}

export interface SoundGenomeRecord {
  id: number;
  postId: number;
  soundName: string | null;
  soundCreator: string | null;
  soundUrl: string | null;
  soundType: string | null;
  bpm: number | null;
  durationSec: number | null;
  isOriginalAudio: boolean;
  usageCount: number | null;
  metadata: JsonObject;
  createdAt: string;
  updatedAt: string;
}

export interface InsertSoundGenomeInput {
  postId: number;
  soundName?: string | null;
  soundCreator?: string | null;
  soundUrl?: string | null;
  soundType?: string | null;
  bpm?: number | null;
  durationSec?: number | null;
  isOriginalAudio?: boolean;
  usageCount?: number | null;
  metadata?: JsonObject;
}

function mapSoundGenome(row: DbRow): SoundGenomeRecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    soundName: toNullableString(row['sound_name']),
    soundCreator: toNullableString(row['sound_creator']),
    soundUrl: toNullableString(row['sound_url']),
    soundType: toNullableString(row['sound_type']),
    bpm: toNullableNumber(row['bpm']),
    durationSec: toNullableNumber(row['duration_sec']),
    isOriginalAudio: toBoolean(row['is_original_audio']),
    usageCount: toNullableNumber(row['usage_count']),
    metadata: toJsonObject(row['metadata']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

export async function insertSoundGenome(
  sql: NeonQueryFunction<false, false>,
  input: InsertSoundGenomeInput
): Promise<SoundGenomeRecord> {
  const rows = await sql`
    INSERT INTO sound_genome (
      post_id, sound_name, sound_creator, sound_url, sound_type,
      bpm, duration_sec, is_original_audio, usage_count, metadata
    )
    VALUES (
      ${input.postId}, ${input.soundName ?? null}, ${input.soundCreator ?? null},
      ${input.soundUrl ?? null}, ${input.soundType ?? null}, ${input.bpm ?? null},
      ${input.durationSec ?? null}, ${input.isOriginalAudio ?? false},
      ${input.usageCount ?? null}, ${JSON.stringify(input.metadata ?? {})}
    )
    RETURNING *
  `;

  return mapSoundGenome(rows[0] as DbRow);
}

export function getSoundGenomeById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<SoundGenomeRecord | null> {
  return getRecordById(sql, 'sound_genome', id, mapSoundGenome);
}

export function listSoundGenomeByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<SoundGenomeRecord[]> {
  return listRecordsByPostId(sql, 'sound_genome', postId, 'created_at DESC, id DESC', mapSoundGenome);
}

export interface EngagementSnapshotRecord {
  id: number;
  postId: number;
  snapshotAt: string;
  reactionsCount: number | null;
  commentsCount: number | null;
  sharesCount: number | null;
  savesCount: number | null;
  viewsCount: number | null;
  engagementRate: number | null;
  createdAt: string;
}

export interface InsertEngagementSnapshotInput {
  postId: number;
  snapshotAt?: string;
  reactionsCount?: number | null;
  commentsCount?: number | null;
  sharesCount?: number | null;
  savesCount?: number | null;
  viewsCount?: number | null;
  engagementRate?: number | null;
}

function mapEngagementSnapshot(row: DbRow): EngagementSnapshotRecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    snapshotAt: String(row['snapshot_at']),
    reactionsCount: toNullableNumber(row['reactions_count']),
    commentsCount: toNullableNumber(row['comments_count']),
    sharesCount: toNullableNumber(row['shares_count']),
    savesCount: toNullableNumber(row['saves_count']),
    viewsCount: toNullableNumber(row['views_count']),
    engagementRate: toNullableNumber(row['engagement_rate']),
    createdAt: String(row['created_at']),
  };
}

export async function insertEngagementSnapshot(
  sql: NeonQueryFunction<false, false>,
  input: InsertEngagementSnapshotInput
): Promise<EngagementSnapshotRecord> {
  const rows = await sql`
    INSERT INTO engagement_snapshots (
      post_id, snapshot_at, reactions_count, comments_count, shares_count,
      saves_count, views_count, engagement_rate
    )
    VALUES (
      ${input.postId}, ${input.snapshotAt ?? new Date().toISOString()},
      ${input.reactionsCount ?? null}, ${input.commentsCount ?? null},
      ${input.sharesCount ?? null}, ${input.savesCount ?? null},
      ${input.viewsCount ?? null}, ${input.engagementRate ?? null}
    )
    RETURNING *
  `;

  return mapEngagementSnapshot(rows[0] as DbRow);
}

export function getEngagementSnapshotById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<EngagementSnapshotRecord | null> {
  return getRecordById(sql, 'engagement_snapshots', id, mapEngagementSnapshot);
}

export function listEngagementSnapshotsByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<EngagementSnapshotRecord[]> {
  return listRecordsByPostId(
    sql,
    'engagement_snapshots',
    postId,
    'snapshot_at DESC, id DESC',
    mapEngagementSnapshot
  );
}

export interface CommentSentimentRecord {
  id: number;
  postId: number;
  positiveRatio: number | null;
  neutralRatio: number | null;
  negativeRatio: number | null;
  sentimentScore: number | null;
  sampleSize: number | null;
  topPositiveThemes: string[];
  topNegativeThemes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface InsertCommentSentimentInput {
  postId: number;
  positiveRatio?: number | null;
  neutralRatio?: number | null;
  negativeRatio?: number | null;
  sentimentScore?: number | null;
  sampleSize?: number | null;
  topPositiveThemes?: string[];
  topNegativeThemes?: string[];
}

function mapCommentSentiment(row: DbRow): CommentSentimentRecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    positiveRatio: toNullableNumber(row['positive_ratio']),
    neutralRatio: toNullableNumber(row['neutral_ratio']),
    negativeRatio: toNullableNumber(row['negative_ratio']),
    sentimentScore: toNullableNumber(row['sentiment_score']),
    sampleSize: toNullableNumber(row['sample_size']),
    topPositiveThemes: toStringArray(row['top_positive_themes']),
    topNegativeThemes: toStringArray(row['top_negative_themes']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

export async function insertCommentSentiment(
  sql: NeonQueryFunction<false, false>,
  input: InsertCommentSentimentInput
): Promise<CommentSentimentRecord> {
  const rows = await sql`
    INSERT INTO comment_sentiment (
      post_id, positive_ratio, neutral_ratio, negative_ratio,
      sentiment_score, sample_size, top_positive_themes, top_negative_themes
    )
    VALUES (
      ${input.postId}, ${input.positiveRatio ?? null}, ${input.neutralRatio ?? null},
      ${input.negativeRatio ?? null}, ${input.sentimentScore ?? null},
      ${input.sampleSize ?? null}, ${JSON.stringify(input.topPositiveThemes ?? [])},
      ${JSON.stringify(input.topNegativeThemes ?? [])}
    )
    RETURNING *
  `;

  return mapCommentSentiment(rows[0] as DbRow);
}

export function getCommentSentimentById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<CommentSentimentRecord | null> {
  return getRecordById(sql, 'comment_sentiment', id, mapCommentSentiment);
}

export function listCommentSentimentByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<CommentSentimentRecord[]> {
  return listRecordsByPostId(
    sql,
    'comment_sentiment',
    postId,
    'created_at DESC, id DESC',
    mapCommentSentiment
  );
}

export interface HookPatternRecord {
  id: number;
  postId: number;
  patternType: string | null;
  hookText: string | null;
  hookStartMs: number | null;
  hookDurationMs: number | null;
  visualDevice: string | null;
  strengthScore: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface InsertHookPatternInput {
  postId: number;
  patternType?: string | null;
  hookText?: string | null;
  hookStartMs?: number | null;
  hookDurationMs?: number | null;
  visualDevice?: string | null;
  strengthScore?: number | null;
}

function mapHookPattern(row: DbRow): HookPatternRecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    patternType: toNullableString(row['pattern_type']),
    hookText: toNullableString(row['hook_text']),
    hookStartMs: toNullableNumber(row['hook_start_ms']),
    hookDurationMs: toNullableNumber(row['hook_duration_ms']),
    visualDevice: toNullableString(row['visual_device']),
    strengthScore: toNullableNumber(row['strength_score']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

export async function insertHookPattern(
  sql: NeonQueryFunction<false, false>,
  input: InsertHookPatternInput
): Promise<HookPatternRecord> {
  const rows = await sql`
    INSERT INTO hook_patterns (
      post_id, pattern_type, hook_text, hook_start_ms,
      hook_duration_ms, visual_device, strength_score
    )
    VALUES (
      ${input.postId}, ${input.patternType ?? null}, ${input.hookText ?? null},
      ${input.hookStartMs ?? null}, ${input.hookDurationMs ?? null},
      ${input.visualDevice ?? null}, ${input.strengthScore ?? null}
    )
    RETURNING *
  `;

  return mapHookPattern(rows[0] as DbRow);
}

export function getHookPatternById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<HookPatternRecord | null> {
  return getRecordById(sql, 'hook_patterns', id, mapHookPattern);
}

export function listHookPatternsByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<HookPatternRecord[]> {
  return listRecordsByPostId(
    sql,
    'hook_patterns',
    postId,
    'hook_start_ms ASC NULLS LAST, id ASC',
    mapHookPattern
  );
}

export interface GeoArbitrageRecord {
  id: number;
  postId: number;
  regionCode: string | null;
  regionName: string | null;
  languageCode: string | null;
  engagementLift: number | null;
  cpmEfficiency: number | null;
  demandIndex: number | null;
  audienceFit: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface InsertGeoArbitrageInput {
  postId: number;
  regionCode?: string | null;
  regionName?: string | null;
  languageCode?: string | null;
  engagementLift?: number | null;
  cpmEfficiency?: number | null;
  demandIndex?: number | null;
  audienceFit?: number | null;
}

function mapGeoArbitrage(row: DbRow): GeoArbitrageRecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    regionCode: toNullableString(row['region_code']),
    regionName: toNullableString(row['region_name']),
    languageCode: toNullableString(row['language_code']),
    engagementLift: toNullableNumber(row['engagement_lift']),
    cpmEfficiency: toNullableNumber(row['cpm_efficiency']),
    demandIndex: toNullableNumber(row['demand_index']),
    audienceFit: toNullableNumber(row['audience_fit']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

export async function insertGeoArbitrage(
  sql: NeonQueryFunction<false, false>,
  input: InsertGeoArbitrageInput
): Promise<GeoArbitrageRecord> {
  const rows = await sql`
    INSERT INTO geo_arbitrage (
      post_id, region_code, region_name, language_code,
      engagement_lift, cpm_efficiency, demand_index, audience_fit
    )
    VALUES (
      ${input.postId}, ${input.regionCode ?? null}, ${input.regionName ?? null},
      ${input.languageCode ?? null}, ${input.engagementLift ?? null},
      ${input.cpmEfficiency ?? null}, ${input.demandIndex ?? null},
      ${input.audienceFit ?? null}
    )
    RETURNING *
  `;

  return mapGeoArbitrage(rows[0] as DbRow);
}

export function getGeoArbitrageById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<GeoArbitrageRecord | null> {
  return getRecordById(sql, 'geo_arbitrage', id, mapGeoArbitrage);
}

export function listGeoArbitrageByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<GeoArbitrageRecord[]> {
  return listRecordsByPostId(
    sql,
    'geo_arbitrage',
    postId,
    'engagement_lift DESC NULLS LAST, id DESC',
    mapGeoArbitrage
  );
}

export interface HashtagVelocityRecord {
  id: number;
  postId: number;
  hashtag: string;
  snapshotAt: string;
  usageCount: number | null;
  viewsCount: number | null;
  rankPosition: number | null;
  velocityScore: number | null;
  createdAt: string;
}

export interface InsertHashtagVelocityInput {
  postId: number;
  hashtag: string;
  snapshotAt?: string;
  usageCount?: number | null;
  viewsCount?: number | null;
  rankPosition?: number | null;
  velocityScore?: number | null;
}

function mapHashtagVelocity(row: DbRow): HashtagVelocityRecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    hashtag: String(row['hashtag']),
    snapshotAt: String(row['snapshot_at']),
    usageCount: toNullableNumber(row['usage_count']),
    viewsCount: toNullableNumber(row['views_count']),
    rankPosition: toNullableNumber(row['rank_position']),
    velocityScore: toNullableNumber(row['velocity_score']),
    createdAt: String(row['created_at']),
  };
}

export async function insertHashtagVelocity(
  sql: NeonQueryFunction<false, false>,
  input: InsertHashtagVelocityInput
): Promise<HashtagVelocityRecord> {
  const rows = await sql`
    INSERT INTO hashtag_velocity (
      post_id, hashtag, snapshot_at, usage_count,
      views_count, rank_position, velocity_score
    )
    VALUES (
      ${input.postId}, ${input.hashtag}, ${input.snapshotAt ?? new Date().toISOString()},
      ${input.usageCount ?? null}, ${input.viewsCount ?? null},
      ${input.rankPosition ?? null}, ${input.velocityScore ?? null}
    )
    RETURNING *
  `;

  return mapHashtagVelocity(rows[0] as DbRow);
}

export function getHashtagVelocityById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<HashtagVelocityRecord | null> {
  return getRecordById(sql, 'hashtag_velocity', id, mapHashtagVelocity);
}

export function listHashtagVelocityByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<HashtagVelocityRecord[]> {
  return listRecordsByPostId(
    sql,
    'hashtag_velocity',
    postId,
    'snapshot_at DESC, velocity_score DESC NULLS LAST, id DESC',
    mapHashtagVelocity
  );
}

export interface AlgoTimingRecord {
  id: number;
  postId: number;
  publishedAtLocal: string | null;
  timezone: string | null;
  dayOfWeek: number | null;
  localHour: number | null;
  timingBucket: string | null;
  earlyVelocityScore: number | null;
  saturationScore: number | null;
  recommendation: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InsertAlgoTimingInput {
  postId: number;
  publishedAtLocal?: string | null;
  timezone?: string | null;
  dayOfWeek?: number | null;
  localHour?: number | null;
  timingBucket?: string | null;
  earlyVelocityScore?: number | null;
  saturationScore?: number | null;
  recommendation?: string | null;
}

function mapAlgoTiming(row: DbRow): AlgoTimingRecord {
  return {
    id: toNumber(row['id']),
    postId: toNumber(row['post_id']),
    publishedAtLocal: toNullableString(row['published_at_local']),
    timezone: toNullableString(row['timezone']),
    dayOfWeek: toNullableNumber(row['day_of_week']),
    localHour: toNullableNumber(row['local_hour']),
    timingBucket: toNullableString(row['timing_bucket']),
    earlyVelocityScore: toNullableNumber(row['early_velocity_score']),
    saturationScore: toNullableNumber(row['saturation_score']),
    recommendation: toNullableString(row['recommendation']),
    createdAt: String(row['created_at']),
    updatedAt: String(row['updated_at']),
  };
}

export async function insertAlgoTiming(
  sql: NeonQueryFunction<false, false>,
  input: InsertAlgoTimingInput
): Promise<AlgoTimingRecord> {
  const rows = await sql`
    INSERT INTO algo_timing (
      post_id, published_at_local, timezone, day_of_week,
      local_hour, timing_bucket, early_velocity_score,
      saturation_score, recommendation
    )
    VALUES (
      ${input.postId}, ${input.publishedAtLocal ?? null}, ${input.timezone ?? null},
      ${input.dayOfWeek ?? null}, ${input.localHour ?? null},
      ${input.timingBucket ?? null}, ${input.earlyVelocityScore ?? null},
      ${input.saturationScore ?? null}, ${input.recommendation ?? null}
    )
    RETURNING *
  `;

  return mapAlgoTiming(rows[0] as DbRow);
}

export function getAlgoTimingById(
  sql: NeonQueryFunction<false, false>,
  id: number
): Promise<AlgoTimingRecord | null> {
  return getRecordById(sql, 'algo_timing', id, mapAlgoTiming);
}

export function listAlgoTimingByPostId(
  sql: NeonQueryFunction<false, false>,
  postId: number
): Promise<AlgoTimingRecord[]> {
  return listRecordsByPostId(sql, 'algo_timing', postId, 'created_at DESC, id DESC', mapAlgoTiming);
}
