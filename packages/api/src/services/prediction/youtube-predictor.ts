/**
 * YouTube Ad Predictor
 *
 * Pre-production prediction for YouTube and Google Display ad concepts.
 * Evaluates TrueView In-Stream, Bumper 6s, Discovery, Shorts, and Google Display formats.
 */

// ============================================================================
// TYPES
// ============================================================================

/** YouTube ad format types */
export type YouTubeFormat =
  | 'trueview_instream'
  | 'bumper_6s'
  | 'discovery'
  | 'shorts'
  | 'google_display';

/** Skip rate estimate for skippable ads */
export interface SkipRateEstimate {
  /** Probability of skip (0-1) */
  skipProbability: number;
  /** Estimated skip timestamp in seconds */
  likelySkipSecond: number;
  /** Key factors contributing to skip risk */
  skipRiskFactors: string[];
  /** Recommendations to reduce skip rate */
  recommendations: string[];
  /** Confidence in estimate (0-1) */
  confidence: number;
}

/** View through rate prediction */
export interface ViewThroughRatePrediction {
  /** Estimated VTR (0-1) */
  vtr: number;
  /** VTR percentile compared to category benchmarks */
  percentileRank: number;
  /** Factors positively influencing VTR */
  positiveFactors: string[];
  /** Factors negatively influencing VTR */
  negativeFactors: string[];
  /** Confidence in prediction (0-1) */
  confidence: number;
}

/** Thumbnail click appeal score */
export interface ThumbnailScore {
  /** Overall click appeal (0-100) */
  clickAppeal: number;
  /** Clarity score - is the message clear? */
  clarity: number;
  /** Curiosity score - does it create intrigue? */
  curiosity: number;
  /** Brand visibility score */
  brandVisibility: number;
  /** Mobile optimization score */
  mobileOptimized: number;
  /** Improvement suggestions */
  suggestions: string[];
}

/** YouTube-specific prediction output */
export interface YouTubePrediction {
  /** Unique prediction ID */
  id: string;
  /** Format evaluated */
  format: YouTubeFormat;
  /** Overall score (0-100) */
  overallScore: number;
  /** Hook quality score (first 5 seconds) */
  hookQuality: number;
  /** Music mood match score */
  musicMoodMatch: number;
  /** Pacing score */
  pacingScore: number;
  /** Mobile-first optimization score */
  mobileFirst: number;
  /** Skip rate estimate (for skippable formats) */
  skipRateEstimate?: SkipRateEstimate;
  /** View through rate prediction */
  vtrPrediction: ViewThroughRatePrediction;
  /** Thumbnail score (for Discovery format) */
  thumbnailScore?: ThumbnailScore;
  /** Platform-specific recommendations */
  platformRecommendations: string[];
  /** Predicted CPV range in INR */
  estimatedCpvRange: { min: number; max: number };
  /** Confidence in prediction (0-1) */
  confidence: number;
  /** Raw LLM reasoning */
  reasoning: string;
}

/** Google Display prediction output */
export interface DisplayPrediction {
  /** Unique prediction ID */
  id: string;
  /** Headline combinations evaluated */
  headlines: string[];
  /** Description combinations evaluated */
  descriptions: string[];
  /** Image description evaluated */
  imageDescription: string;
  /** Overall score (0-100) */
  overallScore: number;
  /** Banner blindness risk (0-1, lower is better) */
  bannerBlindnessRisk: number;
  /** Responsive element quality scores */
  responsiveQuality: {
    headlines: number;
    descriptions: number;
    images: number;
    overall: number;
  };
  /** Placement fit scores */
  placementFit: {
    gmail: number;
    youtube: number;
    discover: number;
    websites: number;
  };
  /** Top performing combinations */
  topCombinations: Array<{
    headline: string;
    description: string;
    predictedCtr: number;
  }>;
  /** Weak combinations to avoid */
  weakCombinations: Array<{
    headline: string;
    description: string;
    issue: string;
  }>;
  /** Improvement suggestions */
  suggestions: string[];
  /** Estimated CPC range in INR */
  estimatedCpcRange: { min: number; max: number };
  /** Confidence in prediction (0-1) */
  confidence: number;
}

/** Concept input for YouTube prediction */
export interface YouTubeConcept {
  /** Creative theme */
  theme: string;
  /** Creative angle */
  angle: string;
  /** Target audience description */
  targetAudience: string;
  /** YouTube format */
  format: YouTubeFormat;
  /** Hook description (first 5 seconds) */
  hookDescription?: string;
  /** Full script or concept description */
  scriptDescription?: string;
  /** Thumbnail description (for Discovery) */
  thumbnailDescription?: string;
  /** Music/audio mood */
  musicMood?: string;
  /** Video duration in seconds */
  duration?: number;
  /** Brand name */
  brandName?: string;
  /** Category */
  category?: string;
}

/** Environment bindings for CF Workers */
interface Env {
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
}

/** LLM response for YouTube prediction */
interface LLMYouTubeResponse {
  hookQuality: number;
  musicMoodMatch: number;
  pacingScore: number;
  mobileFirst: number;
  skipProbability: number;
  likelySkipSecond: number;
  skipRiskFactors: string[];
  skipRecommendations: string[];
  vtr: number;
  vtrPositiveFactors: string[];
  vtrNegativeFactors: string[];
  platformRecommendations: string[];
  reasoning: string;
  confidence: number;
}

/** LLM response for skip rate estimation */
interface LLMSkipRateResponse {
  skipProbability: number;
  likelySkipSecond: number;
  riskFactors: string[];
  recommendations: string[];
  confidence: number;
}

/** LLM response for VTR prediction */
interface LLMVTRResponse {
  vtr: number;
  percentileRank: number;
  positiveFactors: string[];
  negativeFactors: string[];
  confidence: number;
}

/** LLM response for thumbnail scoring */
interface LLMThumbnailResponse {
  clickAppeal: number;
  clarity: number;
  curiosity: number;
  brandVisibility: number;
  mobileOptimized: number;
  suggestions: string[];
}

/** LLM response for Display prediction */
interface LLMDisplayResponse {
  overallScore: number;
  bannerBlindnessRisk: number;
  headlineQuality: number;
  descriptionQuality: number;
  imageQuality: number;
  gmailFit: number;
  youtubeFit: number;
  discoverFit: number;
  websitesFit: number;
  topCombinations: Array<{
    headline: string;
    description: string;
    predictedCtr: number;
  }>;
  weakCombinations: Array<{
    headline: string;
    description: string;
    issue: string;
  }>;
  suggestions: string[];
  confidence: number;
}

/** Configuration for YouTubeAdPredictor */
export interface YouTubeAdPredictorConfig {
  /** LLM model to use */
  model?: 'gpt-4o' | 'gpt-4o-mini' | 'claude-3-5-sonnet-20241022';
  /** OpenAI API key override */
  openaiApiKey?: string;
  /** Anthropic API key override */
  anthropicApiKey?: string;
}

// ============================================================================
// CONSTANTS
// ============================================================================

/** CPV benchmarks by format (INR) */
const CPV_BENCHMARKS: Record<YouTubeFormat, { min: number; max: number }> = {
  trueview_instream: { min: 0.5, max: 2.5 },
  bumper_6s: { min: 0.15, max: 0.6 },
  discovery: { min: 1.0, max: 4.0 },
  shorts: { min: 0.3, max: 1.5 },
  google_display: { min: 0.1, max: 0.5 },
};

/** VTR benchmarks by format */
const VTR_BENCHMARKS: Record<YouTubeFormat, number> = {
  trueview_instream: 0.25,
  bumper_6s: 0.95,
  discovery: 0.40,
  shorts: 0.35,
  google_display: 0.0, // N/A for display
};

/** CPC benchmarks for Display (INR) */
const DISPLAY_CPC_BENCHMARK = { min: 2.0, max: 15.0 };

// ============================================================================
// YOUTUBE AD PREDICTOR CLASS
// ============================================================================

/**
 * YouTubeAdPredictor evaluates YouTube ad concepts before production.
 *
 * Supports:
 * - TrueView In-Stream (skippable)
 * - Bumper 6s (non-skippable)
 * - Discovery (thumbnail + headline)
 * - Shorts (vertical, up to 60s)
 * - Google Display (responsive)
 *
 * @example
 * ```ts
 * const predictor = new YouTubeAdPredictor();
 * const prediction = await predictor.predictYouTubeAd({
 *   theme: 'Natural Wellness',
 *   angle: 'Science meets Ayurveda',
 *   targetAudience: 'Health-conscious millennials',
 *   format: 'trueview_instream',
 *   hookDescription: 'Doctor explaining traditional herbs with modern research',
 *   duration: 30,
 * }, env);
 * ```
 */
export class YouTubeAdPredictor {
  private readonly model: string;
  private readonly openaiApiKey: string | undefined;
  private readonly anthropicApiKey: string | undefined;

  constructor(config: YouTubeAdPredictorConfig = {}) {
    this.model = config.model ?? 'gpt-4o-mini';
    this.openaiApiKey = config.openaiApiKey;
    this.anthropicApiKey = config.anthropicApiKey;
  }

  /**
   * Predicts YouTube ad performance for a concept.
   *
   * @param concept - Ad concept details
   * @param env - Cloudflare Workers environment bindings
   * @returns YouTubePrediction with scores and recommendations
   */
  async predictYouTubeAd(concept: YouTubeConcept, env: Env): Promise<YouTubePrediction> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const prompt = this.buildYouTubePredictionPrompt(concept);
    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseYouTubeResponse(response);

    // Calculate overall score
    const overallScore = this.calculateOverallScore(parsed, concept.format);

    // Build skip rate estimate for skippable formats
    let skipRateEstimate: SkipRateEstimate | undefined;
    if (concept.format === 'trueview_instream' || concept.format === 'shorts') {
      skipRateEstimate = {
        skipProbability: this.clamp(parsed.skipProbability, 0, 1),
        likelySkipSecond: Math.max(5, Math.min(30, parsed.likelySkipSecond)),
        skipRiskFactors: parsed.skipRiskFactors,
        recommendations: parsed.skipRecommendations,
        confidence: this.clamp(parsed.confidence, 0, 1),
      };
    }

    // Build VTR prediction
    const vtrBenchmark = VTR_BENCHMARKS[concept.format];
    const vtrPrediction: ViewThroughRatePrediction = {
      vtr: this.clamp(parsed.vtr, 0, 1),
      percentileRank: this.calculateVTRPercentile(parsed.vtr, vtrBenchmark),
      positiveFactors: parsed.vtrPositiveFactors,
      negativeFactors: parsed.vtrNegativeFactors,
      confidence: this.clamp(parsed.confidence, 0, 1),
    };

    // Build thumbnail score for discovery format
    let thumbnailScore: ThumbnailScore | undefined;
    if (concept.format === 'discovery' && concept.thumbnailDescription) {
      thumbnailScore = await this.scoreThumbnail(concept.thumbnailDescription, env);
    }

    // Estimate CPV range based on score
    const cpvBase = CPV_BENCHMARKS[concept.format];
    const scoreMultiplier = 1 - (overallScore / 200); // Higher score = lower CPV
    const estimatedCpvRange = {
      min: Math.round(cpvBase.min * scoreMultiplier * 100) / 100,
      max: Math.round(cpvBase.max * scoreMultiplier * 100) / 100,
    };

    return {
      id: this.generateId(),
      format: concept.format,
      overallScore,
      hookQuality: this.clamp(parsed.hookQuality, 0, 100),
      musicMoodMatch: this.clamp(parsed.musicMoodMatch, 0, 100),
      pacingScore: this.clamp(parsed.pacingScore, 0, 100),
      mobileFirst: this.clamp(parsed.mobileFirst, 0, 100),
      skipRateEstimate,
      vtrPrediction,
      thumbnailScore,
      platformRecommendations: parsed.platformRecommendations,
      estimatedCpvRange,
      confidence: this.clamp(parsed.confidence, 0, 1),
      reasoning: parsed.reasoning,
    };
  }

  /**
   * Estimates skip rate for a video ad hook.
   *
   * @param hookDescription - Description of the first 5 seconds
   * @param audience - Target audience description
   * @returns SkipRateEstimate with probability and recommendations
   */
  async estimateSkipRate(
    hookDescription: string,
    audience: string,
    env: Env
  ): Promise<SkipRateEstimate> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const prompt = `You are a YouTube advertising expert analyzing skip behavior.

## HOOK DESCRIPTION
${hookDescription}

## TARGET AUDIENCE
${audience}

## TASK
Analyze the hook (first 5 seconds) and predict skip behavior.

Consider:
1. Immediate relevance to viewer
2. Curiosity/intrigue created
3. Visual/audio impact
4. Brand reveal timing
5. Promise of value

Respond ONLY with valid JSON:
{
  "skipProbability": <number 0-1>,
  "likelySkipSecond": <number 5-30>,
  "riskFactors": ["<factor1>", "<factor2>"],
  "recommendations": ["<rec1>", "<rec2>"],
  "confidence": <number 0-1>
}`;

    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseSkipRateResponse(response);

    return {
      skipProbability: this.clamp(parsed.skipProbability, 0, 1),
      likelySkipSecond: Math.max(5, Math.min(30, parsed.likelySkipSecond)),
      skipRiskFactors: parsed.riskFactors,
      recommendations: parsed.recommendations,
      confidence: this.clamp(parsed.confidence, 0, 1),
    };
  }

  /**
   * Predicts view-through rate for a video concept.
   *
   * @param concept - Video concept details
   * @param duration - Video duration in seconds
   * @returns ViewThroughRatePrediction
   */
  async predictViewThroughRate(
    concept: YouTubeConcept,
    duration: number,
    env: Env
  ): Promise<ViewThroughRatePrediction> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const prompt = `You are a YouTube advertising expert predicting view-through rates.

## VIDEO CONCEPT
Theme: ${concept.theme}
Angle: ${concept.angle}
Target Audience: ${concept.targetAudience}
Duration: ${duration} seconds
Format: ${concept.format}
Script/Description: ${concept.scriptDescription ?? 'Not provided'}

## TASK
Predict the view-through rate (percentage of viewers who watch the entire video).

Consider:
1. Content relevance to audience
2. Story arc and pacing
3. Duration appropriateness
4. Hook strength
5. Call-to-action placement
6. Production quality signals

Respond ONLY with valid JSON:
{
  "vtr": <number 0-1>,
  "percentileRank": <number 0-100>,
  "positiveFactors": ["<factor1>", "<factor2>"],
  "negativeFactors": ["<factor1>", "<factor2>"],
  "confidence": <number 0-1>
}`;

    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseVTRResponse(response);

    return {
      vtr: this.clamp(parsed.vtr, 0, 1),
      percentileRank: this.clamp(parsed.percentileRank, 0, 100),
      positiveFactors: parsed.positiveFactors,
      negativeFactors: parsed.negativeFactors,
      confidence: this.clamp(parsed.confidence, 0, 1),
    };
  }

  /**
   * Scores a thumbnail for click appeal.
   *
   * @param thumbnailDescription - Description of the thumbnail
   * @returns ThumbnailScore with dimensional scores
   */
  async scoreThumbnail(thumbnailDescription: string, env: Env): Promise<ThumbnailScore> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const prompt = `You are a YouTube thumbnail optimization expert.

## THUMBNAIL DESCRIPTION
${thumbnailDescription}

## TASK
Score the thumbnail on multiple dimensions for click appeal.

Consider:
1. Clarity - Is the message immediately clear?
2. Curiosity - Does it create intrigue to click?
3. Brand visibility - Is the brand appropriately visible?
4. Mobile optimization - Will it work on small screens?
5. Color contrast and readability
6. Face/emotion presence
7. Text overlay effectiveness

Respond ONLY with valid JSON:
{
  "clickAppeal": <number 0-100>,
  "clarity": <number 0-100>,
  "curiosity": <number 0-100>,
  "brandVisibility": <number 0-100>,
  "mobileOptimized": <number 0-100>,
  "suggestions": ["<suggestion1>", "<suggestion2>", "<suggestion3>"]
}`;

    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseThumbnailResponse(response);

    return {
      clickAppeal: this.clamp(parsed.clickAppeal, 0, 100),
      clarity: this.clamp(parsed.clarity, 0, 100),
      curiosity: this.clamp(parsed.curiosity, 0, 100),
      brandVisibility: this.clamp(parsed.brandVisibility, 0, 100),
      mobileOptimized: this.clamp(parsed.mobileOptimized, 0, 100),
      suggestions: parsed.suggestions,
    };
  }

  /**
   * Predicts Google Display ad performance.
   *
   * @param headlines - Array of headline options (max 5)
   * @param descriptions - Array of description options (max 5)
   * @param imageDesc - Description of the image(s)
   * @returns DisplayPrediction with combination scores
   */
  async predictGoogleDisplay(
    headlines: string[],
    descriptions: string[],
    imageDesc: string,
    env: Env
  ): Promise<DisplayPrediction> {
    const apiKey = this.openaiApiKey ?? env.OPENAI_API_KEY;
    const anthropicKey = this.anthropicApiKey ?? env.ANTHROPIC_API_KEY;

    if (!apiKey && !anthropicKey) {
      throw new Error('No LLM API key configured');
    }

    const prompt = this.buildDisplayPredictionPrompt(headlines, descriptions, imageDesc);
    const response = await this.callLLM(prompt, apiKey, anthropicKey);
    const parsed = this.parseDisplayResponse(response);

    // Calculate estimated CPC range
    const scoreMultiplier = 1 - (parsed.overallScore / 200);
    const estimatedCpcRange = {
      min: Math.round(DISPLAY_CPC_BENCHMARK.min * scoreMultiplier * 100) / 100,
      max: Math.round(DISPLAY_CPC_BENCHMARK.max * scoreMultiplier * 100) / 100,
    };

    return {
      id: this.generateId(),
      headlines,
      descriptions,
      imageDescription: imageDesc,
      overallScore: this.clamp(parsed.overallScore, 0, 100),
      bannerBlindnessRisk: this.clamp(parsed.bannerBlindnessRisk, 0, 1),
      responsiveQuality: {
        headlines: this.clamp(parsed.headlineQuality, 0, 100),
        descriptions: this.clamp(parsed.descriptionQuality, 0, 100),
        images: this.clamp(parsed.imageQuality, 0, 100),
        overall: this.clamp(
          (parsed.headlineQuality + parsed.descriptionQuality + parsed.imageQuality) / 3,
          0,
          100
        ),
      },
      placementFit: {
        gmail: this.clamp(parsed.gmailFit, 0, 100),
        youtube: this.clamp(parsed.youtubeFit, 0, 100),
        discover: this.clamp(parsed.discoverFit, 0, 100),
        websites: this.clamp(parsed.websitesFit, 0, 100),
      },
      topCombinations: parsed.topCombinations.slice(0, 5),
      weakCombinations: parsed.weakCombinations.slice(0, 3),
      suggestions: parsed.suggestions,
      estimatedCpcRange,
      confidence: this.clamp(parsed.confidence, 0, 1),
    };
  }

  // ===========================================================================
  // PRIVATE METHODS
  // ===========================================================================

  private buildYouTubePredictionPrompt(concept: YouTubeConcept): string {
    return `You are a YouTube advertising expert evaluating ad concepts before production.

## AD CONCEPT
Theme: ${concept.theme}
Angle: ${concept.angle}
Target Audience: ${concept.targetAudience}
Format: ${concept.format}
Duration: ${concept.duration ?? 'Not specified'} seconds
Brand: ${concept.brandName ?? 'Not specified'}
Category: ${concept.category ?? 'Not specified'}

Hook (first 5 seconds): ${concept.hookDescription ?? 'Not provided'}
Full Script/Description: ${concept.scriptDescription ?? 'Not provided'}
Music Mood: ${concept.musicMood ?? 'Not specified'}
Thumbnail: ${concept.thumbnailDescription ?? 'Not provided'}

## YOUTUBE-SPECIFIC SIGNALS TO EVALUATE
1. First 5 Seconds Hook Quality - Critical for TrueView ads
2. Music Mood Match - Does audio complement the message?
3. Pacing - Is it appropriate for the format and platform?
4. Mobile-First - Will it work on small screens without sound?

## FORMAT-SPECIFIC CONSIDERATIONS
- TrueView In-Stream: Skippable after 5s, need strong hook
- Bumper 6s: Non-skippable, every frame counts
- Discovery: Thumbnail and title drive clicks
- Shorts: Vertical, native, entertainment-first
- Google Display: Banner blindness risk, responsive elements

## TASK
Evaluate this concept and provide predictions.

Respond ONLY with valid JSON:
{
  "hookQuality": <number 0-100>,
  "musicMoodMatch": <number 0-100>,
  "pacingScore": <number 0-100>,
  "mobileFirst": <number 0-100>,
  "skipProbability": <number 0-1>,
  "likelySkipSecond": <number 5-30>,
  "skipRiskFactors": ["<factor1>", "<factor2>"],
  "skipRecommendations": ["<rec1>", "<rec2>"],
  "vtr": <number 0-1>,
  "vtrPositiveFactors": ["<factor1>", "<factor2>"],
  "vtrNegativeFactors": ["<factor1>", "<factor2>"],
  "platformRecommendations": ["<rec1>", "<rec2>", "<rec3>"],
  "reasoning": "<2-3 sentences explaining the evaluation>",
  "confidence": <number 0-1>
}`;
  }

  private buildDisplayPredictionPrompt(
    headlines: string[],
    descriptions: string[],
    imageDesc: string
  ): string {
    return `You are a Google Display advertising expert evaluating responsive ad assets.

## HEADLINES (max 30 characters each)
${headlines.map((h, i) => `${i + 1}. "${h}"`).join('\n')}

## DESCRIPTIONS (max 90 characters each)
${descriptions.map((d, i) => `${i + 1}. "${d}"`).join('\n')}

## IMAGE DESCRIPTION
${imageDesc}

## GOOGLE DISPLAY SIGNALS TO EVALUATE
1. Banner Blindness Risk - Will users scroll past?
2. Headline Quality - Clear, compelling, varied?
3. Description Quality - Value prop clear?
4. Responsive Element Quality - Work together in any combination?
5. Placement Fit - Gmail, YouTube, Discover, Websites

## TASK
Evaluate these assets and predict performance.

Respond ONLY with valid JSON:
{
  "overallScore": <number 0-100>,
  "bannerBlindnessRisk": <number 0-1>,
  "headlineQuality": <number 0-100>,
  "descriptionQuality": <number 0-100>,
  "imageQuality": <number 0-100>,
  "gmailFit": <number 0-100>,
  "youtubeFit": <number 0-100>,
  "discoverFit": <number 0-100>,
  "websitesFit": <number 0-100>,
  "topCombinations": [
    {"headline": "<headline>", "description": "<description>", "predictedCtr": <number 0-1>}
  ],
  "weakCombinations": [
    {"headline": "<headline>", "description": "<description>", "issue": "<issue>"}
  ],
  "suggestions": ["<suggestion1>", "<suggestion2>"],
  "confidence": <number 0-1>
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
            content: 'You are a YouTube and Google Display advertising expert. Respond only with valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 1000,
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
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }],
        system: 'You are a YouTube and Google Display advertising expert. Respond only with valid JSON.',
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

  private parseYouTubeResponse(content: string): LLMYouTubeResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr) as Partial<LLMYouTubeResponse>;

      return {
        hookQuality: typeof parsed.hookQuality === 'number' ? parsed.hookQuality : 50,
        musicMoodMatch: typeof parsed.musicMoodMatch === 'number' ? parsed.musicMoodMatch : 50,
        pacingScore: typeof parsed.pacingScore === 'number' ? parsed.pacingScore : 50,
        mobileFirst: typeof parsed.mobileFirst === 'number' ? parsed.mobileFirst : 50,
        skipProbability: typeof parsed.skipProbability === 'number' ? parsed.skipProbability : 0.5,
        likelySkipSecond: typeof parsed.likelySkipSecond === 'number' ? parsed.likelySkipSecond : 5,
        skipRiskFactors: Array.isArray(parsed.skipRiskFactors) ? parsed.skipRiskFactors : [],
        skipRecommendations: Array.isArray(parsed.skipRecommendations) ? parsed.skipRecommendations : [],
        vtr: typeof parsed.vtr === 'number' ? parsed.vtr : 0.25,
        vtrPositiveFactors: Array.isArray(parsed.vtrPositiveFactors) ? parsed.vtrPositiveFactors : [],
        vtrNegativeFactors: Array.isArray(parsed.vtrNegativeFactors) ? parsed.vtrNegativeFactors : [],
        platformRecommendations: Array.isArray(parsed.platformRecommendations) ? parsed.platformRecommendations : [],
        reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '',
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
      };
    } catch {
      return {
        hookQuality: 50,
        musicMoodMatch: 50,
        pacingScore: 50,
        mobileFirst: 50,
        skipProbability: 0.5,
        likelySkipSecond: 5,
        skipRiskFactors: [],
        skipRecommendations: [],
        vtr: 0.25,
        vtrPositiveFactors: [],
        vtrNegativeFactors: [],
        platformRecommendations: [],
        reasoning: 'Failed to parse response',
        confidence: 0.1,
      };
    }
  }

  private parseSkipRateResponse(content: string): LLMSkipRateResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr) as Partial<LLMSkipRateResponse>;

      return {
        skipProbability: typeof parsed.skipProbability === 'number' ? parsed.skipProbability : 0.5,
        likelySkipSecond: typeof parsed.likelySkipSecond === 'number' ? parsed.likelySkipSecond : 5,
        riskFactors: Array.isArray(parsed.riskFactors) ? parsed.riskFactors : [],
        recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
      };
    } catch {
      return {
        skipProbability: 0.5,
        likelySkipSecond: 5,
        riskFactors: [],
        recommendations: [],
        confidence: 0.1,
      };
    }
  }

  private parseVTRResponse(content: string): LLMVTRResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr) as Partial<LLMVTRResponse>;

      return {
        vtr: typeof parsed.vtr === 'number' ? parsed.vtr : 0.25,
        percentileRank: typeof parsed.percentileRank === 'number' ? parsed.percentileRank : 50,
        positiveFactors: Array.isArray(parsed.positiveFactors) ? parsed.positiveFactors : [],
        negativeFactors: Array.isArray(parsed.negativeFactors) ? parsed.negativeFactors : [],
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
      };
    } catch {
      return {
        vtr: 0.25,
        percentileRank: 50,
        positiveFactors: [],
        negativeFactors: [],
        confidence: 0.1,
      };
    }
  }

  private parseThumbnailResponse(content: string): LLMThumbnailResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr) as Partial<LLMThumbnailResponse>;

      return {
        clickAppeal: typeof parsed.clickAppeal === 'number' ? parsed.clickAppeal : 50,
        clarity: typeof parsed.clarity === 'number' ? parsed.clarity : 50,
        curiosity: typeof parsed.curiosity === 'number' ? parsed.curiosity : 50,
        brandVisibility: typeof parsed.brandVisibility === 'number' ? parsed.brandVisibility : 50,
        mobileOptimized: typeof parsed.mobileOptimized === 'number' ? parsed.mobileOptimized : 50,
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
      };
    } catch {
      return {
        clickAppeal: 50,
        clarity: 50,
        curiosity: 50,
        brandVisibility: 50,
        mobileOptimized: 50,
        suggestions: [],
      };
    }
  }

  private parseDisplayResponse(content: string): LLMDisplayResponse {
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
        content.match(/```\s*([\s\S]*?)\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1]! : content;
      const parsed = JSON.parse(jsonStr) as Partial<LLMDisplayResponse>;

      return {
        overallScore: typeof parsed.overallScore === 'number' ? parsed.overallScore : 50,
        bannerBlindnessRisk: typeof parsed.bannerBlindnessRisk === 'number' ? parsed.bannerBlindnessRisk : 0.5,
        headlineQuality: typeof parsed.headlineQuality === 'number' ? parsed.headlineQuality : 50,
        descriptionQuality: typeof parsed.descriptionQuality === 'number' ? parsed.descriptionQuality : 50,
        imageQuality: typeof parsed.imageQuality === 'number' ? parsed.imageQuality : 50,
        gmailFit: typeof parsed.gmailFit === 'number' ? parsed.gmailFit : 50,
        youtubeFit: typeof parsed.youtubeFit === 'number' ? parsed.youtubeFit : 50,
        discoverFit: typeof parsed.discoverFit === 'number' ? parsed.discoverFit : 50,
        websitesFit: typeof parsed.websitesFit === 'number' ? parsed.websitesFit : 50,
        topCombinations: Array.isArray(parsed.topCombinations) ? parsed.topCombinations : [],
        weakCombinations: Array.isArray(parsed.weakCombinations) ? parsed.weakCombinations : [],
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
      };
    } catch {
      return {
        overallScore: 50,
        bannerBlindnessRisk: 0.5,
        headlineQuality: 50,
        descriptionQuality: 50,
        imageQuality: 50,
        gmailFit: 50,
        youtubeFit: 50,
        discoverFit: 50,
        websitesFit: 50,
        topCombinations: [],
        weakCombinations: [],
        suggestions: [],
        confidence: 0.1,
      };
    }
  }

  private calculateOverallScore(response: LLMYouTubeResponse, format: YouTubeFormat): number {
    // Weights vary by format
    const weights: Record<string, number> = {
      trueview_instream: 0.4, // hookQuality weight
      bumper_6s: 0.2,
      discovery: 0.2,
      shorts: 0.35,
      google_display: 0.1,
    };

    const hookWeight = weights[format] ?? 0.25;
    const musicWeight = format === 'bumper_6s' ? 0.2 : 0.15;
    const pacingWeight = format === 'bumper_6s' ? 0.3 : 0.2;
    const mobileWeight = format === 'shorts' ? 0.3 : 0.2;
    const remainingWeight = 1 - hookWeight - musicWeight - pacingWeight - mobileWeight;

    // VTR contributes to remaining weight
    const vtrScore = response.vtr * 100;

    const score =
      response.hookQuality * hookWeight +
      response.musicMoodMatch * musicWeight +
      response.pacingScore * pacingWeight +
      response.mobileFirst * mobileWeight +
      vtrScore * remainingWeight;

    return Math.round(this.clamp(score, 0, 100) * 10) / 10;
  }

  private calculateVTRPercentile(vtr: number, benchmark: number): number {
    if (benchmark === 0) return 50;
    const ratio = vtr / benchmark;
    // Convert to percentile (ratio of 1 = 50th percentile)
    const percentile = 50 + (ratio - 1) * 50;
    return Math.round(this.clamp(percentile, 0, 100));
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  private generateId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `ytpred_${timestamp}_${random}`;
  }
}

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Creates a new YouTubeAdPredictor instance.
 */
export function createYouTubePredictor(config?: YouTubeAdPredictorConfig): YouTubeAdPredictor {
  return new YouTubeAdPredictor(config);
}

/**
 * Quick prediction for a YouTube ad concept.
 */
export async function predictYouTubeAd(
  concept: YouTubeConcept,
  env: Env,
  config?: YouTubeAdPredictorConfig
): Promise<YouTubePrediction> {
  const predictor = new YouTubeAdPredictor(config);
  return predictor.predictYouTubeAd(concept, env);
}

/**
 * Quick prediction for Google Display ads.
 */
export async function predictGoogleDisplay(
  headlines: string[],
  descriptions: string[],
  imageDesc: string,
  env: Env,
  config?: YouTubeAdPredictorConfig
): Promise<DisplayPrediction> {
  const predictor = new YouTubeAdPredictor(config);
  return predictor.predictGoogleDisplay(headlines, descriptions, imageDesc, env);
}
