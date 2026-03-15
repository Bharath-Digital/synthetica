/**
 * Possible outcomes emitted by the viral filter.
 */
export type FilterOutcome = 'pass' | 'override' | 'skip' | 'quarantine';

/**
 * Supported Facebook post types for viral filtering.
 */
export type PostType = 'reel' | 'video' | 'photo' | 'text' | 'link';

/**
 * Runtime configuration for the viral filter.
 */
export interface ViralFilterConfig {
  enabled: boolean;
  mode: 'shadow' | 'enforce';
  reelMinViews: number;
  reelMinLikes: number;
  reelMinRawEng: number;
  postMinLikes: number;
  postMinShares: number;
  postMinComments: number;
  postMinRawEng: number;
  overrideShares: number;
  overrideViews: number;
  overrideEngRate: number;
  skipFloor: number;
  maxConsecutiveSkips: number;
}

/**
 * Engagement metrics extracted for a single Facebook post.
 */
export interface PostEngagement {
  likes: number;
  shares: number;
  comments: number;
  views: number;
  type: PostType;
  followerCount?: number;
}

/**
 * Filter result for one evaluated post.
 */
export interface FilterResult {
  outcome: FilterOutcome;
  reason: string;
  rawEngagement: number;
  engagementRate?: number;
}

const DEFAULT_CONFIG: ViralFilterConfig = {
  enabled: true,
  mode: 'shadow',
  reelMinViews: 10_000,
  reelMinLikes: 100,
  reelMinRawEng: 300,
  postMinLikes: 200,
  postMinShares: 30,
  postMinComments: 50,
  postMinRawEng: 400,
  overrideShares: 500,
  overrideViews: 100_000,
  overrideEngRate: 0.05,
  skipFloor: 100,
  maxConsecutiveSkips: 100,
};

/**
 * Loads viral filter config from environment variables, falling back to defaults
 * when a variable is missing or invalid.
 */
export function loadViralFilterConfig(): ViralFilterConfig {
  return {
    enabled: process.env.VIRAL_FILTER_ENABLED !== 'false',
    mode: process.env.VIRAL_FILTER_MODE === 'enforce' ? 'enforce' : 'shadow',
    reelMinViews: parsePositiveIntegerEnv('REEL_MIN_VIEWS', DEFAULT_CONFIG.reelMinViews),
    reelMinLikes: parsePositiveIntegerEnv('REEL_MIN_LIKES', DEFAULT_CONFIG.reelMinLikes),
    reelMinRawEng: parsePositiveIntegerEnv('REEL_MIN_RAW_ENG', DEFAULT_CONFIG.reelMinRawEng),
    postMinLikes: parsePositiveIntegerEnv('POST_MIN_LIKES', DEFAULT_CONFIG.postMinLikes),
    postMinShares: parsePositiveIntegerEnv('POST_MIN_SHARES', DEFAULT_CONFIG.postMinShares),
    postMinComments: parsePositiveIntegerEnv('POST_MIN_COMMENTS', DEFAULT_CONFIG.postMinComments),
    postMinRawEng: parsePositiveIntegerEnv('POST_MIN_RAW_ENG', DEFAULT_CONFIG.postMinRawEng),
    overrideShares: parsePositiveIntegerEnv('OVERRIDE_SHARES', DEFAULT_CONFIG.overrideShares),
    overrideViews: parsePositiveIntegerEnv('OVERRIDE_VIEWS', DEFAULT_CONFIG.overrideViews),
    overrideEngRate: parsePositiveFloatEnv('OVERRIDE_ENG_RATE', DEFAULT_CONFIG.overrideEngRate),
    skipFloor: parsePositiveIntegerEnv('SKIP_FLOOR', DEFAULT_CONFIG.skipFloor),
    maxConsecutiveSkips: parsePositiveIntegerEnv(
      'MAX_CONSECUTIVE_SKIPS',
      DEFAULT_CONFIG.maxConsecutiveSkips,
    ),
  };
}

/**
 * Validates a viral filter config object and returns all detected errors.
 */
export function validateConfig(config: ViralFilterConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (typeof config.enabled !== 'boolean') {
    errors.push('enabled must be a boolean');
  }

  if (config.mode !== 'shadow' && config.mode !== 'enforce') {
    errors.push("mode must be 'shadow' or 'enforce'");
  }

  const numericFields: Array<[string, number]> = [
    ['reelMinViews', config.reelMinViews],
    ['reelMinLikes', config.reelMinLikes],
    ['reelMinRawEng', config.reelMinRawEng],
    ['postMinLikes', config.postMinLikes],
    ['postMinShares', config.postMinShares],
    ['postMinComments', config.postMinComments],
    ['postMinRawEng', config.postMinRawEng],
    ['overrideShares', config.overrideShares],
    ['overrideViews', config.overrideViews],
    ['overrideEngRate', config.overrideEngRate],
    ['skipFloor', config.skipFloor],
    ['maxConsecutiveSkips', config.maxConsecutiveSkips],
  ];

  for (const [field, value] of numericFields) {
    if (!Number.isFinite(value) || value <= 0) {
      errors.push(`${field} must be a finite positive number`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Computes raw engagement using the India-weighted formula:
 * `shares * 5 + comments * 2 + likes`.
 */
export function computeRawEngagement(p: PostEngagement): number {
  return sanitizeMetric(p.shares) * 5 + sanitizeMetric(p.comments) * 2 + sanitizeMetric(p.likes);
}

/**
 * Evaluates a single post and returns exactly one filter outcome.
 */
export function evaluatePost(post: PostEngagement, config?: ViralFilterConfig): FilterResult {
  const cfg = config ?? loadViralFilterConfig();

  if (!cfg.enabled) {
    return {
      outcome: 'pass',
      reason: 'filter disabled',
      rawEngagement: computeRawEngagement(post),
    };
  }

  if (hasNaNMetric(post.likes, post.shares, post.comments, post.views)) {
    return {
      outcome: 'quarantine',
      reason: 'NaN engagement values detected',
      rawEngagement: 0,
    };
  }

  const likes = sanitizeMetric(post.likes);
  const shares = sanitizeMetric(post.shares);
  const comments = sanitizeMetric(post.comments);
  const views = sanitizeMetric(post.views);
  const followerCount = sanitizeMetric(post.followerCount);
  const rawEng = computeRawEngagement(post);

  if (likes === 0 && shares === 0 && comments === 0 && views === 0) {
    return {
      outcome: 'quarantine',
      reason: 'all engagement zero - possible parse failure',
      rawEngagement: 0,
    };
  }

  if (shares >= cfg.overrideShares) {
    return {
      outcome: 'override',
      reason: `shares=${shares} >= ${cfg.overrideShares}`,
      rawEngagement: rawEng,
    };
  }

  if (views >= cfg.overrideViews) {
    return {
      outcome: 'override',
      reason: `views=${views} >= ${cfg.overrideViews}`,
      rawEngagement: rawEng,
    };
  }

  if (followerCount > 0) {
    const engRate = (likes + comments + shares) / followerCount;

    if (engRate >= cfg.overrideEngRate) {
      return {
        outcome: 'override',
        reason: `engRate=${formatPercent(engRate)} >= ${formatPercent(cfg.overrideEngRate)}`,
        rawEngagement: rawEng,
        engagementRate: engRate,
      };
    }
  }

  if (rawEng < cfg.skipFloor) {
    return {
      outcome: 'skip',
      reason: `rawEng=${rawEng} < ${cfg.skipFloor}`,
      rawEngagement: rawEng,
    };
  }

  const isVideo = post.type === 'reel' || post.type === 'video';

  if (isVideo) {
    if ((views >= cfg.reelMinViews || likes >= cfg.reelMinLikes) && rawEng >= cfg.reelMinRawEng) {
      return {
        outcome: 'pass',
        reason: `reel/video: views=${views},likes=${likes},rawEng=${rawEng}`,
        rawEngagement: rawEng,
      };
    }
  } else if (
    (likes >= cfg.postMinLikes || comments >= cfg.postMinComments) &&
    (shares >= cfg.postMinShares || comments >= cfg.postMinComments) &&
    rawEng >= cfg.postMinRawEng
  ) {
    return {
      outcome: 'pass',
      reason: `post: likes=${likes},shares=${shares},comments=${comments},rawEng=${rawEng}`,
      rawEngagement: rawEng,
    };
  }

  return {
    outcome: 'skip',
    reason: `below threshold: type=${post.type},likes=${likes},shares=${shares},comments=${comments},views=${views},rawEng=${rawEng}`,
    rawEngagement: rawEng,
  };
}

function parsePositiveIntegerEnv(name: string, fallback: number): number {
  const rawValue = process.env[name];
  if (!rawValue) {
    return fallback;
  }

  const parsedValue = Number.parseInt(rawValue, 10);
  return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : fallback;
}

function parsePositiveFloatEnv(name: string, fallback: number): number {
  const rawValue = process.env[name];
  if (!rawValue) {
    return fallback;
  }

  const parsedValue = Number.parseFloat(rawValue);
  return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : fallback;
}

function sanitizeMetric(value: number | undefined): number {
  if (!Number.isFinite(value) || value === undefined || value < 0) {
    return 0;
  }

  return value;
}

function hasNaNMetric(...values: Array<number | undefined>): boolean {
  return values.some((value) => typeof value === 'number' && Number.isNaN(value));
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}
