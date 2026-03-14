import type { Env } from '../../types.js';

export interface AnalyzeSoundGenomeInput {
  postUrl: string;
  mediaUrl?: string | null;
  r2VideoUrl?: string | null;
  caption?: string | null;
  postType?: string | null;
}

export interface SoundGenomeAnalysisResult {
  sourceUrl: string | null;
  bpm: number | null;
  genre: string | null;
  mood: string | null;
  trendingSound: boolean | null;
  confidence: number | null;
  summary: string | null;
  analysis: Record<string, unknown>;
  audioExtractedAt: string | null;
  analyzedAt: string;
}

function stripCodeFences(value: string): string {
  return value.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
}

function parseJsonRecord(value: string): Record<string, unknown> {
  const parsed = JSON.parse(stripCodeFences(value)) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Sound genome response was not a JSON object');
  }

  return parsed as Record<string, unknown>;
}

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function readNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readBoolean(record: Record<string, unknown>, key: string): boolean | null {
  const value = record[key];
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return null;
}

function isDirectAudioUrl(url: string | null | undefined): boolean {
  if (!url) {
    return false;
  }

  return /\.(mp3|wav)(\?|$)/i.test(url);
}

function resolveAnalyzerUrl(env: Env): string | null {
  if ((env as any).SOUND_GENOME_ANALYZER_URL?.trim()) {
    return (env as any).SOUND_GENOME_ANALYZER_URL.trim();
  }

  if (!env.SCRAPER_ENDPOINT_URL?.trim()) {
    return null;
  }

  try {
    return new URL('/sound-genome', env.SCRAPER_ENDPOINT_URL).toString();
  } catch {
    return null;
  }
}

async function analyzeViaExternalService(
  analyzerUrl: string,
  input: AnalyzeSoundGenomeInput
): Promise<SoundGenomeAnalysisResult> {
  const response = await fetch(analyzerUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(
      `Sound genome analyzer failed (${response.status})${errorText ? `: ${errorText.slice(0, 200)}` : ''}`
    );
  }

  const payload = (await response.json()) as Record<string, unknown>;
  const data =
    payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
      ? (payload.data as Record<string, unknown>)
      : payload;

  return {
    sourceUrl: readString(data, 'sourceUrl'),
    bpm: readNumber(data, 'bpm'),
    genre: readString(data, 'genre'),
    mood: readString(data, 'mood'),
    trendingSound: readBoolean(data, 'trendingSound'),
    confidence: readNumber(data, 'confidence'),
    summary: readString(data, 'summary'),
    analysis:
      data.analysis && typeof data.analysis === 'object' && !Array.isArray(data.analysis)
        ? (data.analysis as Record<string, unknown>)
        : {},
    audioExtractedAt: readString(data, 'audioExtractedAt'),
    analyzedAt: readString(data, 'analyzedAt') ?? new Date().toISOString(),
  };
}

async function analyzeDirectAudio(
  apiKey: string,
  sourceUrl: string,
  input: AnalyzeSoundGenomeInput
): Promise<SoundGenomeAnalysisResult> {
  const mediaResponse = await fetch(sourceUrl);
  if (!mediaResponse.ok) {
    throw new Error(`Unable to fetch direct audio source (${mediaResponse.status})`);
  }

  const audioBytes = new Uint8Array(await mediaResponse.arrayBuffer());
  const base64Audio = btoa(String.fromCharCode(...audioBytes));
  const prompt = [
    'Analyze this short-form social audio and return JSON only.',
    'Fields: bpm (integer|null), genre (string|null), mood (string|null), trendingSound (boolean|null), confidence (0-1|null), summary (string|null), analysis (object).',
    'The analysis object should include hooks, instrumentation, energy, vocals, and reasoning when available.',
    `Post type: ${input.postType ?? 'unknown'}`,
    `Caption: ${input.caption ?? ''}`,
    `Post URL: ${input.postUrl}`,
  ].join('\n');

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-audio-mini',
      temperature: 0.2,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'input_audio', input_audio: { data: base64Audio, format: sourceUrl.toLowerCase().endsWith('.wav') ? 'wav' : 'mp3' } },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(`OpenAI audio analysis failed (${response.status})${errorText ? `: ${errorText.slice(0, 200)}` : ''}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
  };
  const rawContent = payload.choices?.[0]?.message?.content;
  const text = Array.isArray(rawContent)
    ? rawContent.map((part) => part.text ?? '').join('')
    : rawContent ?? '{}';
  const record = parseJsonRecord(text);

  return {
    sourceUrl,
    bpm: readNumber(record, 'bpm'),
    genre: readString(record, 'genre'),
    mood: readString(record, 'mood'),
    trendingSound: readBoolean(record, 'trendingSound'),
    confidence: readNumber(record, 'confidence'),
    summary: readString(record, 'summary'),
    analysis:
      record.analysis && typeof record.analysis === 'object' && !Array.isArray(record.analysis)
        ? (record.analysis as Record<string, unknown>)
        : {},
    audioExtractedAt: new Date().toISOString(),
    analyzedAt: new Date().toISOString(),
  };
}

export async function analyzeSoundGenome(
  env: Env,
  input: AnalyzeSoundGenomeInput
): Promise<SoundGenomeAnalysisResult> {
  const analyzerUrl = resolveAnalyzerUrl(env);
  if (analyzerUrl) {
    return analyzeViaExternalService(analyzerUrl, input);
  }

  const directAudioUrl = [input.mediaUrl, input.r2VideoUrl].find((candidate) => isDirectAudioUrl(candidate)) ?? null;
  if (directAudioUrl && env.OPENAI_API_KEY) {
    return analyzeDirectAudio(env.OPENAI_API_KEY, directAudioUrl, input);
  }

  throw new Error(
    'Sound genome analysis requires SOUND_GENOME_ANALYZER_URL (or a compatible SCRAPER_ENDPOINT_URL) unless the post exposes direct mp3/wav audio and OPENAI_API_KEY is set'
  );
}
