import { describe, it, expect } from 'vitest';
import {
  evaluatePost,
  computeRawEngagement,
  loadViralFilterConfig,
  validateConfig,
  type PostEngagement,
  type ViralFilterConfig,
} from '../viral-filter';

const defaultConfig: ViralFilterConfig = {
  enabled: true,
  mode: 'enforce',
  reelMinViews: 10000,
  reelMinLikes: 100,
  reelMinRawEng: 300,
  postMinLikes: 200,
  postMinShares: 30,
  postMinComments: 50,
  postMinRawEng: 400,
  overrideShares: 500,
  overrideViews: 100000,
  overrideEngRate: 0.05,
  skipFloor: 100,
  maxConsecutiveSkips: 100,
};

function makePost(
  overrides: Partial<PostEngagement> = {}
): PostEngagement {
  return {
    type: 'photo',
    likes: 0,
    shares: 0,
    comments: 0,
    views: 0,
    ...overrides,
  };
}

function makeReel(
  overrides: Partial<PostEngagement> = {}
): PostEngagement {
  return makePost({
    type: 'reel',
    ...overrides,
  });
}

function getOutcome(result: ReturnType<typeof evaluatePost>): string {
  return result.outcome;
}

function getReason(result: ReturnType<typeof evaluatePost>): string | undefined {
  return result.reason;
}

function expectOutcome(result: ReturnType<typeof evaluatePost>, expected: string) {
  expect(getOutcome(result)).toBe(expected);
}

describe('computeRawEngagement', () => {
  it('computes weighted engagement for a typical post', () => {
    expect(computeRawEngagement({ views: 0, type: "text" as const, likes: 200, shares: 50, comments: 100 })).toBe(650);
  });

  it('weights shares heavily', () => {
    expect(computeRawEngagement({ views: 0, type: "text" as const, likes: 0, shares: 200, comments: 0 })).toBe(1000);
  });

  it('returns likes as-is when only likes are present', () => {
    expect(computeRawEngagement({ views: 0, type: "text" as const, likes: 500, shares: 0, comments: 0 })).toBe(500);
  });

  it('returns zero when all engagement metrics are zero', () => {
    expect(computeRawEngagement({ views: 0, type: "text" as const, likes: 0, shares: 0, comments: 0 })).toBe(0);
  });

  it('treats NaN values as zero instead of propagating NaN', () => {
    expect(computeRawEngagement({ views: 0, type: "text" as const, likes: 10, shares: Number.NaN, comments: 0 })).toBe(10);
  });

  it('returns zero when every field is NaN', () => {
    expect(
      computeRawEngagement({
        likes: Number.NaN,
        shares: Number.NaN,
        comments: Number.NaN,
        views: 0,
        type: 'text',
      })
    ).toBe(0);
  });
});

describe('evaluatePost override outcomes', () => {
  it('overrides when shares meet the override threshold', () => {
    const result = evaluatePost(makePost({ views: 0, type: "text" as const, shares: 600, likes: 10, comments: 5 }), defaultConfig);
    expectOutcome(result, 'override');
  });

  it('overrides when views meet the override threshold', () => {
    const result = evaluatePost(makeReel({ views: 150000, likes: 20, shares: 0 }), defaultConfig);
    expectOutcome(result, 'override');
  });

  it('overrides when engagement rate reaches six percent', () => {
    const result = evaluatePost(
      makePost({
        followerCount: 10000,
        likes: 300,
        shares: 100,
        comments: 200,
      }),
      defaultConfig
    );

    expectOutcome(result, 'override');
  });

  it('does not override when shares are just under the threshold', () => {
    const result = evaluatePost(
      makePost({
        likes: 300,
        shares: 499,
        comments: 60,
      }),
      defaultConfig
    );

    expect(getOutcome(result)).not.toBe('override');
  });
});

describe('evaluatePost quarantine outcomes', () => {
  it('quarantines when all engagement values are NaN', () => {
    const result = evaluatePost(
      makePost({
        likes: Number.NaN,
        shares: Number.NaN,
        comments: Number.NaN,
        views: 0,
      }),
      defaultConfig
    );

    expectOutcome(result, 'quarantine');
  });

  it('quarantines when all engagement values are zero', () => {
    const result = evaluatePost(makePost({ likes: 0, shares: 0, comments: 0, views: 0 }), defaultConfig);
    expectOutcome(result, 'quarantine');
  });

  it('quarantines when likes shares comments and views are all NaN', () => {
    const result = evaluatePost(
      makePost({
        likes: Number.NaN,
        shares: Number.NaN,
        comments: Number.NaN,
        views: Number.NaN,
      }),
      defaultConfig
    );

    expectOutcome(result, 'quarantine');
  });
});

describe('evaluatePost pass outcomes for reels', () => {
  it('passes a reel with enough views and raw engagement', () => {
    const result = evaluatePost(
      makeReel({
        likes: 80,
        shares: 30,
        comments: 60,
        views: 15000,
      }),
      defaultConfig
    );

    expectOutcome(result, 'pass');
  });

  it('passes a reel with enough likes even when views are zero', () => {
    const result = evaluatePost(
      makeReel({
        likes: 150,
        shares: 20,
        comments: 50,
        views: 0,
      }),
      defaultConfig
    );

    expectOutcome(result, 'pass');
  });

  it('skips a reel that misses the views likes and raw engagement thresholds', () => {
    const result = evaluatePost(
      makeReel({
        likes: 40,
        shares: 10,
        comments: 75,
        views: 5000,
      }),
      defaultConfig
    );

    expectOutcome(result, 'skip');
  });
});

describe('evaluatePost pass outcomes for standard posts', () => {
  it('passes a photo post that meets all post thresholds', () => {
    const result = evaluatePost(
      makePost({
        type: 'photo',
        likes: 300,
        shares: 50,
        comments: 60,
      }),
      defaultConfig
    );

    expectOutcome(result, 'pass');
  });

  it('passes a text post when comment volume compensates for likes', () => {
    const result = evaluatePost(
      makePost({
        type: 'text',
        likes: 100,
        shares: 40,
        comments: 150,
      }),
      defaultConfig
    );

    expectOutcome(result, 'pass');
  });

  it('skips a link post that misses the standard post thresholds', () => {
    const result = evaluatePost(
      makePost({
        type: 'link',
        likes: 150,
        shares: 20,
        comments: 30,
      }),
      defaultConfig
    );

    expectOutcome(result, 'skip');
  });
});

describe('evaluatePost skip outcomes', () => {
  it('skips when weighted engagement is below the global floor', () => {
    const result = evaluatePost(
      makePost({
        likes: 20,
        shares: 2,
        comments: 10,
      }),
      defaultConfig
    );

    expectOutcome(result, 'skip');
  });

  it('returns a detailed reason when a post is skipped for missing type-specific thresholds', () => {
    const result = evaluatePost(
      makePost({
        type: 'photo',
        likes: 120,
        shares: 5,
        comments: 10,
      }),
      defaultConfig
    );

    expectOutcome(result, 'skip');
    expect(getReason(result)).toEqual(expect.any(String));
    expect(getReason(result)?.length ?? 0).toBeGreaterThan(0);
  });
});

describe('evaluatePost Indian market scenarios', () => {
  it('passes a WhatsApp-shared post with unusually high shares', () => {
    const result = evaluatePost(
      makePost({
        likes: 100,
        shares: 200,
        comments: 30,
      }),
      defaultConfig
    );

    expect(computeRawEngagement({ views: 0, type: "text" as const, likes: 100, shares: 200, comments: 30 })).toBe(1160);
    expectOutcome(result, 'pass');
  });

  it('passes a comment-heavy post even with modest likes', () => {
    const result = evaluatePost(
      makePost({
        likes: 80,
        shares: 10,
        comments: 300,
      }),
      defaultConfig
    );

    expect(computeRawEngagement({ views: 0, type: "text" as const, likes: 80, shares: 10, comments: 300 })).toBe(730);
    expectOutcome(result, 'pass');
  });

  it('skips a post with a passive audience despite high likes', () => {
    const result = evaluatePost(
      makePost({
        likes: 300,
        shares: 5,
        comments: 10,
      }),
      defaultConfig
    );

    expect(computeRawEngagement({ views: 0, type: "text" as const, likes: 300, shares: 5, comments: 10 })).toBe(345);
    expectOutcome(result, 'skip');
  });
});

describe('evaluatePost when filtering is disabled', () => {
  it('always passes when the viral filter is disabled', () => {
    const result = evaluatePost(
      makePost({
        likes: 0,
        shares: 0,
        comments: 0,
        views: 0,
      }),
      { ...defaultConfig, enabled: false }
    );

    expectOutcome(result, 'pass');
  });
});

describe('loadViralFilterConfig', () => {
  it('is exported as a function', () => {
    expect(loadViralFilterConfig).toBeTypeOf('function');
  });
});

describe('validateConfig', () => {
  it('accepts the default config as valid', () => {
    expect(validateConfig(defaultConfig)).toEqual({
      valid: true,
      errors: [],
    });
  });

  it('rejects configs with negative numeric thresholds', () => {
    const result = validateConfig({
      ...defaultConfig,
      reelMinViews: -1,
      overrideShares: -500,
    });

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects configs with NaN numeric values', () => {
    const result = validateConfig({
      ...defaultConfig,
      postMinRawEng: Number.NaN,
    });

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects configs with an invalid mode value', () => {
    const result = validateConfig({
      ...defaultConfig,
      mode: 'invalid' as ViralFilterConfig['mode'],
    });

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
