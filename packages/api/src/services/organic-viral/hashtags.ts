import type { NeonQueryFunction } from '@neondatabase/serverless';
import type {
  FBOrganicPost,
  HashtagVelocityMetric,
  HashtagVelocityTrend,
  OrganicViralPostHashtag,
} from '@synthetica/shared';

interface HashtagSourceRow {
  caption: string | null;
  likesCount: number;
  postedAt: string | null;
}

interface HashtagAccumulator {
  totalPosts: number;
  totalLikes: number;
  posts24h: number;
  likes24h: number;
  postsPrev24h: number;
  likesPrev24h: number;
}

interface StoredHashtagSnapshot {
  hashtag: string;
  totalPosts: number;
  totalLikes: number;
  posts24h: number;
  likes24h: number;
  velocity: number;
  delta24h: number;
  trend: HashtagVelocityTrend;
  snapshotAt: string;
}

const HASHTAG_REGEX = /(^|[^A-Za-z0-9_])#([A-Za-z0-9_][A-Za-z0-9_-]{0,63})/g;
const SNAPSHOT_MAX_AGE_HOURS = 18;

function toNumber(value: unknown): number {
  return Number(value ?? 0);
}

function toNullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function normalizeHashtag(value: string): string {
  const trimmed = value.trim().replace(/^#+/, '');
  return trimmed ? `#${trimmed.toLowerCase()}` : '';
}

function getTimeValue(value: string | null): number | null {
  if (!value) {
    return null;
  }

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

export function extractHashtags(caption: string | null): string[] {
  if (!caption) {
    return [];
  }

  HASHTAG_REGEX.lastIndex = 0;
  const hashtags = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = HASHTAG_REGEX.exec(caption)) !== null) {
    const normalized = normalizeHashtag(match[2] ?? '');
    if (normalized) {
      hashtags.add(normalized);
    }
  }

  return Array.from(hashtags);
}

export function classifyHashtagTrend(
  velocity: number,
  baselineVelocity: number | null
): HashtagVelocityTrend {
  if (baselineVelocity === null) {
    return velocity > 0 ? 'rising' : 'peaked';
  }

  const delta = velocity - baselineVelocity;
  const baseline = Math.max(Math.abs(baselineVelocity), 1);
  const ratio = delta / baseline;

  if (delta > 0 && ratio >= 0.2) {
    return 'rising';
  }

  if (delta < 0 && ratio <= -0.2) {
    return 'dying';
  }

  return 'peaked';
}

function mapStoredSnapshot(row: Record<string, unknown>): StoredHashtagSnapshot {
  return {
    hashtag: String(row['hashtag']),
    totalPosts: toNumber(row['total_posts']),
    totalLikes: toNumber(row['total_likes']),
    posts24h: toNumber(row['posts_24h']),
    likes24h: toNumber(row['likes_24h']),
    velocity: Number(row['velocity'] ?? 0),
    delta24h: Number(row['delta_24h'] ?? 0),
    trend: String(row['trend'] ?? 'peaked') as HashtagVelocityTrend,
    snapshotAt: String(row['snapshot_at']),
  };
}

function toVelocity(posts: number, likes: number): number {
  return posts > 0 ? likes / posts : 0;
}

function buildHashtagMetrics(
  orgId: string,
  posts: HashtagSourceRow[],
  snapshotAt: Date,
  baselineVelocityByHashtag: Map<string, number>
): HashtagVelocityMetric[] {
  const currentWindowStart = snapshotAt.getTime() - 24 * 60 * 60 * 1000;
  const previousWindowStart = snapshotAt.getTime() - 48 * 60 * 60 * 1000;
  const byHashtag = new Map<string, HashtagAccumulator>();

  for (const post of posts) {
    const hashtags = extractHashtags(post.caption);
    if (hashtags.length === 0) {
      continue;
    }

    const postedAt = getTimeValue(post.postedAt);

    for (const hashtag of hashtags) {
      const current = byHashtag.get(hashtag) ?? {
        totalPosts: 0,
        totalLikes: 0,
        posts24h: 0,
        likes24h: 0,
        postsPrev24h: 0,
        likesPrev24h: 0,
      };

      current.totalPosts += 1;
      current.totalLikes += post.likesCount;

      if (postedAt !== null && postedAt >= currentWindowStart) {
        current.posts24h += 1;
        current.likes24h += post.likesCount;
      } else if (postedAt !== null && postedAt >= previousWindowStart) {
        current.postsPrev24h += 1;
        current.likesPrev24h += post.likesCount;
      }

      byHashtag.set(hashtag, current);
    }
  }

  return Array.from(byHashtag.entries())
    .map(([hashtag, values]) => {
      const velocity = toVelocity(values.posts24h, values.likes24h);
      const fallbackBaseline = toVelocity(values.postsPrev24h, values.likesPrev24h);
      const baselineVelocity = baselineVelocityByHashtag.has(hashtag)
        ? baselineVelocityByHashtag.get(hashtag) ?? null
        : fallbackBaseline > 0
          ? fallbackBaseline
          : null;
      const delta24h = velocity - (baselineVelocity ?? 0);
      const trend = classifyHashtagTrend(velocity, baselineVelocity);

      return {
        orgId,
        hashtag,
        totalPosts: values.totalPosts,
        totalLikes: values.totalLikes,
        posts24h: values.posts24h,
        likes24h: values.likes24h,
        velocity,
        delta24h,
        trend,
        snapshotAt: snapshotAt.toISOString(),
      } satisfies HashtagVelocityMetric;
    })
    .sort((left, right) => (
      right.velocity - left.velocity ||
      right.totalLikes - left.totalLikes ||
      right.totalPosts - left.totalPosts ||
      left.hashtag.localeCompare(right.hashtag)
    ));
}

async function getHashtagSourceRows(
  sql: NeonQueryFunction<false, false>,
  orgId: string
): Promise<HashtagSourceRow[]> {
  const rows = await sql`
    SELECT caption, likes_count, posted_at
    FROM fb_organic_posts
    WHERE org_id = ${orgId}
      AND caption IS NOT NULL
  `;

  return rows.map((row) => ({
    caption: toNullableString(row['caption']),
    likesCount: toNumber(row['likes_count']),
    postedAt: toNullableString(row['posted_at']),
  }));
}

async function getBaselineVelocityByHashtag(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  snapshotAt: Date
): Promise<Map<string, number>> {
  const cutoff = new Date(snapshotAt.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const rows = await sql`
    SELECT DISTINCT ON (hashtag) hashtag, velocity
    FROM hashtag_velocity
    WHERE org_id = ${orgId}
      AND snapshot_at <= ${cutoff}
    ORDER BY hashtag, snapshot_at DESC
  `;

  return new Map(
    rows.map((row) => [String(row['hashtag']), Number(row['velocity'] ?? 0)] as const)
  );
}

export async function createHashtagVelocitySnapshot(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  snapshotAt: Date = new Date()
): Promise<HashtagVelocityMetric[]> {
  const [posts, baselineVelocityByHashtag] = await Promise.all([
    getHashtagSourceRows(sql, orgId),
    getBaselineVelocityByHashtag(sql, orgId, snapshotAt),
  ]);
  const metrics = buildHashtagMetrics(orgId, posts, snapshotAt, baselineVelocityByHashtag);

  for (const metric of metrics) {
    await sql`
      INSERT INTO hashtag_velocity (
        org_id,
        hashtag,
        total_posts,
        total_likes,
        posts_24h,
        likes_24h,
        velocity,
        delta_24h,
        trend,
        snapshot_at
      )
      VALUES (
        ${metric.orgId},
        ${metric.hashtag},
        ${metric.totalPosts},
        ${metric.totalLikes},
        ${metric.posts24h},
        ${metric.likes24h},
        ${metric.velocity},
        ${metric.delta24h},
        ${metric.trend},
        ${metric.snapshotAt}
      )
    `;
  }

  return metrics;
}

export async function getLatestHashtagVelocity(
  sql: NeonQueryFunction<false, false>,
  orgId: string
): Promise<HashtagVelocityMetric[]> {
  const rows = await sql`
    SELECT DISTINCT ON (hashtag)
      org_id,
      hashtag,
      total_posts,
      total_likes,
      posts_24h,
      likes_24h,
      velocity,
      delta_24h,
      trend,
      snapshot_at
    FROM hashtag_velocity
    WHERE org_id = ${orgId}
    ORDER BY hashtag, snapshot_at DESC
  `;

  return rows
    .map((row) => {
      const mapped = mapStoredSnapshot(row as Record<string, unknown>);
      return {
        orgId,
        hashtag: mapped.hashtag,
        totalPosts: mapped.totalPosts,
        totalLikes: mapped.totalLikes,
        posts24h: mapped.posts24h,
        likes24h: mapped.likes24h,
        velocity: mapped.velocity,
        delta24h: mapped.delta24h,
        trend: mapped.trend,
        snapshotAt: mapped.snapshotAt,
      } satisfies HashtagVelocityMetric;
    })
    .sort((left, right) => (
      right.velocity - left.velocity ||
      right.totalLikes - left.totalLikes ||
      left.hashtag.localeCompare(right.hashtag)
    ));
}

export async function loadHashtagVelocity(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
  options: { snapshotAt?: Date } = {}
): Promise<HashtagVelocityMetric[]> {
  const snapshotAt = options.snapshotAt ?? new Date();
  const latest = await getLatestHashtagVelocity(sql, orgId);

  if (latest.length === 0) {
    const baselineVelocityByHashtag = await getBaselineVelocityByHashtag(sql, orgId, snapshotAt);
    const posts = await getHashtagSourceRows(sql, orgId);
    return buildHashtagMetrics(orgId, posts, snapshotAt, baselineVelocityByHashtag);
  }

  const newestSnapshotAt = latest.reduce((current, metric) => {
    const candidate = Date.parse(metric.snapshotAt);
    return Number.isNaN(candidate) ? current : Math.max(current, candidate);
  }, 0);
  const ageHours = newestSnapshotAt > 0
    ? (snapshotAt.getTime() - newestSnapshotAt) / (60 * 60 * 1000)
    : Number.POSITIVE_INFINITY;

  if (ageHours <= SNAPSHOT_MAX_AGE_HOURS) {
    return latest;
  }

  const baselineVelocityByHashtag = await getBaselineVelocityByHashtag(sql, orgId, snapshotAt);
  const posts = await getHashtagSourceRows(sql, orgId);
  return buildHashtagMetrics(orgId, posts, snapshotAt, baselineVelocityByHashtag);
}

export function buildPostHashtags(
  caption: string | null,
  metricsByHashtag: Map<string, HashtagVelocityMetric>
): OrganicViralPostHashtag[] {
  return extractHashtags(caption)
    .map((hashtag) => {
      const metric = metricsByHashtag.get(hashtag);
      return {
        hashtag,
        totalPosts: metric?.totalPosts ?? 0,
        totalLikes: metric?.totalLikes ?? 0,
        velocity: metric?.velocity ?? 0,
        delta24h: metric?.delta24h ?? 0,
        trend: metric?.trend ?? 'peaked',
      } satisfies OrganicViralPostHashtag;
    })
    .sort((left, right) => (
      right.velocity - left.velocity ||
      right.totalLikes - left.totalLikes ||
      left.hashtag.localeCompare(right.hashtag)
    ));
}

export function attachHashtagsToPosts(
  posts: FBOrganicPost[],
  metrics: HashtagVelocityMetric[]
): FBOrganicPost[] {
  const metricsByHashtag = new Map(
    metrics.map((metric) => [metric.hashtag, metric] as const)
  );

  return posts.map((post) => ({
    ...post,
    hashtags: buildPostHashtags(post.caption, metricsByHashtag),
  }));
}
