import type { HookPatternType, OrganicViralKeyframe } from '@synthetica/shared';
import { createLLMClient } from '../../lib/llm.js';
import type { Env } from '../../types.js';

const HOOK_PATTERNS: HookPatternType[] = [
  'surprise_reveal',
  'before_after',
  'challenge_dare',
  'tutorial',
  'emotional',
  'comedy',
  'transformation',
];

interface MatchHookPatternInput {
  caption: string | null;
  keyframes?: OrganicViralKeyframe[];
  thumbnailUrl?: string | null;
  postType?: string | null;
  videoDurationSec?: number | null;
}

interface HookPatternLLMResponse {
  pattern: HookPatternType;
  confidence: number;
  reasoning: string;
  remixAngle: string;
}

export interface MatchHookPatternResult {
  pattern: HookPatternType;
  confidence: number;
  reasoning: string;
  remixAngle: string;
  keyframes: OrganicViralKeyframe[];
  captionSnapshot: string | null;
  analyzedAt: string;
}

function sanitizeKeyframes(keyframes: OrganicViralKeyframe[] | undefined): OrganicViralKeyframe[] {
  if (!Array.isArray(keyframes)) {
    return [];
  }

  return keyframes
    .filter((keyframe) => Number.isFinite(keyframe.timestampSec) && keyframe.timestampSec >= 0 && keyframe.timestampSec <= 3)
    .sort((left, right) => left.timestampSec - right.timestampSec)
    .slice(0, 6)
    .map((keyframe) => ({
      timestampSec: Number(keyframe.timestampSec),
      imageUrl: keyframe.imageUrl?.trim() || null,
      description: keyframe.description?.trim() || null,
      textOverlay: keyframe.textOverlay?.trim() || null,
    }));
}

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(1, value));
}

export async function matchHookPattern(
  env: Env,
  input: MatchHookPatternInput
): Promise<MatchHookPatternResult> {
  const captionSnapshot = input.caption?.trim() || null;
  const keyframes = sanitizeKeyframes(input.keyframes);
  const fallbackImageUrl = input.thumbnailUrl?.trim() || null;

  if (!captionSnapshot && keyframes.length === 0 && !fallbackImageUrl) {
    throw new Error('Hook pattern analysis requires a caption, keyframes, or thumbnail');
  }

  const llm = createLLMClient(env, {
    primaryProvider: env.OPENAI_API_KEY ? 'openai' : 'anthropic',
    fallbackProvider: env.OPENAI_API_KEY ? 'anthropic' : 'openai',
    openaiModel: 'gpt-4o-mini',
  });

  const imageUrls = [
    ...keyframes.map((keyframe) => keyframe.imageUrl).filter((value): value is string => Boolean(value)),
    ...(fallbackImageUrl ? [fallbackImageUrl] : []),
  ].slice(0, 4);

  const keyframeSummary = keyframes.length > 0
    ? keyframes.map((keyframe, index) => {
        const details = [
          keyframe.description ? `visual=${keyframe.description}` : null,
          keyframe.textOverlay ? `text=${keyframe.textOverlay}` : null,
          keyframe.imageUrl ? `image=${keyframe.imageUrl}` : null,
        ].filter(Boolean).join('; ');
        return `${index + 1}. ${keyframe.timestampSec.toFixed(1)}s${details ? ` -> ${details}` : ''}`;
      }).join('\n')
    : 'No explicit first-3-second keyframes were provided. Use the thumbnail as a weak opening-frame proxy if attached.';

  const response = await llm.generateJson<HookPatternLLMResponse>(
    [
      {
        role: 'system',
        content: 'You are a short-form video strategist. Classify the opening hook pattern from the first 3 seconds only. Return strict JSON only.',
      },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Classify this organic social post into exactly one hook pattern:
${HOOK_PATTERNS.join(', ')}

Post type: ${input.postType ?? 'unknown'}
Video duration: ${input.videoDurationSec ?? 'unknown'} seconds
Caption:
${captionSnapshot ?? 'No caption provided'}

First 3s keyframes:
${keyframeSummary}

Rules:
- Focus on the opening setup, not the whole video.
- Pick the closest dominant pattern even if signals are mixed.
- "before_after" needs a clear contrast or setup/payoff framing.
- "transformation" is broader personal/product change over time.
- "tutorial" is instruction-led or process-led from the start.
- "challenge_dare" is framed as a test, bet, stunt, or explicit dare.
- "surprise_reveal" uses curiosity, hidden info, or twist-led setup.
- "emotional" leads with pathos, empathy, sentiment, or heartfelt stakes.
- "comedy" leads with a joke, absurdity, meme framing, or punchline setup.

Return JSON:
{
  "pattern": "${HOOK_PATTERNS[0]}",
  "confidence": 0.0,
  "reasoning": "One short paragraph",
  "remixAngle": "One concrete idea to recreate this hook for a new post"
}`,
          },
          ...imageUrls.map((imageUrl) => ({
            type: 'image_url' as const,
            imageUrl,
            detail: 'low' as const,
          })),
        ],
      },
    ],
    {
      temperature: 0.2,
      maxTokens: 500,
    }
  );

  const parsed = response.parsed;
  if (!parsed || !HOOK_PATTERNS.includes(parsed.pattern)) {
    throw new Error('LLM returned an invalid hook pattern classification');
  }

  return {
    pattern: parsed.pattern,
    confidence: clampConfidence(Number(parsed.confidence)),
    reasoning: parsed.reasoning?.trim() || 'No reasoning returned.',
    remixAngle: parsed.remixAngle?.trim() || 'Reuse the same opening structure with a sharper category-specific payoff.',
    keyframes,
    captionSnapshot,
    analyzedAt: new Date().toISOString(),
  };
}
