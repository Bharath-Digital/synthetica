import type {
  CommentSentimentAnalysis,
  CommentSentimentDistribution,
  CommentSentimentLabel,
  CommentSentimentSample,
  CommentSentimentTheme,
  CommentTagFriendSummary,
  CommentToxicitySummary,
} from '@synthetica/shared';
import { normalizeFBUrl, isFacebookUrl } from './fb-scraper.js';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
const MAX_COMMENTS = 50;
const MAX_SAMPLE_COMMENTS = 12;

const POSITIVE_PATTERNS = [
  /\blove\b/i,
  /\bamazing\b/i,
  /\bawesome\b/i,
  /\bso good\b/i,
  /\bfire\b/i,
  /\blit\b/i,
  /\bhilarious\b/i,
  /\bperfect\b/i,
  /\bneed this\b/i,
];
const NEGATIVE_PATTERNS = [
  /\bcringe\b/i,
  /\bterrible\b/i,
  /\bworst\b/i,
  /\bhate\b/i,
  /\bstupid\b/i,
  /\bawful\b/i,
  /\btrash\b/i,
  /\blame\b/i,
];
const THIRST_PATTERNS = [
  /\bhot\b/i,
  /\bsexy\b/i,
  /\bfine\b/i,
  /\bmarry me\b/i,
  /\bdamn+\b/i,
  /\bomb\b/i,
  /\bcrush\b/i,
  /\bneed him\b/i,
  /\bneed her\b/i,
];
const CONTROVERSIAL_PATTERNS = [
  /\bpolitic/i,
  /\bmodi\b/i,
  /\btrump\b/i,
  /\bwoke\b/i,
  /\bfemin/i,
  /\bmen\b.*\bwomen\b/i,
  /\brelig/i,
  /\bboycott\b/i,
  /\bcancel\b/i,
];
const TOXIC_PATTERNS = [
  /\bfuck\b/i,
  /\bshit\b/i,
  /\bidiot\b/i,
  /\bdumb\b/i,
  /\bmoron\b/i,
  /\bbitch\b/i,
  /\bkill yourself\b/i,
  /\bstfu\b/i,
];
const TAG_FRIEND_PATTERNS = [
  /@\w+/i,
  /\btag\b.{0,20}\b(friend|someone|them|him|her)\b/i,
  /\bsend this to\b/i,
  /\byou need to see this\b/i,
  /\bthis is you\b/i,
  /\bbro\b/i,
  /\bbestie\b/i,
  /\bbhai\b/i,
  /\bsis\b/i,
];

export interface FetchedComment {
  id: string;
  author: string | null;
  text: string;
  likesCount: number | null;
  taggedFriend: boolean;
}

interface FetchCommentsResult {
  comments: FetchedComment[];
  source: string;
}

interface AnalyzeCommentSentimentOptions {
  scraperEndpointUrl?: string;
  openaiApiKey?: string;
  anthropicApiKey?: string;
  totalCommentsHint?: number | null;
}

interface RawClassification {
  index: number;
  label: CommentSentimentLabel;
  theme: string;
  toxicity: number;
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, ' ');
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function sanitizeCommentText(value: string): string {
  return normalizeWhitespace(decodeHtmlEntities(stripHtml(value)));
}

function truncate(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}...` : value;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(1, value));
}

function detectTagFriend(text: string): boolean {
  return TAG_FRIEND_PATTERNS.some((pattern) => pattern.test(text));
}

function createEmptyDistribution(): CommentSentimentDistribution {
  return {
    positive: 0,
    negative: 0,
    neutral: 0,
    thirst: 0,
    controversial: 0,
  };
}

function dominantSentiment(
  distribution: CommentSentimentDistribution
): CommentSentimentLabel | 'mixed' {
  const entries = Object.entries(distribution) as Array<[CommentSentimentLabel, number]>;
  const sorted = [...entries].sort((a, b) => b[1] - a[1]);
  const top = sorted[0];
  const second = sorted[1];

  if (!top || top[1] === 0) {
    return 'mixed';
  }

  if (second && second[1] === top[1]) {
    return 'mixed';
  }

  return top[0];
}

function toxicityLevel(score: number): CommentToxicitySummary['level'] {
  if (score >= 0.5) {
    return 'high';
  }

  if (score >= 0.2) {
    return 'moderate';
  }

  return 'low';
}

function tagFriendSignal(density: number): CommentTagFriendSummary['signal'] {
  if (density >= 0.35) {
    return 'high';
  }

  if (density >= 0.15) {
    return 'medium';
  }

  return 'low';
}

function heuristicTheme(text: string, label: CommentSentimentLabel): string {
  const lowered = text.toLowerCase();

  if (label === 'thirst') {
    return 'attraction reactions';
  }

  if (label === 'controversial') {
    return 'argument bait';
  }

  if (/\bfunny\b|\bhaha\b|\blol\b|\blmao\b/i.test(lowered)) {
    return 'humor';
  }

  if (/\bbuy\b|\bneed this\b|\bwhere\b|\blink\b/i.test(lowered)) {
    return 'purchase intent';
  }

  if (/\brelatable\b|\btrue\b|\bme\b/i.test(lowered)) {
    return 'relatability';
  }

  if (/\bbeautiful\b|\bcute\b|\bgorgeous\b/i.test(lowered)) {
    return 'aesthetic praise';
  }

  if (label === 'negative') {
    return 'criticism';
  }

  if (label === 'positive') {
    return 'positive reactions';
  }

  return 'general chatter';
}

function heuristicClassification(comment: FetchedComment, index: number): RawClassification {
  const text = comment.text;
  const toxicHits = TOXIC_PATTERNS.filter((pattern) => pattern.test(text)).length;
  const positiveHits = POSITIVE_PATTERNS.filter((pattern) => pattern.test(text)).length;
  const negativeHits = NEGATIVE_PATTERNS.filter((pattern) => pattern.test(text)).length;
  const thirstHits = THIRST_PATTERNS.filter((pattern) => pattern.test(text)).length;
  const controversialHits = CONTROVERSIAL_PATTERNS.filter((pattern) => pattern.test(text)).length;

  let label: CommentSentimentLabel = 'neutral';

  if (thirstHits > 0) {
    label = 'thirst';
  } else if (controversialHits > 0) {
    label = 'controversial';
  } else if (negativeHits > positiveHits) {
    label = 'negative';
  } else if (positiveHits > 0) {
    label = 'positive';
  }

  const toxicity = clamp01((toxicHits * 0.32) + (negativeHits * 0.08));

  return {
    index,
    label,
    theme: heuristicTheme(text, label),
    toxicity,
  };
}

function parseJsonResponse<T>(value: string): T | null {
  const normalized = value
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  try {
    return JSON.parse(normalized) as T;
  } catch {
    return null;
  }
}

function normalizeLabel(value: unknown): CommentSentimentLabel | null {
  if (typeof value !== 'string') {
    return null;
  }

  const lowered = value.trim().toLowerCase();
  if (
    lowered === 'positive' ||
    lowered === 'negative' ||
    lowered === 'neutral' ||
    lowered === 'thirst' ||
    lowered === 'controversial'
  ) {
    return lowered;
  }

  return null;
}

function normalizeClassifications(
  comments: FetchedComment[],
  payload: unknown
): RawClassification[] {
  const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const rawList = Array.isArray(record['classifications']) ? record['classifications'] : [];
  const fallback = comments.map((comment, index) => heuristicClassification(comment, index));

  for (const item of rawList) {
    const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const index = toNumber(row['index']);
    const label = normalizeLabel(row['label']);

    if (index === null || index < 0 || index >= fallback.length || !label) {
      continue;
    }

    const current = fallback[index];
    if (!current) {
      continue;
    }

    fallback[index] = {
      index,
      label,
      theme:
        typeof row['theme'] === 'string' && row['theme'].trim().length > 0
          ? row['theme'].trim()
          : current.theme,
      toxicity: clamp01(toNumber(row['toxicity']) ?? current.toxicity),
    };
  }

  return fallback;
}

function buildThemes(
  classifications: RawClassification[],
  payload: unknown
): CommentSentimentTheme[] {
  const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const rawThemes = Array.isArray(record['themes']) ? record['themes'] : [];

  const normalized = rawThemes
    .map((item) => {
      const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const label = typeof row['label'] === 'string' ? row['label'].trim() : '';
      if (!label) {
        return null;
      }

      const sentiment =
        (normalizeLabel(row['sentiment']) as CommentSentimentLabel | null) ??
        (row['sentiment'] === 'mixed' ? 'mixed' : 'mixed');

      return {
        label,
        count: Math.max(1, Math.round(toNumber(row['count']) ?? 1)),
        sentiment,
      } satisfies CommentSentimentTheme;
    })
    .filter((item): item is CommentSentimentTheme => item !== null);

  if (normalized.length > 0) {
    return normalized.slice(0, 6);
  }

  const grouped = new Map<string, { count: number; sentiments: Array<CommentSentimentLabel> }>();
  for (const item of classifications) {
    const key = item.theme.trim().toLowerCase();
    if (!key) {
      continue;
    }

    const current = grouped.get(key) ?? { count: 0, sentiments: [] };
    current.count += 1;
    current.sentiments.push(item.label);
    grouped.set(key, current);
  }

  return Array.from(grouped.entries())
    .map(([label, value]) => {
      const sentimentCounts = value.sentiments.reduce<Record<string, number>>((acc, item) => {
        acc[item] = (acc[item] ?? 0) + 1;
        return acc;
      }, {});
      const topSentiment = [...Object.entries(sentimentCounts)].sort((a, b) => b[1] - a[1])[0]?.[0];

      return {
        label,
        count: value.count,
        sentiment: (topSentiment as CommentSentimentLabel | undefined) ?? 'mixed',
      } satisfies CommentSentimentTheme;
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
}

function buildTagFriendSummary(comments: FetchedComment[]): CommentTagFriendSummary {
  const tagged = comments.filter((comment) => comment.taggedFriend);
  const density = comments.length === 0 ? 0 : tagged.length / comments.length;

  return {
    density,
    signal: tagFriendSignal(density),
    taggedComments: tagged.length,
    totalComments: comments.length,
    examples: tagged.slice(0, 3).map((comment) => truncate(comment.text, 110)),
  };
}

function buildToxicitySummary(classifications: RawClassification[]): CommentToxicitySummary {
  const flagged = classifications.filter((item) => item.toxicity >= 0.25);
  const score =
    classifications.length === 0
      ? 0
      : classifications.reduce((sum, item) => sum + item.toxicity, 0) / classifications.length;

  const notes: string[] = [];
  if (flagged.length > 0) {
    notes.push(`${flagged.length} comments crossed the toxicity threshold.`);
  }
  if (score >= 0.2) {
    notes.push('Negativity is concentrated in a visible slice of the thread.');
  }
  if (notes.length === 0) {
    notes.push('Thread is largely low-friction.');
  }

  return {
    score,
    level: toxicityLevel(score),
    flaggedCount: flagged.length,
    notes,
  };
}

async function callOpenAI(
  comments: FetchedComment[],
  apiKey: string
): Promise<{ model: string; payload: unknown } | null> {
  const model = 'gpt-4o-mini';
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You classify social comments. Output strict JSON only. Labels must be exactly positive, negative, neutral, thirst, or controversial.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            task: 'Classify Facebook post comments',
            instructions: {
              thirst:
                'Use thirst for attraction, desire, parasocial obsession, or overtly flirty reactions.',
              controversial:
                'Use controversial for divisive, argumentative, political, culture-war, or baiting comments.',
            },
            schema: {
              classifications: [
                { index: 0, label: 'positive', theme: 'funny reactions', toxicity: 0.03 },
              ],
              themes: [{ label: 'funny reactions', count: 8, sentiment: 'positive' }],
            },
            comments: comments.map((comment, index) => ({
              index,
              text: truncate(comment.text, 260),
              author: comment.author,
              likesCount: comment.likesCount,
            })),
          }),
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';
  const payload = parseJsonResponse<Record<string, unknown>>(text);

  return payload ? { model, payload } : null;
}

async function callAnthropic(
  comments: FetchedComment[],
  apiKey: string
): Promise<{ model: string; payload: unknown } | null> {
  const model = 'claude-haiku-4-5';
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 2500,
      messages: [
        {
          role: 'user',
          content: `Return strict JSON only.\n${JSON.stringify({
            task: 'Classify Facebook post comments',
            labels: ['positive', 'negative', 'neutral', 'thirst', 'controversial'],
            schema: {
              classifications: [
                { index: 0, label: 'positive', theme: 'funny reactions', toxicity: 0.03 },
              ],
              themes: [{ label: 'funny reactions', count: 8, sentiment: 'positive' }],
            },
            comments: comments.map((comment, index) => ({
              index,
              text: truncate(comment.text, 260),
              author: comment.author,
              likesCount: comment.likesCount,
            })),
          })}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as {
    content?: Array<{ text?: string }>;
  };
  const text = data.content?.[0]?.text ?? '';
  const payload = parseJsonResponse<Record<string, unknown>>(text);

  return payload ? { model, payload } : null;
}

function normalizeCommentObject(input: Record<string, unknown>, index: number): FetchedComment | null {
  const textCandidate =
    (typeof input['text'] === 'string' && input['text']) ||
    (typeof input['body'] === 'string' && input['body']) ||
    (typeof input['message'] === 'string' && input['message']) ||
    (typeof input['comment'] === 'string' && input['comment']) ||
    (typeof input['content'] === 'string' && input['content']) ||
    '';
  const text = sanitizeCommentText(textCandidate);

  if (text.length < 2) {
    return null;
  }

  const authorCandidate =
    (typeof input['author'] === 'string' && input['author']) ||
    (typeof input['authorName'] === 'string' && input['authorName']) ||
    (typeof input['user'] === 'string' && input['user']) ||
    (typeof input['name'] === 'string' && input['name']) ||
    null;

  return {
    id:
      (typeof input['id'] === 'string' && input['id']) ||
      (typeof input['commentId'] === 'string' && input['commentId']) ||
      `comment-${index}`,
    author: authorCandidate ? sanitizeCommentText(authorCandidate) : null,
    text,
    likesCount:
      toNumber(input['likesCount']) ??
      toNumber(input['likes']) ??
      toNumber(input['reactions']) ??
      null,
    taggedFriend: detectTagFriend(text),
  };
}

function extractCommentsFromPayload(payload: unknown): FetchedComment[] {
  const queue: unknown[] = [payload];
  const extracted: FetchedComment[] = [];

  while (queue.length > 0 && extracted.length < MAX_COMMENTS * 3) {
    const current = queue.shift();

    if (Array.isArray(current)) {
      queue.push(...current);
      continue;
    }

    if (!current || typeof current !== 'object') {
      continue;
    }

    const record = current as Record<string, unknown>;
    const normalized = normalizeCommentObject(record, extracted.length);
    if (normalized) {
      extracted.push(normalized);
    }

    for (const key of ['comments', 'items', 'data', 'results', 'edges', 'nodes']) {
      if (record[key] !== undefined) {
        queue.push(record[key]);
      }
    }
  }

  return dedupeComments(extracted);
}

function extractCommentsFromHtml(html: string): FetchedComment[] {
  const candidates: FetchedComment[] = [];

  const jsonPatterns = [
    /"body"\s*:\s*\{"text":"((?:\\.|[^"\\]){2,400})"/g,
    /"message"\s*:\s*\{"text":"((?:\\.|[^"\\]){2,400})"/g,
  ];

  for (const pattern of jsonPatterns) {
    for (const match of html.matchAll(pattern)) {
      const raw = match[1];
      if (!raw) {
        continue;
      }

      const text = sanitizeCommentText(raw.replace(/\\"/g, '"').replace(/\\n/g, ' '));
      if (text.length < 2) {
        continue;
      }

      candidates.push({
        id: `html-json-${candidates.length}`,
        author: null,
        text,
        likesCount: null,
        taggedFriend: detectTagFriend(text),
      });
    }
  }

  const spanPattern = /<span[^>]*dir="auto"[^>]*>([\s\S]{2,320}?)<\/span>/g;
  for (const match of html.matchAll(spanPattern)) {
    const raw = match[1];
    if (!raw) {
      continue;
    }

    const text = sanitizeCommentText(raw);
    if (
      text.length < 4 ||
      /^like$/i.test(text) ||
      /^reply$/i.test(text) ||
      /^share$/i.test(text)
    ) {
      continue;
    }

    candidates.push({
      id: `html-span-${candidates.length}`,
      author: null,
      text,
      likesCount: null,
      taggedFriend: detectTagFriend(text),
    });
  }

  return dedupeComments(candidates);
}

function dedupeComments(comments: FetchedComment[]): FetchedComment[] {
  const seen = new Set<string>();
  const deduped: FetchedComment[] = [];

  for (const comment of comments) {
    const key = comment.text.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(comment);

    if (deduped.length >= MAX_COMMENTS) {
      break;
    }
  }

  return deduped;
}

async function fetchCommentsFromScraperEndpoint(
  postUrl: string,
  scraperEndpointUrl: string
): Promise<FetchCommentsResult | null> {
  const bodies = [
    { postUrl, maxComments: MAX_COMMENTS, includeComments: true, mode: 'comments' },
    { url: postUrl, maxComments: MAX_COMMENTS, comments: true, mode: 'comments' },
  ];

  for (const body of bodies) {
    try {
      const response = await fetch(scraperEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        continue;
      }

      const payload = (await response.json()) as unknown;
      const comments = extractCommentsFromPayload(payload).slice(0, MAX_COMMENTS);
      if (comments.length > 0) {
        return {
          comments,
          source: 'scraper_endpoint',
        };
      }
    } catch {
      continue;
    }
  }

  return null;
}

async function fetchCommentsFromHtml(postUrl: string): Promise<FetchCommentsResult | null> {
  const variants = Array.from(
    new Set([
      postUrl,
      postUrl.replace('://www.facebook.com/', '://m.facebook.com/'),
      postUrl.replace('://www.facebook.com/', '://mbasic.facebook.com/'),
    ])
  );

  for (const variant of variants) {
    try {
      const response = await fetch(variant, {
        headers: {
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'user-agent': DEFAULT_USER_AGENT,
        },
        redirect: 'follow',
      });

      if (!response.ok) {
        continue;
      }

      const html = await response.text();
      const comments = extractCommentsFromHtml(html).slice(0, MAX_COMMENTS);

      if (comments.length > 0) {
        return {
          comments,
          source: variant.includes('mbasic.') ? 'mbasic_html' : 'public_html',
        };
      }
    } catch {
      continue;
    }
  }

  return null;
}

export async function fetchTopPostComments(
  postUrl: string,
  options: Pick<AnalyzeCommentSentimentOptions, 'scraperEndpointUrl'>
): Promise<FetchCommentsResult> {
  if (!isFacebookUrl(postUrl)) {
    throw new Error('Only Facebook post URLs are supported');
  }

  const normalizedPostUrl = normalizeFBUrl(postUrl);

  if (options.scraperEndpointUrl) {
    const scraperResult = await fetchCommentsFromScraperEndpoint(
      normalizedPostUrl,
      options.scraperEndpointUrl
    );
    if (scraperResult) {
      return scraperResult;
    }
  }

  const htmlResult = await fetchCommentsFromHtml(normalizedPostUrl);
  if (htmlResult) {
    return htmlResult;
  }

  throw new Error('Could not fetch public comments for this post');
}

export async function analyzeCommentSentiment(
  comments: FetchedComment[],
  options: AnalyzeCommentSentimentOptions = {}
): Promise<CommentSentimentAnalysis> {
  const trimmed = dedupeComments(comments)
    .filter((comment) => comment.text.length >= 2)
    .slice(0, MAX_COMMENTS);

  if (trimmed.length === 0) {
    throw new Error('No comments available to analyze');
  }

  let llmPayload: unknown = null;
  let llmModel: string | null = null;

  try {
    if (options.openaiApiKey) {
      const result = await callOpenAI(trimmed, options.openaiApiKey);
      llmPayload = result?.payload ?? null;
      llmModel = result?.model ?? null;
    } else if (options.anthropicApiKey) {
      const result = await callAnthropic(trimmed, options.anthropicApiKey);
      llmPayload = result?.payload ?? null;
      llmModel = result?.model ?? null;
    }
  } catch {
    llmPayload = null;
    llmModel = null;
  }

  const classifications = normalizeClassifications(trimmed, llmPayload);
  const distribution = createEmptyDistribution();

  for (const item of classifications) {
    distribution[item.label] += 1;
  }

  const toxicity = buildToxicitySummary(classifications);
  const themes = buildThemes(classifications, llmPayload);
  const tagFriend = buildTagFriendSummary(trimmed);
  const samples: CommentSentimentSample[] = classifications
    .slice(0, MAX_SAMPLE_COMMENTS)
    .map((item) => ({
      comment: trimmed[item.index]?.text ?? '',
      author: trimmed[item.index]?.author ?? null,
      sentiment: item.label,
      theme: item.theme,
      toxicity: item.toxicity,
      taggedFriend: trimmed[item.index]?.taggedFriend ?? false,
      likesCount: trimmed[item.index]?.likesCount ?? null,
    }))
    .filter((item) => item.comment.length > 0);

  return {
    distribution,
    themes,
    toxicity,
    tagFriend,
    samples,
    analyzedComments: trimmed.length,
    totalComments: Math.max(trimmed.length, options.totalCommentsHint ?? trimmed.length),
    dominantSentiment: dominantSentiment(distribution),
    analyzedAt: new Date().toISOString(),
    llmModel,
    source: llmModel ? 'llm_classification' : 'heuristic_classification',
  };
}
