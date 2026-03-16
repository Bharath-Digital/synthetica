import { neon, NeonQueryFunction } from '@neondatabase/serverless';

type Sql = NeonQueryFunction<false, false>;
type AnalysisScopeColumn = 'page_id' | 'org_id';

interface AggregationRow extends Record<string, unknown> {
  type: unknown;
  post_count: unknown;
  avg_likes: unknown;
  avg_shares: unknown;
  avg_comments: unknown;
  avg_viral_score: unknown;
  total_engagement: unknown;
  avg_engagement: unknown;
}

interface CountRow extends Record<string, unknown> {
  type: unknown;
  post_count: unknown;
}

interface TotalRow extends Record<string, unknown> {
  count: unknown;
}

interface WeightedTypeShare {
  type: string;
  weight: number;
}

export interface ContentTypeStats {
  type: string;
  postCount: number;
  avgLikes: number;
  avgShares: number;
  avgComments: number;
  avgViralScore: number;
  totalEngagement: number;
}

export interface ContentTypeAnalysis {
  pageId: string;
  types: ContentTypeStats[];
  bestType: string;
}

export interface OrgContentAnalysis {
  orgId: string;
  types: ContentTypeStats[];
  bestType: string;
  pageCount: number;
}

export interface ContentMix {
  pageId: string;
  mix: Record<string, number>;
}

export interface OptimalMix {
  recommendation: string;
  optimal: Record<string, number>;
  current: Record<string, number>;
}

const CONTENT_TYPE_SQL = `
  CASE
    WHEN post_type IS NULL OR BTRIM(post_type) = '' THEN 'status'
    WHEN LOWER(post_type) IN ('status', 'text', 'post') THEN 'status'
    WHEN LOWER(post_type) IN ('image', 'photo', 'photos', 'carousel') THEN 'photo'
    WHEN LOWER(post_type) IN ('video', 'videos', 'watch') THEN 'video'
    WHEN LOWER(post_type) IN ('reel', 'reels') THEN 'reel'
    WHEN LOWER(post_type) = 'link' THEN 'link'
    ELSE LOWER(post_type)
  END
`;

const WEIGHTED_ENGAGEMENT_SQL = `
  (
    COALESCE(likes_count, 0)
    + COALESCE(shares_count, 0) * 3
    + COALESCE(comments_count, 0) * 2
  )
`;

export function createContentTypeAnalysisSql(connectionString: string): Sql {
  return neon(connectionString) as Sql;
}

export async function analyzeContentTypes(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
): Promise<ContentTypeAnalysis> {
  const types = await getContentTypeStats(sql, 'page_id', pageId);

  return {
    pageId,
    types,
    bestType: types[0]?.type ?? '',
  };
}

export async function analyzeContentTypesForOrg(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
): Promise<OrgContentAnalysis> {
  const [types, pageCount] = await Promise.all([
    getContentTypeStats(sql, 'org_id', orgId),
    getOrgPageCount(sql, orgId),
  ]);

  return {
    orgId,
    types,
    bestType: types[0]?.type ?? '',
    pageCount,
  };
}

export async function getContentMix(
  sql: NeonQueryFunction<false, false>,
  pageId: string,
): Promise<ContentMix> {
  return {
    pageId,
    mix: await getContentMixByScope(sql, 'page_id', pageId),
  };
}

export async function getOptimalContentMix(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
): Promise<OptimalMix> {
  const [analysis, current] = await Promise.all([
    analyzeContentTypesForOrg(sql, orgId),
    getContentMixByScope(sql, 'org_id', orgId),
  ]);

  if (analysis.types.length === 0) {
    return {
      recommendation: 'Not enough post data to recommend an optimal content mix yet.',
      optimal: {},
      current,
    };
  }

  const rankedTypes = analysis.types
    .map((stats) => ({
      type: stats.type,
      weight: stats.postCount > 0 ? stats.totalEngagement / stats.postCount : 0,
    }))
    .filter((stats) => stats.weight > 0);

  const optimal = distributeWeightedMix(
    rankedTypes.slice(0, Math.min(3, rankedTypes.length)),
  );

  return {
    recommendation: buildRecommendation(analysis.types, current, optimal),
    optimal,
    current,
  };
}

async function getContentTypeStats(
  sql: NeonQueryFunction<false, false>,
  scopeColumn: AnalysisScopeColumn,
  scopeId: string,
): Promise<ContentTypeStats[]> {
  const rows = await sql(
    `
      SELECT
        ${CONTENT_TYPE_SQL} AS type,
        COUNT(*)::int AS post_count,
        AVG(COALESCE(likes_count, 0))::float8 AS avg_likes,
        AVG(COALESCE(shares_count, 0))::float8 AS avg_shares,
        AVG(COALESCE(comments_count, 0))::float8 AS avg_comments,
        AVG(COALESCE(viral_score, 0))::float8 AS avg_viral_score,
        SUM(${WEIGHTED_ENGAGEMENT_SQL})::float8 AS total_engagement,
        AVG(${WEIGHTED_ENGAGEMENT_SQL})::float8 AS avg_engagement
      FROM fb_organic_posts
      WHERE ${scopeColumn} = $1
      GROUP BY 1
      ORDER BY avg_engagement DESC, post_count DESC, type ASC
    `,
    [scopeId],
  ) as AggregationRow[];

  return rows.map((row) => ({
    type: String(row.type),
    postCount: toInteger(row.post_count),
    avgLikes: roundMetric(row.avg_likes),
    avgShares: roundMetric(row.avg_shares),
    avgComments: roundMetric(row.avg_comments),
    avgViralScore: roundMetric(row.avg_viral_score, 4),
    totalEngagement: roundMetric(row.total_engagement),
  }));
}

async function getOrgPageCount(
  sql: NeonQueryFunction<false, false>,
  orgId: string,
): Promise<number> {
  const rows = await sql(
    `
      SELECT COUNT(*)::int AS count
      FROM monitored_fb_pages
      WHERE org_id = $1
    `,
    [orgId],
  ) as TotalRow[];

  return toInteger(rows[0]?.count);
}

async function getContentMixByScope(
  sql: NeonQueryFunction<false, false>,
  scopeColumn: AnalysisScopeColumn,
  scopeId: string,
): Promise<Record<string, number>> {
  const rows = await sql(
    `
      SELECT
        ${CONTENT_TYPE_SQL} AS type,
        COUNT(*)::int AS post_count
      FROM fb_organic_posts
      WHERE ${scopeColumn} = $1
      GROUP BY 1
      ORDER BY post_count DESC, type ASC
    `,
    [scopeId],
  ) as CountRow[];

  const counts = rows.map((row) => ({
    type: String(row.type),
    count: toInteger(row.post_count),
  }));

  return distributeCountsAsPercentages(counts);
}

function distributeCountsAsPercentages(
  counts: Array<{ type: string; count: number }>,
): Record<string, number> {
  const total = counts.reduce((sum, item) => sum + item.count, 0);

  if (total === 0) {
    return {};
  }

  const base = counts.map((item) => {
    const raw = (item.count / total) * 100;
    const percentage = Math.floor(raw);

    return {
      type: item.type,
      percentage,
      remainder: raw - percentage,
    };
  });

  let remaining = 100 - base.reduce((sum, item) => sum + item.percentage, 0);

  base
    .slice()
    .sort((left, right) => (
      right.remainder - left.remainder ||
      right.percentage - left.percentage ||
      left.type.localeCompare(right.type)
    ))
    .forEach((item) => {
      if (remaining <= 0) {
        return;
      }

      const target = base.find((entry) => entry.type === item.type);
      if (target) {
        target.percentage += 1;
        remaining -= 1;
      }
    });

  return Object.fromEntries(
    base
      .filter((item) => item.percentage > 0)
      .sort((left, right) => right.percentage - left.percentage || left.type.localeCompare(right.type))
      .map((item) => [item.type, item.percentage]),
  );
}

function distributeWeightedMix(types: WeightedTypeShare[]): Record<string, number> {
  const positiveTypes = types.filter((type) => type.weight > 0);

  if (positiveTypes.length === 0) {
    return {};
  }

  const totalWeight = positiveTypes.reduce((sum, type) => sum + type.weight, 0);
  const weightedCounts = positiveTypes.map((type) => ({
    type: type.type,
    count: totalWeight > 0 ? type.weight : 0,
  }));

  return distributeCountsAsPercentages(weightedCounts);
}

function buildRecommendation(
  types: ContentTypeStats[],
  current: Record<string, number>,
  optimal: Record<string, number>,
): string {
  const bestType = types[0];

  if (!bestType) {
    return 'Not enough post data to recommend an optimal content mix yet.';
  }

  const weightedEngagementPerPost = bestType.postCount > 0
    ? bestType.totalEngagement / bestType.postCount
    : 0;

  const increase = Object.entries(optimal)
    .map(([type, percentage]) => ({
      type,
      target: percentage,
      current: current[type] ?? 0,
      delta: percentage - (current[type] ?? 0),
    }))
    .filter((entry) => entry.delta > 0)
    .sort((left, right) => right.delta - left.delta || left.type.localeCompare(right.type))[0];

  const decrease = Object.entries(current)
    .map(([type, percentage]) => ({
      type,
      current: percentage,
      target: optimal[type] ?? 0,
      delta: (optimal[type] ?? 0) - percentage,
    }))
    .filter((entry) => entry.delta < 0)
    .sort((left, right) => left.delta - right.delta || left.type.localeCompare(right.type))[0];

  if (increase && decrease) {
    return `${formatLabel(bestType.type)} leads at ${formatMetric(weightedEngagementPerPost)} weighted engagements per post. Increase ${increase.type} toward ${increase.target}% and reduce ${decrease.type} toward ${decrease.target}%.`;
  }

  if (increase) {
    return `${formatLabel(bestType.type)} leads at ${formatMetric(weightedEngagementPerPost)} weighted engagements per post. Increase ${increase.type} toward ${increase.target}% of posts.`;
  }

  return `${formatLabel(bestType.type)} leads at ${formatMetric(weightedEngagementPerPost)} weighted engagements per post. Keep the mix centered on the current top-performing formats.`;
}

function toInteger(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

function roundMetric(value: unknown, decimals = 2): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) {
    return 0;
  }

  const factor = 10 ** decimals;
  return Math.round(parsed * factor) / factor;
}

function formatLabel(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatMetric(value: number): string {
  return roundMetric(value).toFixed(2);
}
