// @ts-nocheck
// Contagion service - perceptual hashing (jimp optional dependency)

const DHASH_WIDTH = 9;
const DHASH_HEIGHT = 8;
const DEFAULT_HAMMING_THRESHOLD = 10;

export interface ContagionCandidatePost {
  id: number;
  pageId: string;
  pageName: string | null;
  postUrl: string;
  postType: string;
  caption: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viralScore: number;
  thumbnailUrl: string | null;
  perceptualHash: string | null;
  postedAt: string | null;
  scrapedAt: string;
  createdAt: string;
}

export interface ContagionTimelineEntry {
  postId: number;
  pageId: string;
  pageName: string | null;
  platform: string;
  postUrl: string;
  postType: string;
  caption: string | null;
  postedAt: string | null;
  detectedAt: string;
  viralScore: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  hammingDistance: number;
  isSource: boolean;
}

export interface PlatformMigrationEntry {
  platform: string;
  firstSeenAt: string;
  latestSeenAt: string;
  postCount: number;
  pageNames: string[];
  postIds: number[];
}

export interface ContagionMap {
  perceptualHash: string | null;
  hammingThreshold: number;
  mirrorsCount: number;
  firstSeenAt: string | null;
  latestSeenAt: string | null;
  platforms: string[];
  platformMigrationTimeline: PlatformMigrationEntry[];
  timeline: ContagionTimelineEntry[];
}

function normalizeHash(hash: string | null | undefined): string | null {
  if (!hash) {
    return null;
  }

  const normalized = hash.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(normalized)) {
    return null;
  }

  return normalized;
}

function popcountBigInt(value: bigint): number {
  let count = 0;
  let remaining = value;

  while (remaining > 0n) {
    remaining &= remaining - 1n;
    count += 1;
  }

  return count;
}

function getPixelLuma(image: Jimp, x: number, y: number): number {
  const { r, g, b } = intToRGBA(image.getPixelColor(x, y));
  return Math.round((r * 299 + g * 587 + b * 114) / 1000);
}

function getTimelineTimestamp(post: Pick<ContagionCandidatePost, 'postedAt' | 'createdAt' | 'scrapedAt'>): string {
  return post.postedAt ?? post.createdAt ?? post.scrapedAt;
}

export function hammingDistance(leftHash: string | null | undefined, rightHash: string | null | undefined): number {
  const left = normalizeHash(leftHash);
  const right = normalizeHash(rightHash);

  if (!left || !right || left.length !== right.length) {
    return Number.POSITIVE_INFINITY;
  }

  return popcountBigInt(BigInt(`0x${left}`) ^ BigInt(`0x${right}`));
}

export function inferPlatformFromUrl(url: string): string {
  try {
    const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');

    if (hostname.includes('instagram.com')) {
      return 'Instagram';
    }

    if (hostname.includes('tiktok.com')) {
      return 'TikTok';
    }

    if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) {
      return 'YouTube';
    }

    if (hostname.includes('x.com') || hostname.includes('twitter.com')) {
      return 'X';
    }

    if (hostname.includes('facebook.com') || hostname.includes('fb.watch')) {
      return 'Facebook';
    }

    return hostname.split('.').map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1)).join('.');
  } catch {
    return 'Unknown';
  }
}

export async function generatePerceptualHashFromImageUrl(imageUrl: string | null | undefined): Promise<string | null> {
  if (!imageUrl) {
    return null;
  }

  const response = await fetch(imageUrl, {
    headers: {
      accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch thumbnail: HTTP ${response.status}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const image = await Jimp.read(buffer);

  image.resize({
    w: DHASH_WIDTH,
    h: DHASH_HEIGHT,
    mode: ResizeStrategy.BILINEAR,
  });
  image.greyscale();

  let bits = '';

  for (let y = 0; y < DHASH_HEIGHT; y += 1) {
    for (let x = 0; x < DHASH_WIDTH - 1; x += 1) {
      const left = getPixelLuma(image, x, y);
      const right = getPixelLuma(image, x + 1, y);
      bits += left > right ? '1' : '0';
    }
  }

  return BigInt(`0b${bits}`).toString(16).padStart(16, '0');
}

export function buildContagionMap(
  sourcePost: ContagionCandidatePost,
  similarPosts: Array<ContagionCandidatePost & { hammingDistance: number }>,
  options: { hammingThreshold?: number } = {}
): ContagionMap {
  const hammingThreshold = options.hammingThreshold ?? DEFAULT_HAMMING_THRESHOLD;
  const timeline: ContagionTimelineEntry[] = [
    {
      postId: sourcePost.id,
      pageId: sourcePost.pageId,
      pageName: sourcePost.pageName,
      platform: inferPlatformFromUrl(sourcePost.postUrl),
      postUrl: sourcePost.postUrl,
      postType: sourcePost.postType,
      caption: sourcePost.caption,
      postedAt: sourcePost.postedAt,
      detectedAt: getTimelineTimestamp(sourcePost),
      viralScore: sourcePost.viralScore,
      likesCount: sourcePost.likesCount,
      commentsCount: sourcePost.commentsCount,
      sharesCount: sourcePost.sharesCount,
      hammingDistance: 0,
      isSource: true,
    },
    ...similarPosts.map((post) => ({
      postId: post.id,
      pageId: post.pageId,
      pageName: post.pageName,
      platform: inferPlatformFromUrl(post.postUrl),
      postUrl: post.postUrl,
      postType: post.postType,
      caption: post.caption,
      postedAt: post.postedAt,
      detectedAt: getTimelineTimestamp(post),
      viralScore: post.viralScore,
      likesCount: post.likesCount,
      commentsCount: post.commentsCount,
      sharesCount: post.sharesCount,
      hammingDistance: post.hammingDistance,
      isSource: false,
    })),
  ].sort((left, right) => Date.parse(left.detectedAt) - Date.parse(right.detectedAt));

  const platformMigrationTimeline = timeline.reduce<PlatformMigrationEntry[]>((accumulator, entry) => {
    const existingEntry = accumulator.find((item) => item.platform === entry.platform);

    if (!existingEntry) {
      accumulator.push({
        platform: entry.platform,
        firstSeenAt: entry.detectedAt,
        latestSeenAt: entry.detectedAt,
        postCount: 1,
        pageNames: entry.pageName ? [entry.pageName] : [],
        postIds: [entry.postId],
      });
      return accumulator;
    }

    existingEntry.postCount += 1;
    existingEntry.latestSeenAt = entry.detectedAt;
    existingEntry.postIds.push(entry.postId);

    if (entry.pageName && !existingEntry.pageNames.includes(entry.pageName)) {
      existingEntry.pageNames.push(entry.pageName);
    }

    return accumulator;
  }, []).sort((left, right) => Date.parse(left.firstSeenAt) - Date.parse(right.firstSeenAt));

  return {
    perceptualHash: sourcePost.perceptualHash,
    hammingThreshold,
    mirrorsCount: similarPosts.length,
    firstSeenAt: timeline[0]?.detectedAt ?? null,
    latestSeenAt: timeline.at(-1)?.detectedAt ?? null,
    platforms: Array.from(new Set(timeline.map((entry) => entry.platform))),
    platformMigrationTimeline,
    timeline,
  };
}

export function calculateMirrorCounts(
  sourcePosts: Array<Pick<ContagionCandidatePost, 'id' | 'perceptualHash'>>,
  candidatePosts: Array<Pick<ContagionCandidatePost, 'id' | 'perceptualHash'>>,
  hammingThreshold: number = DEFAULT_HAMMING_THRESHOLD
): Map<number, number> {
  const countById = new Map<number, number>();

  for (const sourcePost of sourcePosts) {
    if (!sourcePost.perceptualHash) {
      countById.set(sourcePost.id, 0);
      continue;
    }

    let mirrorsCount = 0;

    for (const candidatePost of candidatePosts) {
      if (candidatePost.id === sourcePost.id) {
        continue;
      }

      const distance = hammingDistance(sourcePost.perceptualHash, candidatePost.perceptualHash);
      if (distance < hammingThreshold) {
        mirrorsCount += 1;
      }
    }

    countById.set(sourcePost.id, mirrorsCount);
  }

  return countById;
}
