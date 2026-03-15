# Viral Analytics Engine

## Overview
The Organic Viral Analytics Engine is implemented under `packages/api/src/routes/organic-viral.ts` plus focused services in `packages/api/src/services/organic-viral/`. It exposes 10 analysis features that help explain why a post is spreading, what creative mechanics are doing the work, and which levers are worth reusing.

At runtime there are two analysis layers:

- Heavyweight feature endpoints such as `POST /api/v1/organic-viral/posts/:id/dna` or `POST /api/v1/organic-viral/posts/:id/sentiment`. These perform the real post-level analyses described below and persist feature-specific records.
- Lightweight batch summaries via `POST /api/v1/organic-viral/posts/:id/analyze-all` and `POST /api/v1/organic-viral/cron/analyze-new`. These do **not** call every heavyweight endpoint. Instead they write heuristic summary rows into `organic_viral_post_analyses` for the same 10 labels: `dna`, `velocity`, `contagion`, `sound`, `decay`, `sentiment`, `hook`, `geo`, `hashtag`, and `timing`.

## Infrastructure

### Batch Analysis
`POST /api/v1/organic-viral/posts/:id/analyze-all`

- Runs all 10 lightweight heuristic analyses for one post.
- Persists results into `organic_viral_post_analyses`.
- Returns `OrganicViralPostAnalysisResponse` with `completed`, `failed`, per-analysis summaries, and any errors.

### Cron Pipeline
`POST /api/v1/organic-viral/cron/analyze-new`

- Finds posts in the org that have fewer than 10 completed lightweight analyses.
- Runs the same heuristic `analyze-all` flow for up to 20 posts per request.
- Returns counts plus per-post success or failure results.

### Database Migration
`packages/api/migrations/0003_viral_analytics.sql`

- Adds `fb_organic_posts.perceptual_hash`.
- Creates 9 analytics tables and 9 indexes:
  `viral_dna`, `velocity_snapshots`, `sound_genome`, `engagement_snapshots`, `comment_sentiment`, `hook_patterns`, `geo_arbitrage`, `hashtag_velocity`, `algo_timing`.

### Important Schema Notes
The route and service code are the source of truth for behavior, but two features have drifted past the original migration:

- `hashtag_velocity`: the current `hashtags.ts` service reads and writes **org-level aggregate snapshots** with columns such as `org_id`, `total_posts`, `posts_24h`, `velocity`, `delta_24h`, and `trend`. The migration and `packages/api/src/db/viral-analytics.ts` still show an older **post-level** shape.
- `algo_timing`: the current `neon.ts` query layer reads and writes **org/page timing snapshots** with `org_id`, `page_id`, `sample_size`, `heatmap`, `golden_windows`, and `computed_at`. The migration and `packages/api/src/db/viral-analytics.ts` still show an older **post-level** timing table.

The sections below document the implemented API behavior first, then call out the storage model actually used by the code.

---

## 1. Viral DNA Extractor

### What It Does
The Viral DNA Extractor turns a post into a reusable creative fingerprint. It identifies the likely hook type, emotional arc, music mood, text overlay pattern, edit rhythm, and any keyframe beats the model can infer from the available evidence.

It is designed to answer: "What repeatable creative pattern made this post work?" rather than "What is every detail in the video?"

### How It Works
The endpoint is `POST /api/v1/organic-viral/posts/:id/dna`. The route loads the post, builds a `postSnapshot`, resolves `sourceVideoUrl` from `r2VideoUrl`, `mediaUrl`, or `postUrl`, and sends a multimodal JSON-generation prompt through `createLLMClient(...)`.

Technical details:

- Provider selection comes from `env.LLM_PROVIDER` when set to `openai` or `anthropic`; otherwise `createLLMClient` chooses its default provider/fallback chain.
- The model sees post metadata plus the thumbnail as an `image_url` when available.
- The prompt asks for strict JSON with: `hookType`, `musicMood`, `textOverlayPattern`, `emotionalArc`, `cutRhythm`, `analysisNotes`, and `keyframes`.
- The result is stored in `viral_dna`, with structured overflow fields placed into the `metadata` JSONB column.
- Implementation note: the current route does **not** invoke `ffmpeg` directly. If frame extraction exists elsewhere in the media pipeline, it is upstream of this route. In the route itself, the LLM mainly reasons over metadata and the thumbnail.

### API Endpoint
```http
POST /api/v1/organic-viral/posts/:id/dna
```

Request body:
```ts
type Request = undefined;
```

Response:
```ts
type Response = ApiResponse<ViralDNA>;

interface ViralDNA {
  id: string;
  orgId: string;
  postId: number;
  hookType: string | null;
  musicMood: string | null;
  textOverlayPattern: string | null;
  emotionalArc: string | null;
  cutRhythm: string | null;
  analysisNotes: string | null;
  sourceVideoUrl: string | null;
  keyframes: Array<{
    index: number;
    timestampSec: number | null;
  }>;
  llmProvider: string | null;
  llmModel: string | null;
  analyzedAt: string;
  createdAt: string;
  updatedAt: string;
}
```

### Database Table
Table: `viral_dna`

- `id`: surrogate key.
- `post_id`: owning post.
- `primary_emotion`: route uses this for the emotional arc fallback.
- `hook_style`: stored hook type.
- `payoff_style`: route currently stores `cutRhythm` here.
- `story_arc`: route currently stores `emotionalArc` here.
- `cta_style`: route currently stores `textOverlayPattern` here.
- `novelty_score`: currently unused by the route.
- `retention_score`: currently unused by the route.
- `metadata`: JSONB for `orgId`, `musicMood`, `textOverlayPattern`, `analysisNotes`, `sourceVideoUrl`, `keyframes`, `llmProvider`, `llmModel`, `analyzedAt`.
- `created_at`, `updated_at`: timestamps.

### Dashboard Integration
The dashboard can surface this as a post detail card with the hook type, mood, emotional arc, and notes. On list views, `FBOrganicPost` can carry `hasViralDna` and `viralDnaHookType`, which makes it easy to badge posts that already have a DNA extraction.

### Use Cases
- A strategist compares the top 20 reels in a niche and notices the same `surprise_reveal` hook plus fast `cutRhythm` across winners.
- A creator wants to remake a viral post without copying it exactly, so they reuse the same emotional arc and text overlay pattern in a new category.

---

## 2. Pre-Viral Radar

### What It Does
Pre-Viral Radar tracks a post's early velocity and estimates whether momentum is still building, already peaking, or starting to decline. It is meant for near-real-time monitoring rather than static postmortems.

The output includes a velocity score, signal type, predicted peak timestamp, and the full bucketed time series that powered the judgment.

### How It Works
The endpoint is `POST /api/v1/organic-viral/posts/:id/velocity`. It inserts a snapshot into `velocity_snapshots`, flooring the current time to the nearest 15-minute bucket via `floorToQuarterHour(...)`.

Technical details:

- If `viewsCount` is missing or zero, the route estimates views from likes, comments, shares, and raw engagement.
- `buildVelocityRadar(...)` chooses `views` or `likes` as the tracking signal depending on available data.
- Recent and older slopes are estimated with linear regression on the time series.
- A logistic growth fit is attempted by sweeping candidate carrying capacities and selecting the fit with the lowest RMSE.
- The radar infers `rising`, `peaking`, or `declining` from sample count, slope changes, saturation, and current value.

### API Endpoint
```http
POST /api/v1/organic-viral/posts/:id/velocity
```

Request body:
```ts
interface Request {
  likesCount?: number;
  viewsCount?: number;
}
```

Response:
```ts
type Response = ApiResponse<OrganicViralVelocityRadar>;

interface OrganicViralVelocityRadar {
  postId: number;
  velocityScore: number;
  predictedPeak: string | null;
  phase: 'rising' | 'peaking' | 'declining';
  signal: 'views' | 'likes';
  currentLikesCount: number;
  currentViewsCount: number;
  viewsEstimated: boolean;
  sampleCount: number;
  lastSnapshotAt: string | null;
  snapshots: OrganicViralVelocitySnapshot[];
}

interface OrganicViralVelocitySnapshot {
  id: number;
  orgId: string;
  postId: number;
  likesCount: number;
  viewsCount: number;
  bucketAt: string;
  capturedAt: string;
}
```

### Database Table
Table: `velocity_snapshots`

- `id`: surrogate key.
- `post_id`: owning post.
- `snapshot_at`: normalized 15-minute bucket.
- `minutes_since_publish`: minutes since `postedAt` when known.
- `views_count`, `likes_count`, `comments_count`, `shares_count`, `saves_count`: captured engagement state.
- `velocity_score`: available column but the current route computes the radar in memory and does not write this field.
- `created_at`: insertion time.

### Dashboard Integration
This powers a "momentum" widget: a small trend chart, current phase badge, signal source, and predicted peak time. Because snapshots are stored over time, the dashboard can show whether a post is accelerating fast enough to merit boosting or creative follow-ons.

### Use Cases
- A social team checks 90 minutes after publishing to decide whether to repost to Stories or allocate paid support.
- An analyst compares several posts from the same page and sees which one is entering the `peaking` phase fastest.

---

## 3. Cross-Platform Contagion Map

### What It Does
The Contagion Map looks for near-duplicate creative assets across posts and turns them into a timeline of where the content appeared first and how it spread. It answers whether a post is a likely origin, a mirror, or part of a broader repost cascade.

The output highlights the number of mirrors, the platforms involved, and the migration path across page and platform boundaries.

### How It Works
The endpoint is `GET /api/v1/organic-viral/posts/:id/contagion`. It ensures the source post has a perceptual hash and then compares it against other posts in the same org that already have hashes.

Technical details:

- `generatePerceptualHashFromImageUrl(...)` downloads the thumbnail, resizes it to a 9x8 grayscale grid with Jimp, and computes a 64-bit dHash.
- `hammingDistance(...)` compares hashes bitwise.
- The route treats posts with distance `< 10` as similar mirrors.
- `buildContagionMap(...)` sorts source and mirrors into a timeline, infers platforms from URLs, and summarizes platform migration history.
- Persistence is minimal: the only dedicated storage is `fb_organic_posts.perceptual_hash`.

### API Endpoint
```http
GET /api/v1/organic-viral/posts/:id/contagion
```

Request body:
```ts
type Request = undefined;
```

Response:
```ts
type Response = ApiResponse<{
  post: FBOrganicPost;
  contagion_map: ContagionMap;
}>;

interface ContagionMap {
  perceptualHash: string | null;
  hammingThreshold: number;
  mirrorsCount: number;
  firstSeenAt: string | null;
  latestSeenAt: string | null;
  platforms: string[];
  platformMigrationTimeline: PlatformMigrationEntry[];
  timeline: ContagionTimelineEntry[];
}

interface PlatformMigrationEntry {
  platform: string;
  firstSeenAt: string;
  latestSeenAt: string;
  postCount: number;
  pageNames: string[];
  postIds: number[];
}

interface ContagionTimelineEntry {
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
```

### Database Table
Storage is split:

- `fb_organic_posts.perceptual_hash`: the cached dHash for the post thumbnail.
- `monitored_fb_pages.page_name`: used when building human-readable timeline entries.

There is **no separate contagion table** in the current implementation.

### Dashboard Integration
The dashboard can render this as a mirror count badge plus a timeline view showing when the creative appeared on Facebook, Instagram, TikTok, YouTube, or X. The most important visible signal is usually `mirrorsCount`, because it can also be attached back onto `FBOrganicPost`.

### Use Cases
- A researcher confirms that a high-performing reel is actually a second-wave repost of an earlier creative from another page.
- A brand identifies that a visual format is leaking from Facebook into TikTok and decides to localize the concept before competitors copy it further.

---

## 4. Sound Genome Tagger

### What It Does
The Sound Genome Tagger classifies the audio layer of a post: BPM, genre, mood, whether the sound looks trending, and a compact summary of why the audio matters. It helps separate music-led winners from posts whose performance is mainly visual or copy-driven.

It is especially useful for short-form video where music choice carries format and pacing cues.

### How It Works
The endpoint is `POST /api/v1/organic-viral/posts/:id/sound-genome`. It first checks whether a stored `sound_genome` record already exists, then analyzes the post audio through one of two paths.

Technical details:

- Preferred path: call an external analyzer at `SOUND_GENOME_ANALYZER_URL`, or derive one from `SCRAPER_ENDPOINT_URL + /sound-genome`.
- Fallback path: if the post exposes a direct `.mp3` or `.wav` URL and `OPENAI_API_KEY` is present, send the audio bytes to `gpt-audio-mini`.
- The analyzer returns `bpm`, `genre`, `mood`, `trendingSound`, `confidence`, `summary`, and a freeform `analysis` object.
- The route maps these into the legacy `sound_genome` table shape; the richer fields live in `metadata`.

### API Endpoint
```http
POST /api/v1/organic-viral/posts/:id/sound-genome
```

Request body:
```ts
type Request = undefined;
```

Response:
```ts
type Response = ApiResponse<SoundGenome>;

interface SoundGenome {
  id: string;
  orgId: string;
  postId: number;
  sourceUrl: string | null;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  bpm: number | null;
  genre: string | null;
  mood: string | null;
  trendingSound: boolean | null;
  confidence: number | null;
  summary: string | null;
  analysis: Record<string, unknown>;
  error: string | null;
  audioExtractedAt: string | null;
  analyzedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```

### Database Table
Table: `sound_genome`

- `id`: surrogate key.
- `post_id`: owning post.
- `sound_name`: route currently stores the analyzer summary here.
- `sound_creator`: route currently stores the mood here.
- `sound_url`: original or extracted audio URL.
- `sound_type`: route currently stores the genre here.
- `bpm`: detected BPM.
- `duration_sec`: available column, not populated by the current route.
- `is_original_audio`: route currently writes `trendingSound ?? false` here, so the column is being used as a boolean audio flag rather than a strict "original audio" field.
- `usage_count`: available column, not populated by the current route.
- `metadata`: JSONB for `mood`, `trendingSound`, `confidence`, `summary`, `analysis`, `audioExtractedAt`, `analyzedAt`.
- `created_at`, `updated_at`: timestamps.

### Dashboard Integration
This fits naturally into a sound card on the post detail page: BPM, genre, mood, trending/non-trending flag, and an expandable reasoning block. On list views, attaching `soundGenome` to `FBOrganicPost` lets teams filter for audio-led winners.

### Use Cases
- A creator finds that fast BPM, high-energy sounds dominate a category and uses that insight to re-edit the next batch of reels.
- A strategist spots that a post won despite a non-trending sound, which suggests the hook or visual format matters more than soundtrack virality.

---

## 5. Engagement Decay Half-Life

### What It Does
The Decay analysis estimates how quickly a post's engagement momentum is fading. It classifies posts as `flash`, `standard`, or `evergreen`, making it easier to separate spike-driven content from assets with a durable tail.

It is not just a count of total engagement; it models the rate at which new engagement is arriving over time.

### How It Works
The endpoint is `GET /api/v1/organic-viral/posts/:id/decay`. If the post has no stored `engagement_snapshots`, the route seeds one using the current likes, comments, shares, and viral score.

Technical details:

- `buildDecayAnalysis(...)` converts snapshots into points with `ageHours`, `engagementDelta`, and `engagementRatePerHour`.
- It then fits an exponential decay model by regressing `log(engagementRatePerHour)` against `ageHours`.
- `lambda = -slope`, and `halfLifeHours = ln(2) / lambda`.
- Classification is rule-based:
  `flash` if `< 12h`, `standard` if `12-48h`, `evergreen` if `> 48h`.
- The output also includes `predictedRatePerHour` for each point when the fit succeeds.

### API Endpoint
```http
GET /api/v1/organic-viral/posts/:id/decay
```

Request body:
```ts
type Request = undefined;
```

Response:
```ts
type Response = ApiResponse<OrganicViralDecayAnalysis>;

interface OrganicViralDecayAnalysis {
  postId: number;
  halfLifeHours: number | null;
  lambda: number | null;
  classification: 'flash' | 'standard' | 'evergreen' | null;
  snapshotCount: number;
  sampleCount: number;
  originAt: string | null;
  latestSnapshotAt: string | null;
  currentRawEngagement: number | null;
  points: OrganicViralDecayPoint[];
}

interface OrganicViralDecayPoint {
  snapshotAt: string;
  ageHours: number;
  rawEngagement: number;
  engagementDelta: number | null;
  engagementRatePerHour: number | null;
  predictedRatePerHour: number | null;
}
```

### Database Table
Table: `engagement_snapshots`

- `id`: surrogate key.
- `post_id`: owning post.
- `snapshot_at`: timestamp of the observation.
- `reactions_count`: current likes/reactions snapshot.
- `comments_count`, `shares_count`, `saves_count`, `views_count`: auxiliary snapshot metrics.
- `engagement_rate`: route currently seeds this with `viralScore` on first insert.
- `created_at`: insertion time.

### Dashboard Integration
The dashboard can plot the actual and predicted decay curve, display the half-life prominently, and badge posts as `flash` or `evergreen`. Teams can then decide whether to repurpose a creative immediately or keep milking a long-tail asset.

### Use Cases
- A media planner sees a `flash` post with a 7-hour half-life and decides to capitalize quickly because the window will close soon.
- A content strategist identifies an `evergreen` post with a 60-hour half-life and turns it into a repeatable series.

---

## 6. Comment Sentiment Swarm

### What It Does
Comment Sentiment Swarm analyzes how the audience is reacting inside the comment thread, not just in headline metrics. It reports sentiment distribution, dominant themes, toxicity, and tag-a-friend density.

The tag-a-friend signal is especially useful because it approximates "organic referral pressure" inside the comments.

### How It Works
The endpoint is `POST /api/v1/organic-viral/posts/:id/sentiment`. It optionally accepts `{ force: true }` to bypass cached storage.

Technical details:

- Comments are fetched with `fetchTopPostComments(...)`.
- Preferred fetch path is the configured scraper endpoint.
- Fallback fetch path scrapes public Facebook HTML, `m.facebook.com`, and `mbasic.facebook.com`.
- Up to 50 deduplicated comments are analyzed.
- Classification is heuristic-first using regex patterns for `positive`, `negative`, `neutral`, `thirst`, and `controversial`, plus toxicity and tag-friend detection.
- When available, `gpt-4o-mini` or `claude-haiku-4-5` refines the per-comment labels and theme clusters.
- The rich response includes samples, themes, toxicity notes, and tag-friend examples.
- Persistence is lossy: only positive/neutral/negative ratios, sample size, and top positive/negative themes are stored in `comment_sentiment`.

### API Endpoint
```http
POST /api/v1/organic-viral/posts/:id/sentiment
```

Request body:
```ts
interface Request {
  force?: boolean;
}
```

Response:
```ts
type Response = ApiResponse<OrganicViralCommentSentiment>;

interface OrganicViralCommentSentiment extends CommentSentimentAnalysis {
  id: string;
  postId: number;
  orgId: string;
  pageId: string;
  createdAt: string;
  updatedAt: string;
}

interface CommentSentimentAnalysis {
  distribution: {
    positive: number;
    negative: number;
    neutral: number;
    thirst: number;
    controversial: number;
  };
  themes: Array<{
    label: string;
    count: number;
    sentiment: 'positive' | 'negative' | 'neutral' | 'thirst' | 'controversial' | 'mixed';
  }>;
  toxicity: {
    score: number;
    level: 'low' | 'moderate' | 'high';
    flaggedCount: number;
    notes: string[];
  };
  tagFriend: {
    density: number;
    signal: 'low' | 'medium' | 'high';
    taggedComments: number;
    totalComments: number;
    examples: string[];
  };
  analyzedComments: number;
  totalComments: number;
  dominantSentiment: 'positive' | 'negative' | 'neutral' | 'thirst' | 'controversial' | 'mixed';
  analyzedAt: string;
  samples: Array<{
    comment: string;
    author: string | null;
    sentiment: 'positive' | 'negative' | 'neutral' | 'thirst' | 'controversial';
    theme: string;
    toxicity: number;
    taggedFriend: boolean;
    likesCount: number | null;
  }>;
  llmModel: string | null;
  source: string;
}
```

### Database Table
Table: `comment_sentiment`

- `id`: surrogate key.
- `post_id`: owning post.
- `positive_ratio`, `neutral_ratio`, `negative_ratio`: stored ratios. Note that `thirst` and `controversial` are returned by the live API but are not persisted in dedicated columns.
- `sentiment_score`: `(positive - negative) / total`.
- `sample_size`: number of analyzed comments.
- `top_positive_themes`, `top_negative_themes`: JSONB arrays of labels.
- `created_at`, `updated_at`: timestamps.

### Dashboard Integration
This supports a detail panel with stacked sentiment bars, theme chips, toxicity notes, and tag-a-friend examples. On list views, `FBOrganicPost.commentSentiment` can expose a summary without loading all comment samples.

### Use Cases
- A brand notices that a post's public metrics look strong but the thread is dominated by `controversial` comments, which changes how they interpret the result.
- A creator sees very high tag-a-friend density and realizes the post is spreading through identity or "this is you" behavior rather than pure likes.

---

## 7. Hook Pattern Matcher

### What It Does
The Hook Pattern Matcher classifies the opening hook of a post into a small strategic taxonomy: `surprise_reveal`, `before_after`, `challenge_dare`, `tutorial`, `emotional`, `comedy`, or `transformation`.

Its goal is to describe the first 3 seconds of the creative in a way that can be reused in briefing and remix workflows.

### How It Works
The endpoint is `POST /api/v1/organic-viral/posts/:id/hook-pattern`. It accepts optional caption and keyframes, but can also fall back to the stored thumbnail when no explicit keyframes are passed.

Technical details:

- `sanitizeKeyframes(...)` keeps only keyframes within the first 3 seconds and caps the set at 6.
- `matchHookPattern(...)` uses `createLLMClient(...)` with `gpt-4o-mini` as the preferred OpenAI model.
- The prompt includes caption text, keyframe descriptions, keyframe text overlays, and up to 4 image URLs.
- The model returns `pattern`, `confidence`, `reasoning`, and `remixAngle`.
- The route persists a simplified version into `hook_patterns`: start at `0ms`, duration `3000ms`, first keyframe text overlay as the `visual_device`, and confidence scaled to `strength_score`.

### API Endpoint
```http
POST /api/v1/organic-viral/posts/:id/hook-pattern
```

Request body:
```ts
interface Request {
  caption?: string | null;
  keyframes?: Array<{
    timestampSec: number;
    imageUrl?: string | null;
    description?: string | null;
    textOverlay?: string | null;
  }>;
}
```

Response:
```ts
type Response = ApiResponse<HookPatternAnalysis>;

interface HookPatternAnalysis {
  id: string;
  orgId: string;
  postId: number;
  pattern:
    | 'surprise_reveal'
    | 'before_after'
    | 'challenge_dare'
    | 'tutorial'
    | 'emotional'
    | 'comedy'
    | 'transformation';
  confidence: number;
  reasoning: string | null;
  remixAngle: string;
  keyframes: OrganicViralKeyframe[];
  captionSnapshot: string | null;
  analyzedAt: string;
  createdAt: string;
  updatedAt: string;
}
```

### Database Table
Table: `hook_patterns`

- `id`: surrogate key.
- `post_id`: owning post.
- `pattern_type`: hook archetype.
- `hook_text`: current route stores the caption snapshot or reasoning proxy here.
- `hook_start_ms`: current route writes `0`.
- `hook_duration_ms`: current route writes `3000`.
- `visual_device`: current route stores the first keyframe's `textOverlay` when present.
- `strength_score`: confidence on a `0-100` scale.
- `created_at`, `updated_at`: timestamps.

### Dashboard Integration
This works best as a compact badge plus a deeper inspection panel: pattern label, confidence, explanation, and remix angle. It can also be used in filters such as "show all `tutorial` hooks that crossed a viral score threshold."

### Use Cases
- A content lead audits a page and finds that `tutorial` openings outperform `surprise_reveal` for one product category.
- A creator uses the returned `remixAngle` as the seed line for the next shoot brief.

---

## 8. Geo-Arbitrage Detector

### What It Does
Geo-Arbitrage Detector looks for language mismatch between a post's current content signals and the category's expected language demand. It surfaces under-served geographies where the creative might travel better than the current execution suggests.

The feature is India-focused and works best when captions or page names carry clear language cues.

### How It Works
The endpoint is `GET /api/v1/organic-viral/posts/:id/geo-arbitrage`. It checks for a stored snapshot first; if missing, it runs a deterministic language and opportunity analysis.

Technical details:

- `analyzeGeoArbitrage(...)` builds a source text from the caption and page name.
- Language detection is regex-based across `hi`, `ta`, `te`, `kn`, `ml`, `bn`, `mr`, `gu`, and `en`.
- Benchmarks come from a base distribution with category-specific overrides for health, food, beauty, finance, and education.
- Each opportunity score is based on the demand gap multiplied by engagement strength and viral strength.
- Only the **top** opportunity is persisted into `geo_arbitrage`; the full opportunity list lives only in the live API response.

### API Endpoint
```http
GET /api/v1/organic-viral/posts/:id/geo-arbitrage
```

Request body:
```ts
type Request = undefined;
```

Response:
```ts
type Response = ApiResponse<GeoArbitrageAnalysis>;

interface GeoArbitrageAnalysis {
  category: string | null;
  textSource: 'caption_proxy' | 'caption_and_page' | 'page_only' | 'insufficient_text';
  sourceText: string | null;
  dominantLanguage: 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu' | null;
  dominantLanguageShare: number;
  detectedLanguages: Partial<Record<'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu', number>>;
  benchmarkLanguages: Partial<Record<'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu', number>>;
  opportunities: GeoArbitrageOpportunity[];
  flagged: boolean;
  topLanguage: 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu' | null;
  topGeo: string | null;
  topOpportunityScore: number | null;
  analyzedAt: string | null;
}

interface GeoArbitrageOpportunity {
  language: 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu';
  geo: string;
  benchmarkShare: number;
  detectedShare: number;
  gapShare: number;
  opportunityScore: number;
  reason: string;
}
```

### Database Table
Table: `geo_arbitrage`

- `id`: surrogate key.
- `post_id`: owning post.
- `region_code`: route stores the top opportunity geo here.
- `region_name`: human-readable geo label, same as the top geo in current code.
- `language_code`: top opportunity language.
- `engagement_lift`: current route stores `topOpportunityScore` here.
- `cpm_efficiency`: available column, not currently populated by the route.
- `demand_index`: available column, not currently populated by the route.
- `audience_fit`: current route stores `dominantLanguageShare` here.
- `created_at`, `updated_at`: timestamps.

### Dashboard Integration
This is best shown as a geo expansion card: dominant detected language, top opportunity region, and a shortlist of under-indexed languages. It can also power a recommendation banner such as "translate or localize into Hindi Belt next."

### Use Cases
- A beauty page posting mostly in English learns that Hindi is underrepresented relative to category demand and tests a Hindi-led cut.
- A food page sees Tamil Nadu and West Bengal as gap regions and localizes captions for those audiences.

---

## 9. Hashtag Velocity Tracker

### What It Does
Hashtag Velocity Tracker measures whether hashtags are rising, peaking, or dying across the org's observed posts. It is an org-level trend feature, not a single-post endpoint.

The feature turns raw hashtag usage into a leaderboard that helps teams decide which tags are still gaining momentum.

### How It Works
The main endpoints are `GET /api/v1/organic-viral/hashtags/velocity` and `POST /api/v1/organic-viral/hashtags/velocity/snapshot`.

Technical details:

- `extractHashtags(...)` uses a normalized hashtag regex over captions.
- For each hashtag, the service tracks all-time totals plus current 24-hour and previous 24-hour windows.
- Velocity is `likes24h / posts24h`.
- Baselines come from the most recent stored snapshot older than 24 hours, when available.
- `classifyHashtagTrend(...)` marks a tag as:
  `rising` when current velocity is materially above baseline,
  `dying` when materially below,
  `peaked` otherwise.
- The service can build fresh metrics on the fly when snapshots are stale or missing.

### API Endpoint
```http
GET /api/v1/organic-viral/hashtags/velocity?limit=25
POST /api/v1/organic-viral/hashtags/velocity/snapshot
```

Request body:
```ts
type GetRequest = undefined;
type SnapshotRequest = undefined;
```

Response:
```ts
type GetResponse = ApiResponse<HashtagVelocityMetric[]>;
type SnapshotResponse = ApiResponse<{
  snapshotId: string;
  hashtags: HashtagVelocityMetric[];
}>;

interface HashtagVelocityMetric {
  orgId: string;
  hashtag: string;
  totalPosts: number;
  totalLikes: number;
  posts24h: number;
  likes24h: number;
  velocity: number;
  delta24h: number;
  trend: 'rising' | 'peaked' | 'dying';
  snapshotAt: string;
}
```

### Database Table
Implemented runtime shape used by `packages/api/src/services/organic-viral/hashtags.ts`:

- `org_id`: owning org.
- `hashtag`: normalized hashtag.
- `total_posts`: all-time post count for the tag.
- `total_likes`: all-time like total for the tag.
- `posts_24h`, `likes_24h`: current 24-hour window counters.
- `velocity`: current like-per-post velocity.
- `delta_24h`: change from baseline velocity.
- `trend`: `rising`, `peaked`, or `dying`.
- `snapshot_at`: snapshot timestamp.

Important note: `0003_viral_analytics.sql` and `packages/api/src/db/viral-analytics.ts` still describe a legacy post-level `hashtag_velocity` schema (`post_id`, `usage_count`, `views_count`, `rank_position`, `velocity_score`). The live route code uses the newer org-level aggregate layout above.

### Dashboard Integration
This powers an org-level hashtag leaderboard with trend arrows and freshness timestamps. The list-post path can also attach matched hashtag metrics back onto each `FBOrganicPost`, letting the UI show whether a post used tags that were already rising or already exhausted.

### Use Cases
- A team sees `#productdemo` move from `peaked` to `dying` and swaps it out before the next publishing wave.
- A creator notices a smaller niche hashtag is `rising` faster than the broad category tag and uses the narrower tag to catch the trend earlier.

---

## 10. Algorithmic Slot Timing

### What It Does
Algorithmic Slot Timing identifies the best posting windows for an org or a single monitored page. It produces a full 7x24 heatmap and a ranked list of "golden windows" with the strongest average early velocity.

This is the broadest planning feature in the set because it works across historical post inventory rather than a single post.

### How It Works
The endpoint is `GET /api/v1/organic-viral/timing/optimal`, with an optional `pageId` query parameter.

Technical details:

- The query groups posts by UTC day-of-week and UTC hour using `posted_at`.
- For each slot, it computes `avg_velocity` as roughly `viral_score / hours_since_post` using the earlier of `scraped_at` or `created_at` as the observed endpoint.
- `buildTimingHeatmap(...)` constructs:
  a full 7x24 matrix of `OrganicViralTimingSlot`,
  the top 3 ranked `goldenWindows`.
- The result is upserted through `getOptimalTimingSnapshot(...)` and `upsertOptimalTimingSnapshot(...)`.
- Timezone is currently hardcoded to `UTC` in the timing query layer.

### API Endpoint
```http
GET /api/v1/organic-viral/timing/optimal
GET /api/v1/organic-viral/timing/optimal?pageId=<monitored-page-id>
```

Request body:
```ts
type Request = undefined;
```

Response:
```ts
type Response = ApiResponse<OrganicViralTimingSnapshot>;

interface OrganicViralTimingSnapshot {
  orgId: string;
  pageId: string | null;
  timezone: string;
  sampleSize: number;
  computedAt: string;
  heatmap: OrganicViralTimingSlot[][];
  goldenWindows: OrganicViralGoldenWindow[];
}

interface OrganicViralTimingSlot {
  day: number;
  hour: number;
  avgVelocity: number;
  postCount: number;
  isGoldenWindow: boolean;
  label: string;
}

interface OrganicViralGoldenWindow {
  rank: number;
  day: number;
  hour: number;
  avgVelocity: number;
  postCount: number;
  label: string;
}
```

### Database Table
Implemented runtime shape used by `packages/api/src/db/neon.ts`:

- `org_id`: owning org.
- `page_id`: nullable page scope. `NULL` means org-wide snapshot.
- `timezone`: currently `UTC`.
- `sample_size`: number of posts used.
- `heatmap`: JSONB 7x24 matrix.
- `golden_windows`: JSONB top-3 ranked windows.
- `computed_at`, `updated_at`: timestamps.

Important note: `0003_viral_analytics.sql` and `packages/api/src/db/viral-analytics.ts` still describe an older post-level `algo_timing` schema (`post_id`, `timing_bucket`, `early_velocity_score`, `recommendation`, etc.). The live endpoint uses the aggregate org/page snapshot shape above.

### Dashboard Integration
This is the most obviously visual feature in the dashboard: a heatmap calendar plus a "Top 3 windows" panel. Because the endpoint supports `pageId`, the UI can switch between org-wide timing and page-specific timing.

### Use Cases
- An operator chooses between Monday 9 AM UTC and Wednesday 6 PM UTC by looking at slot-level average velocity instead of guessing.
- A multi-page org discovers one page performs best in morning slots while another consistently spikes in evening slots.

---

## Visual Post Cards (v2)

The v2 dashboard replaces the dense table view with visual post cards for faster content scanning.

### Card Layout
Each `PostCard` displays:

- **Thumbnail**: Lazy-loaded from R2 storage, `loading="lazy"`, gray placeholder on error.
- **Content type overlay**: `🎬 Reel`, `📸 Photo`, `🎥 Video`, `📝 Text`, or `🔗 Link`.
- **Play button**: Overlay for video and reel content.
- **Caption**: 2-line clamp with `line-clamp-2`, plus a `"No caption"` fallback.
- **Engagement**: `❤️ Likes`, `💬 Comments`, `🔄 Shares` in compact `1.2K` format.
- **Viral Score badge**: color-coded pill.
  `🟢 Hot` for score `>= 80`, `🟡 Warm` for score `>= 40`, `🔴 Cool` for score `< 40`.
- **Actions**: Open on Facebook and Copy URL.

### Performance

- `react-virtuoso` `VirtuosoGrid` renders only visible cards.
- The grid uses static thumbnails rather than video elements until the user opens a detail view.
- Responsive layout scales from 3 columns on desktop to 2 on tablet to 1 on mobile.
- The view is designed to handle 500+ posts without browser performance issues.

### Filtering
The `FilterBar` provides:

- **Date range**: All Time, 7d, 30d, 90d.
- **Content type**: pill toggle for each type.
- **Sort**: Viral Score, Likes, Comments, Shares, or Date, with an order toggle.
- Filter state persists in URL params.

---

## Page Discovery Engine (v2)

The v2 scraping flow can automatically discover similar Facebook pages while crawling known seed pages, creating a snowball effect that expands monitored coverage over time.

### Discovery Sources
1. **Sidebar Extraction**: During regular page scraping, the scraper attempts to extract "Related Pages" from the Facebook sidebar.
   - Uses a 5-second time budget and remains best-effort only.
   - Fails silently and never blocks the core scrape path.
   - Extracts page URL, page name, and source page.
2. **Manual FB Search**: `scripts/discover-pages-from-fb.mjs` generates Camoufox tasks for keyword-based Facebook search.
   - CLI: `node scripts/discover-pages-from-fb.mjs --keywords "fitness india,home workout" --org-id <id>`
   - Waits 30 seconds between keywords to reduce rate-limit risk.

### Discovery Pipeline
```text
Scraper discovers page -> POST /api/organic-viral/discovery (dedup + rate limit)
                                    |
                          Status: "suggested"
                                    |
                    Admin reviews in Discover tab
                           |              |
                    Approve           Reject (with reason)
                           |
                    Start Monitoring
                           |
              Auto-creates monitored_fb_pages entry
                           |
                  Appears in Monitored Pages tab
```

### Rate Limiting

- Max 50 discoveries per hour per org to prevent scraper flooding.
- URL normalization strips trailing slashes and rewrites `m.facebook.com` to `www.facebook.com`.
- Deduplication is enforced by `UNIQUE(org_id, page_url)`, and existing rows are returned on conflict.

### Database Schema
Table: `discovered_fb_pages`

| Column | Type | Description |
|--------|------|-------------|
| id | TEXT PK | Unique identifier |
| org_id | TEXT | Organization scope |
| page_url | TEXT | Normalized Facebook page URL |
| page_name | TEXT | Discovered page name |
| page_category | TEXT | Page category if available |
| follower_count | INTEGER | Follower count at discovery time |
| source | TEXT | How discovered (for example `sidebar:https://fb.com/SeedPage`) |
| status | TEXT | `suggested`, `approved`, `rejected`, or `monitoring` |
| sample_posts | JSONB | 2-3 preview posts with caption, likes, shares, and type |
| relevance_score | REAL | Computed relevance on a 0-1 scale |
| rejected_reason | TEXT | Admin rejection reason |
| created_at | TIMESTAMPTZ | Discovery timestamp |

---

## Proxy Configuration (v2)

### Thordata Residential Proxy
Module: `packages/scraper/src/proxy-config.ts`

The scraper supports residential proxy rotation for higher-volume Facebook collection:

- **Session rotation**: each Camoufox instance gets a fresh proxy session and therefore a new IP.
- **Username format**: `{user}-session-{random_hex}` is appended to trigger IP rotation.
- **Fallback**: the module returns `null` when the env vars are not set, so the scraper runs in direct mode.
- **Health check**: `testProxy()` verifies connectivity via `httpbin.org`.

### Environment Variables
```bash
THORDATA_HOST=bf3sreb8.pr.thordata.net
THORDATA_PORT=9999
THORDATA_USER=td-customer-<ID>
THORDATA_PASS=<password>
```

Without proxy: roughly 16 posts per page, with the login wall often appearing after about 6 posts per instance.
With proxy: the target is 200+ posts per page through IP rotation.

---

## Dashboard Surface Summary
The analytics routes are designed to enrich `FBOrganicPost` and related org-level dashboards with both summary and drill-down data.

- Post list/detail surfaces can show `hasViralDna`, `viralDnaHookType`, `mirrorsCount`, `soundGenome`, `decayHalfLifeHours`, `decayClassification`, `commentSentiment`, `hookPattern`, `geoArbitrage`, and per-post hashtag overlays.
- Org-level views can show hashtag leaderboards and timing heatmaps.
- `GET /api/v1/organic-viral/highlights` can be combined with the per-post analysis endpoints to build a "top winners" dashboard.

## Recommended Reading In Source

- Routes: `packages/api/src/routes/organic-viral.ts`
- Feature services:
  `packages/api/src/services/organic-viral/velocity-radar.ts`,
  `packages/api/src/services/organic-viral/contagion.ts`,
  `packages/api/src/services/organic-viral/sound-genome.ts`,
  `packages/api/src/services/organic-viral/comment-sentiment.ts`,
  `packages/api/src/services/organic-viral/hook-pattern-matcher.ts`,
  `packages/api/src/services/organic-viral/geo-arbitrage.ts`,
  `packages/api/src/services/organic-viral/hashtags.ts`
- Shared contracts: `packages/shared/src/types.ts`
- DB helpers:
  `packages/api/src/db/viral-analytics.ts`,
  `packages/api/src/db/neon.ts`
- Migration: `packages/api/migrations/0003_viral_analytics.sql`
