import { VIRAL_SCORE_WEIGHTS } from '@synthetica/shared';

const DEFAULT_VIRAL_THRESHOLD = 0.05;

export interface ViralScoreResult {
  viralScore: number;
  rawEngagement: number;
}

export function calculateViralScore(input: {
  likes: number;
  shares: number;
  comments: number;
  followers: number | null;
}): ViralScoreResult {
  const likes = sanitizeMetric(input.likes);
  const shares = sanitizeMetric(input.shares);
  const comments = sanitizeMetric(input.comments);
  const followers = input.followers === null ? null : sanitizeMetric(input.followers);

  const rawEngagement =
    likes * VIRAL_SCORE_WEIGHTS.likes +
    shares * VIRAL_SCORE_WEIGHTS.shares +
    comments * VIRAL_SCORE_WEIGHTS.comments;

  const viralScore = followers && followers > 0 ? rawEngagement / followers : 0;

  return {
    viralScore,
    rawEngagement,
  };
}

export function isViral(score: number, threshold = DEFAULT_VIRAL_THRESHOLD): boolean {
  return score >= threshold;
}

export function rankPosts(
  posts: Array<{ viralScore: number; rawEngagement: number }>,
): Array<{ rank: number; viralScore: number; rawEngagement: number }> {
  return [...posts]
    .sort((left, right) => {
      if (right.viralScore !== left.viralScore) {
        return right.viralScore - left.viralScore;
      }

      return right.rawEngagement - left.rawEngagement;
    })
    .map((post, index) => ({
      rank: index + 1,
      viralScore: post.viralScore,
      rawEngagement: post.rawEngagement,
    }));
}

function sanitizeMetric(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}
