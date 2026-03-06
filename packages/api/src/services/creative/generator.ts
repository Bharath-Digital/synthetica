/**
 * Creative Generator
 *
 * Generates creative assets from strategy briefs including headlines,
 * body copy, CTAs, image prompts, and video scripts.
 * Supports Indian market specifics: ₹ formatting, festivals, regional languages.
 */

import type { BriefCard } from '../prediction/brief-generator.js';

// ============================================================================
// TYPES
// ============================================================================

/** Brand voice configuration */
export interface BrandVoice {
  /** Brand name */
  name: string;
  /** Tone keywords (e.g., 'friendly', 'professional', 'playful') */
  toneKeywords: string[];
  /** Words to always use */
  mustUseWords: string[];
  /** Words to never use */
  neverUseWords: string[];
  /** Tagline */
  tagline?: string;
  /** Brand color hex codes */
  colors?: string[];
  /** Typography style */
  typography?: 'modern' | 'traditional' | 'playful' | 'premium';
}

/** Generation options */
export interface GenOptions {
  /** Target language */
  language: 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'mr' | 'bn';
  /** Include EMI callouts */
  includeEMI?: boolean;
  /** EMI amount (if includeEMI is true) */
  emiAmount?: number;
  /** Price to display */
  price?: number;
  /** Discount percentage */
  discountPct?: number;
  /** Festival context */
  festivalContext?: Festival;
  /** Category for industry-specific language */
  category?: string;
}

/** Generated creative set */
export interface CreativeSet {
  /** Unique ID */
  id: string;
  /** Brief ID this was generated from */
  briefId: string;
  /** Generated headline */
  headline: string;
  /** Generated body copy */
  bodyCopy: string;
  /** Call to action */
  cta: string;
  /** Image prompt for DALL-E or similar */
  imagePrompt: ImagePrompt;
  /** Video script if applicable */
  videoScript?: VideoScript;
  /** Language used */
  language: string;
  /** Timestamp */
  generatedAt: string;
  /** Brand voice applied */
  brandVoice: string;
}

/** Image prompt structure */
export interface ImagePrompt {
  /** Full DALL-E compatible prompt */
  prompt: string;
  /** Style direction */
  style: 'photographic' | 'illustration' | '3d' | 'minimal' | 'collage';
  /** Aspect ratio */
  aspectRatio: '1:1' | '16:9' | '9:16' | '4:5';
  /** Key visual elements */
  keyElements: string[];
  /** Color palette suggestion */
  colorPalette: string[];
  /** Mood/atmosphere */
  mood: string;
  /** Negative prompts (what to avoid) */
  negativePrompts: string[];
}

/** Video script structure */
export interface VideoScript {
  /** Duration in seconds */
  duration: 15 | 30 | 60;
  /** Format type */
  format: 'reels' | 'youtube' | 'bumper' | 'story';
  /** Hook section (0-3 seconds) */
  hook: ScriptSection;
  /** Problem section */
  problem: ScriptSection;
  /** Solution section */
  solution: ScriptSection;
  /** CTA section */
  cta: ScriptSection;
  /** Overall music mood */
  musicMood: string;
  /** Pacing notes */
  pacingNotes: string;
}

/** Script section structure */
export interface ScriptSection {
  /** Timestamp range (e.g., '0-3s') */
  timestamp: string;
  /** Visual description */
  visualDescription: string;
  /** Voiceover text */
  voiceover: string;
  /** On-screen text */
  onScreenText?: string;
  /** Sound effects */
  soundEffects?: string;
}

/** Copy variant for A/B testing */
export interface CopyVariant {
  /** Variant ID */
  id: string;
  /** Variant label (A, B, C, etc.) */
  label: string;
  /** Headline */
  headline: string;
  /** Body copy */
  bodyCopy: string;
  /** CTA */
  cta: string;
  /** Language */
  language: string;
  /** Variant angle (how it differs) */
  angle: string;
}

/** Carousel set */
export interface CarouselSet {
  /** Carousel ID */
  id: string;
  /** Number of cards */
  cardCount: number;
  /** Individual cards */
  cards: CarouselCard[];
  /** Story arc description */
  storyArc: string;
  /** CTA on final card */
  finalCTA: string;
}

/** Individual carousel card */
export interface CarouselCard {
  /** Card position (1-indexed) */
  position: number;
  /** Headline */
  headline: string;
  /** Body text */
  body?: string;
  /** Image prompt */
  imagePrompt: ImagePrompt;
  /** Swipe motivation */
  swipeHook?: string;
}

/** Festival types for adaptation */
export type Festival = 'diwali' | 'holi' | 'eid' | 'pongal' | 'onam' | 'navratri' | 'durga_puja' | 'christmas' | 'new_year';

/** Festival-adapted creative */
export interface FestivalCreative {
  /** Original creative set ID */
  originalId: string;
  /** Festival */
  festival: Festival;
  /** Adapted headline */
  headline: string;
  /** Adapted body copy */
  bodyCopy: string;
  /** Adapted CTA */
  cta: string;
  /** Festival-themed image prompt */
  imagePrompt: ImagePrompt;
  /** Festival-specific elements added */
  festivalElements: string[];
  /** Color adjustments for festival */
  colorAdjustments: string[];
}

/** Environment bindings */
interface Env {
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
}

/** LLM response for creative generation */
interface LLMCreativeResponse {
  headline: string;
  bodyCopy: string;
  cta: string;
  imagePromptText: string;
  keyVisualElements: string[];
  colorPalette: string[];
  mood: string;
  negativePrompts: string[];
}

/** LLM response for video script */
interface LLMVideoScriptResponse {
  hook: {
    timestamp: string;
    visual: string;
    voiceover: string;
    onScreenText?: string;
  };
  problem: {
    timestamp: string;
    visual: string;
    voiceover: string;
    onScreenText?: string;
  };
  solution: {
    timestamp: string;
    visual: string;
    voiceover: string;
    onScreenText?: string;
  };
  cta: {
    timestamp: string;
    visual: string;
    voiceover: string;
    onScreenText?: string;
  };
  musicMood: string;
  pacingNotes: string;
}

/** LLM response for copy variants */
interface LLMCopyVariantsResponse {
  variants: Array<{
    headline: string;
    bodyCopy: string;
    cta: string;
    angle: string;
  }>;
}

/** LLM response for carousel */
interface LLMCarouselResponse {
  storyArc: string;
  cards: Array<{
    headline: string;
    body?: string;
    imageDescription: string;
    swipeHook?: string;
  }>;
  finalCTA: string;
}

/** LLM response for festival adaptation */
interface LLMFestivalResponse {
  headline: string;
  bodyCopy: string;
  cta: string;
  imagePromptText: string;
  festivalElements: string[];
  colorAdjustments: string[];
}

/** Configuration for CreativeGenerator */
export interface CreativeGeneratorConfig {
  /** LLM model */
  model?: 'gpt-4o' | 'gpt-4o-mini' | 'claude-3-5-sonnet-20241022';
  /** OpenAI API key override */
  openaiApiKey?: string;
  /** Anthropic API key override */
  anthropicApiKey?: string;
}

// ============================================================================
// CONSTANTS
// ============================================================================

/** Language names for prompts */
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  mr: 'Marathi',
  bn: 'Bengali',
};

/** Festival metadata */
const FESTIVAL_METADATA: Record<Festival, { colors: string[]; symbols: string[]; greetings: Record<string, string> }> = {
  diwali: {
    colors: ['#FFD700', '#FF6B00', '#8B0000', '#FFA500'],
    symbols: ['diyas', 'rangoli', 'fireworks', 'lanterns', 'sweets'],
    greetings: { en: 'Happy Diwali', hi: 'शुभ दीपावली', ta: 'தீபாவளி நல்வாழ்த்துக்கள்', te: 'దీపావళి శుభాకాంక్షలు' },
  },
  holi: {
    colors: ['#FF1493', '#00FF00', '#FFFF00', '#FF4500', '#9400D3'],
    symbols: ['colors', 'water balloons', 'pichkari', 'gulal', 'sweets'],
    greetings: { en: 'Happy Holi', hi: 'होली मुबारक', ta: 'ஹோலி வாழ்த்துக்கள்', te: 'హోలీ శుభాకాంక్షలు' },
  },
  eid: {
    colors: ['#006400', '#FFD700', '#FFFFFF', '#C0C0C0'],
    symbols: ['crescent moon', 'mosque', 'lanterns', 'dates', 'henna'],
    greetings: { en: 'Eid Mubarak', hi: 'ईद मुबारक', ta: 'ஈத் முபாரக்', te: 'ఈద్ ముబారక్' },
  },
  pongal: {
    colors: ['#FFD700', '#FF6B00', '#228B22', '#FFFFFF'],
    symbols: ['pot', 'sugarcane', 'rice', 'sun', 'kolam'],
    greetings: { en: 'Happy Pongal', hi: 'पोंगल की शुभकामनाएं', ta: 'பொங்கல் வாழ்த்துக்கள்', te: 'పొంగల్ శుభాకాంక్షలు' },
  },
  onam: {
    colors: ['#FFD700', '#FFFFFF', '#006400', '#FF6B00'],
    symbols: ['pookalam', 'banana leaf', 'snake boat', 'King Mahabali', 'sadya'],
    greetings: { en: 'Happy Onam', hi: 'ओणम की शुभकामनाएं', ta: 'ஓணம் வாழ்த்துக்கள்', te: 'ఓనం శుభాకాంక్షలు' },
  },
  navratri: {
    colors: ['#FF0000', '#FF6B00', '#FFFF00', '#00FF00', '#808080', '#FF69B4', '#4169E1', '#9400D3', '#FFC0CB'],
    symbols: ['garba', 'dandiya', 'durga', 'kalash', 'coconut'],
    greetings: { en: 'Happy Navratri', hi: 'नवरात्रि की शुभकामनाएं', ta: 'நவராத்திரி வாழ்த்துக்கள்', te: 'నవరాత్రి శుభాకాంక్షలు' },
  },
  durga_puja: {
    colors: ['#FF0000', '#FFD700', '#FFFFFF', '#FF6B00'],
    symbols: ['durga idol', 'dhunuchi', 'sindoor', 'pandal', 'dhak'],
    greetings: { en: 'Shubho Bijoya', hi: 'दुर्गा पूजा की शुभकामनाएं', ta: 'துர்கா பூஜை வாழ்த்துக்கள்', te: 'దుర్గా పూజ శుభాకాంక్షలు', bn: 'শুভ বিজয়া' },
  },
  christmas: {
    colors: ['#FF0000', '#00FF00', '#FFD700', '#FFFFFF'],
    symbols: ['christmas tree', 'star', 'gifts', 'snow', 'santa'],
    greetings: { en: 'Merry Christmas', hi: 'क्रिसमस की शुभकामनाएं', ta: 'கிறிஸ்துமஸ் வாழ்த்துக்கள்', te: 'క్రిస్మస్ శుభాకాంక్షలు' },
  },
  new_year: {
    colors: ['#FFD700', '#C0C0C0', '#000000', '#FFFFFF'],
    symbols: ['fireworks', 'clock', 'champagne', 'confetti', 'calendar'],
    greetings: { en: 'Happy New Year', hi: 'नया साल मुबारक', ta: 'புத்தாண்டு வாழ்த்துக்கள்', te: 'నూతన సంవత్సర శుభాకాంక్షలు' },
  },
};

// ============================================================================
// CREATIVE GENERATOR CLASS
// ============================================================================

/**
 * CreativeGenerator generates ad creative assets from strategy briefs.
 *
 * @example
 * ```ts
 * const generator = new CreativeGenerator();
 *
 * const creativeSet = await generator.generateFromBrief(
 *   brief,
 *   brandVoice,
 *   { language: 'en', includeEMI: true, emiAmount: 999 },
 *   env
 * );
 * ```
 */
export class CreativeGenerator {
  private readonly model: string;
  private readonly openaiApiKey: string | undefined;
  private readonly anthropicApiKey: string | undefined;

  constructor(config: CreativeGeneratorConfig = {}) {
    this.model = config.model ?? 'gpt-4o-mini';
    this.openaiApiKey = config.openaiApiKey;
    this.anthropicApiKey = config.anthropicApiKey;
  }

  /**
   * Generates a complete creative set from a brief.
   */
  async generateFromBrief(
    brief: BriefCard,
    brandVoice: BrandVoice,
    options: GenOptions,
    env: Env
  ): Promise<CreativeSet> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const prompt = this.buildCreativePrompt(brief, brandVoice, options);
    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseCreativeResponse(response);

    // Generate image prompt
    const imagePrompt: ImagePrompt = {
      prompt: parsed.imagePromptText,
      style: this.inferStyle(brief),
      aspectRatio: this.inferAspectRatio(brief.format),
      keyElements: parsed.keyVisualElements,
      colorPalette: parsed.colorPalette.length > 0 ? parsed.colorPalette : brandVoice.colors ?? [],
      mood: parsed.mood,
      negativePrompts: parsed.negativePrompts,
    };

    // Generate video script if format is video
    let videoScript: VideoScript | undefined;
    if (brief.format.includes('video') || brief.format === 'reel' || brief.format === 'story') {
      videoScript = await this.generateVideoScript(
        brief,
        this.inferDuration(brief.format),
        this.inferVideoFormat(brief.format),
        env
      );
    }

    return {
      id: this.generateId('creative'),
      briefId: brief.title, // Using title as ID since BriefCard doesn't have id
      headline: parsed.headline,
      bodyCopy: parsed.bodyCopy,
      cta: parsed.cta,
      imagePrompt,
      videoScript,
      language: options.language,
      generatedAt: new Date().toISOString(),
      brandVoice: brandVoice.name,
    };
  }

  /**
   * Generates an image prompt from a brief.
   */
  async generateImagePrompt(
    brief: BriefCard,
    style: 'photographic' | 'illustration' | '3d',
    env: Env
  ): Promise<ImagePrompt> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const prompt = `You are an expert at writing DALL-E image prompts for advertising.

## BRIEF
Theme: ${brief.theme}
Angle: ${brief.angle}
Visual Direction: ${brief.visualDirection}
Tone: ${brief.toneGuidance}

## STYLE
Generate a ${style} style image.

## TASK
Create a detailed DALL-E prompt for this ad creative.

Respond ONLY with valid JSON:
{
  "prompt": "<detailed DALL-E prompt, 50-100 words>",
  "keyElements": ["<element1>", "<element2>", "<element3>"],
  "colorPalette": ["<hex1>", "<hex2>", "<hex3>"],
  "mood": "<mood description>",
  "negativePrompts": ["<avoid1>", "<avoid2>"]
}`;

    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseImagePromptResponse(response);

    return {
      prompt: parsed.prompt,
      style,
      aspectRatio: this.inferAspectRatio(brief.format),
      keyElements: parsed.keyElements,
      colorPalette: parsed.colorPalette,
      mood: parsed.mood,
      negativePrompts: parsed.negativePrompts,
    };
  }

  /**
   * Generates a video script from a brief.
   */
  async generateVideoScript(
    brief: BriefCard,
    duration: 15 | 30 | 60,
    format: 'reels' | 'youtube' | 'bumper' | 'story',
    env: Env
  ): Promise<VideoScript> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const sectionTimings = this.calculateSectionTimings(duration, format);

    const prompt = `You are an expert video ad scriptwriter for Indian audiences.

## BRIEF
Theme: ${brief.theme}
Angle: ${brief.angle}
Hook: ${brief.hook}
Key Messages: ${brief.keyMessages.join('; ')}
Visual Direction: ${brief.visualDirection}
Tone: ${brief.toneGuidance}
Target Persona: ${brief.targetPersona}

## FORMAT
Duration: ${duration} seconds
Format: ${format}
Section Timings: ${JSON.stringify(sectionTimings)}

## STRUCTURE
1. Hook (0-3s): Grab attention immediately
2. Problem: Relate to the viewer's pain point
3. Solution: Introduce the product as the answer
4. CTA: Clear call to action

## TASK
Write a video script with shot descriptions and voiceover.

Respond ONLY with valid JSON:
{
  "hook": {
    "timestamp": "${sectionTimings.hook}",
    "visual": "<shot description>",
    "voiceover": "<voiceover text>",
    "onScreenText": "<text overlay if any>"
  },
  "problem": {
    "timestamp": "${sectionTimings.problem}",
    "visual": "<shot description>",
    "voiceover": "<voiceover text>",
    "onScreenText": "<text overlay if any>"
  },
  "solution": {
    "timestamp": "${sectionTimings.solution}",
    "visual": "<shot description>",
    "voiceover": "<voiceover text>",
    "onScreenText": "<text overlay if any>"
  },
  "cta": {
    "timestamp": "${sectionTimings.cta}",
    "visual": "<shot description>",
    "voiceover": "<voiceover text>",
    "onScreenText": "<text overlay if any>"
  },
  "musicMood": "<music mood description>",
  "pacingNotes": "<pacing guidance>"
}`;

    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseVideoScriptResponse(response);

    return {
      duration,
      format,
      hook: {
        timestamp: parsed.hook.timestamp,
        visualDescription: parsed.hook.visual,
        voiceover: parsed.hook.voiceover,
        onScreenText: parsed.hook.onScreenText,
      },
      problem: {
        timestamp: parsed.problem.timestamp,
        visualDescription: parsed.problem.visual,
        voiceover: parsed.problem.voiceover,
        onScreenText: parsed.problem.onScreenText,
      },
      solution: {
        timestamp: parsed.solution.timestamp,
        visualDescription: parsed.solution.visual,
        voiceover: parsed.solution.voiceover,
        onScreenText: parsed.solution.onScreenText,
      },
      cta: {
        timestamp: parsed.cta.timestamp,
        visualDescription: parsed.cta.visual,
        voiceover: parsed.cta.voiceover,
        onScreenText: parsed.cta.onScreenText,
      },
      musicMood: parsed.musicMood,
      pacingNotes: parsed.pacingNotes,
    };
  }

  /**
   * Generates copy variants for A/B testing.
   */
  async generateCopyVariants(
    brief: BriefCard,
    language: 'en' | 'hi' | 'ta' | 'te',
    count: number,
    env: Env
  ): Promise<CopyVariant[]> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const languageName = LANGUAGE_NAMES[language] ?? 'English';

    const prompt = `You are a multilingual copywriter for Indian advertising.

## BRIEF
Theme: ${brief.theme}
Angle: ${brief.angle}
Hook: ${brief.hook}
Key Messages: ${brief.keyMessages.join('; ')}
Tone: ${brief.toneGuidance}

## LANGUAGE
Write in ${languageName}${language !== 'en' ? ' (use native script)' : ''}.

## TASK
Generate ${count} different copy variants for A/B testing.
Each variant should take a different angle or emphasis.

Respond ONLY with valid JSON:
{
  "variants": [
    {
      "headline": "<headline in ${languageName}>",
      "bodyCopy": "<body copy in ${languageName}>",
      "cta": "<CTA in ${languageName}>",
      "angle": "<how this variant differs>"
    }
  ]
}`;

    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseCopyVariantsResponse(response);

    const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
    return parsed.variants.slice(0, count).map((v, i) => ({
      id: this.generateId('variant'),
      label: labels[i] ?? `V${i + 1}`,
      headline: v.headline,
      bodyCopy: v.bodyCopy,
      cta: v.cta,
      language,
      angle: v.angle,
    }));
  }

  /**
   * Generates a carousel set with progressive storytelling.
   */
  async generateCarousel(
    brief: BriefCard,
    cardCount: 3 | 4 | 5,
    env: Env
  ): Promise<CarouselSet> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const prompt = `You are an expert at creating Instagram carousel ads for Indian brands.

## BRIEF
Theme: ${brief.theme}
Angle: ${brief.angle}
Hook: ${brief.hook}
Key Messages: ${brief.keyMessages.join('; ')}
Visual Direction: ${brief.visualDirection}
Tone: ${brief.toneGuidance}

## FORMAT
${cardCount} cards with progressive storytelling.
Each card should motivate swipe to the next.
Final card has the CTA.

## TASK
Create a carousel with compelling story arc.

Respond ONLY with valid JSON:
{
  "storyArc": "<description of the story arc across cards>",
  "cards": [
    {
      "headline": "<headline for card>",
      "body": "<optional body text>",
      "imageDescription": "<image description for DALL-E>",
      "swipeHook": "<text to motivate swipe, not for last card>"
    }
  ],
  "finalCTA": "<CTA text for last card>"
}`;

    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseCarouselResponse(response);

    const cards: CarouselCard[] = parsed.cards.slice(0, cardCount).map((c, i) => ({
      position: i + 1,
      headline: c.headline,
      body: c.body,
      imagePrompt: {
        prompt: c.imageDescription,
        style: 'photographic' as const,
        aspectRatio: '1:1' as const,
        keyElements: [],
        colorPalette: [],
        mood: '',
        negativePrompts: [],
      },
      swipeHook: i < cardCount - 1 ? c.swipeHook : undefined,
    }));

    return {
      id: this.generateId('carousel'),
      cardCount,
      cards,
      storyArc: parsed.storyArc,
      finalCTA: parsed.finalCTA,
    };
  }

  /**
   * Adapts a creative set for a specific festival.
   */
  async adaptForFestival(
    creative: CreativeSet,
    festival: Festival,
    env: Env
  ): Promise<FestivalCreative> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const festivalData = FESTIVAL_METADATA[festival];
    const greetings = Object.entries(festivalData.greetings)
      .map(([lang, greeting]) => `${lang}: "${greeting}"`)
      .join(', ');

    const prompt = `You are an expert at adapting advertising for Indian festivals.

## ORIGINAL CREATIVE
Headline: ${creative.headline}
Body Copy: ${creative.bodyCopy}
CTA: ${creative.cta}
Image Prompt: ${creative.imagePrompt.prompt}

## FESTIVAL
Festival: ${festival}
Colors: ${festivalData.colors.join(', ')}
Symbols: ${festivalData.symbols.join(', ')}
Greetings: ${greetings}

## TASK
Adapt this creative for ${festival} while maintaining the core message.
Integrate festival elements naturally, don't just append greetings.

## INDIAN SPECIFICS
- Use ₹ symbol for prices
- EMI callouts like "EMI starting ₹999/month"
- Festival-specific offers work well

Respond ONLY with valid JSON:
{
  "headline": "<festival-adapted headline>",
  "bodyCopy": "<festival-adapted body copy>",
  "cta": "<festival-adapted CTA>",
  "imagePromptText": "<festival-themed image prompt>",
  "festivalElements": ["<element1>", "<element2>"],
  "colorAdjustments": ["<color change 1>", "<color change 2>"]
}`;

    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseFestivalResponse(response);

    return {
      originalId: creative.id,
      festival,
      headline: parsed.headline,
      bodyCopy: parsed.bodyCopy,
      cta: parsed.cta,
      imagePrompt: {
        prompt: parsed.imagePromptText,
        style: creative.imagePrompt.style,
        aspectRatio: creative.imagePrompt.aspectRatio,
        keyElements: [...creative.imagePrompt.keyElements, ...festivalData.symbols.slice(0, 2)],
        colorPalette: festivalData.colors,
        mood: `Festive ${festival} celebration`,
        negativePrompts: creative.imagePrompt.negativePrompts,
      },
      festivalElements: parsed.festivalElements,
      colorAdjustments: parsed.colorAdjustments,
    };
  }

  // ===========================================================================
  // PRIVATE METHODS
  // ===========================================================================

  private buildCreativePrompt(brief: BriefCard, brandVoice: BrandVoice, options: GenOptions): string {
    const languageName = LANGUAGE_NAMES[options.language] ?? 'English';
    const priceFormatting = options.price ? `Price: ₹${options.price.toLocaleString('en-IN')}` : '';
    const discountText = options.discountPct ? `Discount: ${options.discountPct}% off` : '';
    const emiText = options.includeEMI && options.emiAmount ? `EMI: ₹${options.emiAmount}/month` : '';

    return `You are an expert advertising copywriter for Indian markets.

## BRIEF
Theme: ${brief.theme}
Angle: ${brief.angle}
Hook: ${brief.hook}
Key Messages: ${brief.keyMessages.join('; ')}
Visual Direction: ${brief.visualDirection}
Tone: ${brief.toneGuidance}
Target Persona: ${brief.targetPersona}

## BRAND VOICE
Brand: ${brandVoice.name}
Tone: ${brandVoice.toneKeywords.join(', ')}
Must Use Words: ${brandVoice.mustUseWords.join(', ') || 'None specified'}
Never Use Words: ${brandVoice.neverUseWords.join(', ') || 'None specified'}
Tagline: ${brandVoice.tagline ?? 'None'}

## PRICING & OFFERS
${priceFormatting}
${discountText}
${emiText}

## LANGUAGE
Write in ${languageName}${options.language !== 'en' ? ' (use native script)' : ''}.

## INDIAN MARKET SPECIFICS
- Use ₹ symbol for all prices
- EMI callouts are effective (e.g., "EMI starting ₹999/month")
- Festival references when contextual
- Regional language mixing is acceptable for Hindi

## TASK
Generate creative copy and image prompt for this ad.

Respond ONLY with valid JSON:
{
  "headline": "<compelling headline, max 10 words>",
  "bodyCopy": "<persuasive body copy, 2-3 sentences>",
  "cta": "<clear call to action, 2-4 words>",
  "imagePromptText": "<detailed DALL-E prompt for visual>",
  "keyVisualElements": ["<element1>", "<element2>", "<element3>"],
  "colorPalette": ["<hex1>", "<hex2>", "<hex3>"],
  "mood": "<mood description>",
  "negativePrompts": ["<avoid1>", "<avoid2>"]
}`;
  }

  private async callLLM(
    prompt: string,
    openaiKey?: string,
    anthropicKey?: string
  ): Promise<string> {
    if (this.model.startsWith('gpt') && openaiKey) {
      return this.callOpenAI(prompt, openaiKey);
    } else if (anthropicKey) {
      return this.callAnthropic(prompt, anthropicKey);
    } else if (openaiKey) {
      return this.callOpenAI(prompt, openaiKey);
    }
    throw new Error('No API key available for LLM call');
  }

  private async callOpenAI(prompt: string, apiKey: string): Promise<string> {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: 'You are an expert advertising creative director for Indian markets. Respond only with valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.8,
        max_tokens: 1500,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${error}`);
    }

    const data = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    return data.choices[0]?.message?.content ?? '{}';
  }

  private async callAnthropic(prompt: string, apiKey: string): Promise<string> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1500,
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert advertising creative director for Indian markets. Respond only with valid JSON.',
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Anthropic API error: ${error}`);
    }

    const data = (await response.json()) as {
      content: Array<{ type: string; text: string }>;
    };
    const textContent = data.content.find((c) => c.type === 'text');
    return textContent?.text ?? '{}';
  }

  private parseCreativeResponse(content: string): LLMCreativeResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr) as Partial<LLMCreativeResponse>;

      return {
        headline: parsed.headline ?? 'Generated Headline',
        bodyCopy: parsed.bodyCopy ?? 'Generated body copy.',
        cta: parsed.cta ?? 'Shop Now',
        imagePromptText: parsed.imagePromptText ?? 'Product photography',
        keyVisualElements: Array.isArray(parsed.keyVisualElements) ? parsed.keyVisualElements : [],
        colorPalette: Array.isArray(parsed.colorPalette) ? parsed.colorPalette : [],
        mood: parsed.mood ?? 'Professional',
        negativePrompts: Array.isArray(parsed.negativePrompts) ? parsed.negativePrompts : [],
      };
    } catch {
      return {
        headline: 'Generated Headline',
        bodyCopy: 'Generated body copy.',
        cta: 'Shop Now',
        imagePromptText: 'Product photography',
        keyVisualElements: [],
        colorPalette: [],
        mood: 'Professional',
        negativePrompts: [],
      };
    }
  }

  private parseImagePromptResponse(content: string): {
    prompt: string;
    keyElements: string[];
    colorPalette: string[];
    mood: string;
    negativePrompts: string[];
  } {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr);

      return {
        prompt: parsed.prompt ?? 'Product photography',
        keyElements: Array.isArray(parsed.keyElements) ? parsed.keyElements : [],
        colorPalette: Array.isArray(parsed.colorPalette) ? parsed.colorPalette : [],
        mood: parsed.mood ?? 'Professional',
        negativePrompts: Array.isArray(parsed.negativePrompts) ? parsed.negativePrompts : [],
      };
    } catch {
      return {
        prompt: 'Product photography',
        keyElements: [],
        colorPalette: [],
        mood: 'Professional',
        negativePrompts: [],
      };
    }
  }

  private parseVideoScriptResponse(content: string): LLMVideoScriptResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr);

      const defaultSection = {
        timestamp: '0-3s',
        visual: 'Product shot',
        voiceover: '',
        onScreenText: undefined,
      };

      return {
        hook: { ...defaultSection, ...parsed.hook },
        problem: { ...defaultSection, timestamp: '3-8s', ...parsed.problem },
        solution: { ...defaultSection, timestamp: '8-12s', ...parsed.solution },
        cta: { ...defaultSection, timestamp: '12-15s', ...parsed.cta },
        musicMood: parsed.musicMood ?? 'Upbeat and energetic',
        pacingNotes: parsed.pacingNotes ?? 'Quick cuts with smooth transitions',
      };
    } catch {
      return {
        hook: { timestamp: '0-3s', visual: 'Hook visual', voiceover: '' },
        problem: { timestamp: '3-8s', visual: 'Problem visual', voiceover: '' },
        solution: { timestamp: '8-12s', visual: 'Solution visual', voiceover: '' },
        cta: { timestamp: '12-15s', visual: 'CTA visual', voiceover: '' },
        musicMood: 'Upbeat',
        pacingNotes: 'Standard pacing',
      };
    }
  }

  private parseCopyVariantsResponse(content: string): LLMCopyVariantsResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr);

      return {
        variants: Array.isArray(parsed.variants) ? parsed.variants : [],
      };
    } catch {
      return { variants: [] };
    }
  }

  private parseCarouselResponse(content: string): LLMCarouselResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr);

      return {
        storyArc: parsed.storyArc ?? 'Progressive story arc',
        cards: Array.isArray(parsed.cards) ? parsed.cards : [],
        finalCTA: parsed.finalCTA ?? 'Shop Now',
      };
    } catch {
      return {
        storyArc: 'Progressive story arc',
        cards: [],
        finalCTA: 'Shop Now',
      };
    }
  }

  private parseFestivalResponse(content: string): LLMFestivalResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr);

      return {
        headline: parsed.headline ?? 'Festival Headline',
        bodyCopy: parsed.bodyCopy ?? 'Festival body copy.',
        cta: parsed.cta ?? 'Shop Now',
        imagePromptText: parsed.imagePromptText ?? 'Festive product shot',
        festivalElements: Array.isArray(parsed.festivalElements) ? parsed.festivalElements : [],
        colorAdjustments: Array.isArray(parsed.colorAdjustments) ? parsed.colorAdjustments : [],
      };
    } catch {
      return {
        headline: 'Festival Headline',
        bodyCopy: 'Festival body copy.',
        cta: 'Shop Now',
        imagePromptText: 'Festive product shot',
        festivalElements: [],
        colorAdjustments: [],
      };
    }
  }

  private inferStyle(brief: BriefCard): 'photographic' | 'illustration' | '3d' | 'minimal' | 'collage' {
    const visual = brief.visualDirection.toLowerCase();
    if (visual.includes('illustration') || visual.includes('cartoon')) return 'illustration';
    if (visual.includes('3d') || visual.includes('render')) return '3d';
    if (visual.includes('minimal') || visual.includes('clean')) return 'minimal';
    if (visual.includes('collage')) return 'collage';
    return 'photographic';
  }

  private inferAspectRatio(format: string): '1:1' | '16:9' | '9:16' | '4:5' {
    const f = format.toLowerCase();
    if (f.includes('story') || f.includes('reel') || f.includes('short')) return '9:16';
    if (f.includes('youtube') || f.includes('video')) return '16:9';
    if (f.includes('feed') || f.includes('post')) return '4:5';
    return '1:1';
  }

  private inferDuration(format: string): 15 | 30 | 60 {
    const f = format.toLowerCase();
    if (f.includes('bumper') || f.includes('6s')) return 15;
    if (f.includes('60') || f.includes('long')) return 60;
    return 30;
  }

  private inferVideoFormat(format: string): 'reels' | 'youtube' | 'bumper' | 'story' {
    const f = format.toLowerCase();
    if (f.includes('reel')) return 'reels';
    if (f.includes('story')) return 'story';
    if (f.includes('bumper') || f.includes('6s')) return 'bumper';
    return 'youtube';
  }

  private calculateSectionTimings(
    duration: number,
    format: string
  ): { hook: string; problem: string; solution: string; cta: string } {
    if (format === 'bumper' || duration <= 6) {
      return {
        hook: '0-2s',
        problem: '2-3s',
        solution: '3-5s',
        cta: '5-6s',
      };
    }

    if (duration === 15) {
      return {
        hook: '0-3s',
        problem: '3-6s',
        solution: '6-12s',
        cta: '12-15s',
      };
    }

    if (duration === 30) {
      return {
        hook: '0-3s',
        problem: '3-10s',
        solution: '10-25s',
        cta: '25-30s',
      };
    }

    // 60 seconds
    return {
      hook: '0-5s',
      problem: '5-20s',
      solution: '20-50s',
      cta: '50-60s',
    };
  }

  private generateId(prefix: string): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `${prefix}_${timestamp}_${random}`;
  }
}

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Creates a new CreativeGenerator instance.
 */
export function createCreativeGenerator(config?: CreativeGeneratorConfig): CreativeGenerator {
  return new CreativeGenerator(config);
}

/**
 * Quick creative generation from a brief.
 */
export async function generateCreative(
  brief: BriefCard,
  brandVoice: BrandVoice,
  options: GenOptions,
  env: Env,
  config?: CreativeGeneratorConfig
): Promise<CreativeSet> {
  const generator = new CreativeGenerator(config);
  return generator.generateFromBrief(brief, brandVoice, options, env);
}
