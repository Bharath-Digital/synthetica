# Route Audit: `packages/api/src/routes/organic-viral.ts`

Audit date: 2026-03-14

Scope:
- 10 new feature endpoints in `packages/api/src/routes/organic-viral.ts`
- 3 infra endpoints in the same file
- Backing helpers/services used by those handlers

Overall result:
- None of the 13 audited handlers are pure placeholder stubs or `not implemented` throwers.
- The 10 feature endpoints mostly execute real logic and several persist to dedicated tables.
- The 3 infra endpoints execute real logic, but they do **not** call the dedicated feature analyses. They run a separate lightweight heuristic pipeline and store results in `organic_viral_post_analyses`.

## Endpoint Findings

### 1. `POST /posts/:id/dna`
- Route: `packages/api/src/routes/organic-viral.ts:1918`
- LLM call: **Yes**
  - Calls `analyzeViralDNA(...)` at `packages/api/src/routes/organic-viral.ts:1955`.
  - `analyzeViralDNA` builds an LLM request with `createLLMClient(...).generateJson(...)` at `packages/api/src/routes/organic-viral.ts:690-783`.
- Stores in `viral_dna`: **Yes**
  - Inserts through `insertViralDNA(...)` at `packages/api/src/routes/organic-viral.ts:1956-1974`.
  - DB helper writes to `viral_dna` at `packages/api/src/db/viral-analytics.ts:108-127`.
- Response: **Real response**
  - Returns existing stored record if present via `mapStoredViralDNA(...)` or returns the newly stored record at `packages/api/src/routes/organic-viral.ts:1947-1952` and `1976-1979`.
- Notes:
  - This is a real implementation, not mock data.

### 2. `POST /posts/:id/velocity`
- Route: `packages/api/src/routes/organic-viral.ts:1990`
- Snapshots engagement: **Yes**
  - Inserts a velocity snapshot at `packages/api/src/routes/organic-viral.ts:2055-2064`.
  - DB helper writes to `velocity_snapshots` at `packages/api/src/db/viral-analytics.ts:185-205`.
- Calculates `velocity_score`: **Yes, but only in the response**
  - Builds a radar with `buildVelocityRadar(...)` at `packages/api/src/routes/organic-viral.ts:2070-2076`.
  - `buildVelocityRadar` computes `velocityScore` at `packages/api/src/services/organic-viral/velocity-radar.ts:40-83`, `287-333`.
- Important gap:
  - The inserted snapshot does **not** pass `velocityScore` into `insertVelocitySnapshotRecord(...)`; `velocity_score` in `velocity_snapshots` will remain `NULL` for this route.
- Response: **Real response**
  - Returns the computed radar object at `packages/api/src/routes/organic-viral.ts:2078-2081`.

### 3. `GET /posts/:id/contagion`
- Route: `packages/api/src/routes/organic-viral.ts:2092`
- Computes perceptual hash: **Yes, for the source post**
  - Calls `ensurePerceptualHash(...)` at `packages/api/src/routes/organic-viral.ts:2129`.
  - Helper generates and persists hash if missing at `packages/api/src/routes/organic-viral.ts:549-575`.
  - Actual hash generation is in `packages/api/src/services/organic-viral/contagion.ts:139-175`.
- Searches for similar posts: **Yes**
  - Queries `fb_organic_posts` in the same org where `perceptual_hash IS NOT NULL` at `packages/api/src/routes/organic-viral.ts:2149-2156`.
  - Computes Hamming distance and filters `< 10` at `packages/api/src/routes/organic-viral.ts:2158-2165`.
- Important gap:
  - It only computes a missing hash for the source post. Candidate posts must already have `perceptual_hash`; missing candidate hashes are not backfilled here.
  - Search scope is same-org `fb_organic_posts`, not a broader cross-platform corpus.
- Response: **Real response**
  - Returns a built contagion map at `packages/api/src/routes/organic-viral.ts:2167-2178`.

### 4. `POST /posts/:id/sound-genome`
- Route: `packages/api/src/routes/organic-viral.ts:2190`
- References sound genome service: **Yes**
  - Calls imported `analyzeSoundGenome(...)` at `packages/api/src/routes/organic-viral.ts:2227-2233`.
  - Service implementation is in `packages/api/src/services/organic-viral/sound-genome.ts:206-223`.
- Service behavior: **Real**
  - Prefers external analyzer URL (`SOUND_GENOME_ANALYZER_URL` or `/sound-genome` under `SCRAPER_ENDPOINT_URL`) at `packages/api/src/services/organic-viral/sound-genome.ts:75-131`, `210-213`.
  - Falls back to OpenAI direct-audio analysis for mp3/wav sources at `packages/api/src/services/organic-viral/sound-genome.ts:133-204`, `215-217`.
- Stores result: **Yes**
  - Writes to `sound_genome` at `packages/api/src/routes/organic-viral.ts:2235-2252` and `packages/api/src/db/viral-analytics.ts:274-293`.
- Response: **Real response**
  - Returns mapped stored result at `packages/api/src/routes/organic-viral.ts:2254-2257`.

### 5. `GET /posts/:id/decay`
- Route: `packages/api/src/routes/organic-viral.ts:2268`
- Calculates half-life: **Yes, when enough snapshots exist**
  - Loads engagement snapshots and seeds one if none exist at `packages/api/src/routes/organic-viral.ts:2297-2308`.
  - `buildDecayAnalysis(...)` fits an exponential decay curve and computes `lambda` and `halfLifeHours` at `packages/api/src/routes/organic-viral.ts:607-688`.
- Classifies `flash` / `standard` / `evergreen`: **Yes**
  - `classifyHalfLife(...)` is at `packages/api/src/routes/organic-viral.ts:591-605`.
- Important gap:
  - On a first run with only one snapshot, `halfLifeHours` and `classification` will usually be `null` because there are not enough positive rate samples for fitting.
- Response: **Real response**
  - Returns `buildDecayAnalysis(post, snapshots)` at `packages/api/src/routes/organic-viral.ts:2310-2313`.

### 6. `POST /posts/:id/sentiment`
- Route: `packages/api/src/routes/organic-viral.ts:2324`
- Calls LLM for sentiment: **Conditionally yes**
  - Fetches comments at `packages/api/src/routes/organic-viral.ts:2384-2386`.
  - Calls `analyzeCommentSentiment(...)` at `packages/api/src/routes/organic-viral.ts:2387-2392`.
  - Service calls OpenAI or Anthropic if keys are present at `packages/api/src/services/organic-viral/comment-sentiment.ts:833-842`, with concrete calls at `450-562`.
  - Falls back to heuristic classification if no LLM succeeds; source becomes `heuristic_classification` at `packages/api/src/services/organic-viral/comment-sentiment.ts:871-883`.
- Stores distribution: **Partially**
  - Persists `positiveRatio`, `neutralRatio`, `negativeRatio`, score, sample size, and top themes at `packages/api/src/routes/organic-viral.ts:2395-2411`.
  - DB helper writes to `comment_sentiment` at `packages/api/src/db/viral-analytics.ts:430-449`.
- Important gaps:
  - It does **not** persist the full returned distribution; `thirst` and `controversial` counts are dropped from storage.
  - The success response after insert is not the stored DB row. It returns a fresh `generateId()` plus `new Date()` timestamps at `packages/api/src/routes/organic-viral.ts:2413-2424`.
- Response: **Real but slightly inconsistent with persisted record**

### 7. `POST /posts/:id/hook-pattern`
- Route: `packages/api/src/routes/organic-viral.ts:2438`
- Classifies hook type: **Yes**
  - Calls `matchHookPattern(...)` at `packages/api/src/routes/organic-viral.ts:2502-2508`.
  - Service classifies into one of the allowed `HookPatternType` values using LLM at `packages/api/src/services/organic-viral/hook-pattern-matcher.ts:65-168`.
- Stores result: **Yes**
  - Writes to `hook_patterns` at `packages/api/src/routes/organic-viral.ts:2510-2518`.
  - DB helper is at `packages/api/src/db/viral-analytics.ts:509-527`.
- Response: **Real response**
  - Returns the analysis payload with pattern/confidence/reasoning at `packages/api/src/routes/organic-viral.ts:2520-2535`.

### 8. `GET /posts/:id/geo-arbitrage`
- Route: `packages/api/src/routes/organic-viral.ts:2547`
- Detects languages: **Yes**
  - Calls `analyzeGeoArbitrage(...)` at `packages/api/src/routes/organic-viral.ts:2585-2589`.
  - Language detection is regex/pattern based in `packages/api/src/services/organic-viral/geo-arbitrage.ts:152-183`.
- Stores result: **Partially**
  - Persists only the top opportunity if one exists at `packages/api/src/routes/organic-viral.ts:2591-2600`.
  - DB helper writes to `geo_arbitrage` at `packages/api/src/db/viral-analytics.ts:590-609`.
- Important gaps:
  - Stored records are lossy. On later reads via `mapStoredGeoArbitrage(...)`, `detectedLanguages`, `benchmarkLanguages`, and `sourceText` are not restored; they come back empty/null.
  - If no top opportunity exists, nothing is persisted even though computed analysis is returned.
- Response: **Real response**
  - Returns computed analysis directly at `packages/api/src/routes/organic-viral.ts:2603-2606`.

### 9. `GET /hashtags/velocity`
- Route: `packages/api/src/routes/organic-viral.ts:3279`
- Returns trending hashtags: **Yes, org-local trending metrics**
  - Calls `loadHashtagVelocity(sql, user.orgId)` at `packages/api/src/routes/organic-viral.ts:3291-3296`.
  - `loadHashtagVelocity(...)` loads latest stored metrics or computes fresh metrics from org posts when needed at `packages/api/src/services/organic-viral/hashtags.ts:321-350`.
  - Metrics are sorted by velocity/likes, which is effectively "trending" within this org dataset at `packages/api/src/services/organic-viral/hashtags.ts:164-195`, `298-319`.
- Important note:
  - This is not a global social trend endpoint; it reports hashtag velocity from the org's `fb_organic_posts`.
- Response: **Real response**

### 10. `GET /timing/optimal`
- Route: `packages/api/src/routes/organic-viral.ts:3332`
- Returns heatmap: **Yes**
  - Calls `getOptimalTimingSnapshot(...)` at `packages/api/src/routes/organic-viral.ts:3358-3362`.
  - DB/service logic computes aggregate velocities by weekday/hour and builds `heatmap` + `goldenWindows` at `packages/api/src/db/neon.ts:1276-1335`.
  - Heatmap generation is explicit at `packages/api/src/db/neon.ts:763-817`.
- Stores snapshot: **Yes**
  - `getOptimalTimingSnapshot(...)` upserts into `algo_timing` via `upsertOptimalTimingSnapshot(...)` at `packages/api/src/db/neon.ts:1328-1383`.
- Response: **Real response**

## Infra Endpoints

### 11. `POST /posts/:id/analyze-all`
- Route: `packages/api/src/routes/organic-viral.ts:2750`
- Placeholder/mock: **No**
- Actual logic:
  - Loads a post, checks org access, then calls `analyzeOrganicViralPost(sql, post)` at `packages/api/src/routes/organic-viral.ts:2763-2780`.
  - `analyzeOrganicViralPost(...)` is implemented at `packages/api/src/routes/organic-viral.ts:1190-1245`.
  - It creates/upserts rows in `organic_viral_post_analyses` using `buildOrganicViralAnalysis(...)`.
- Important note:
  - This does **not** call the dedicated feature endpoints or services like viral DNA LLM, sound genome analyzer, contagion hashing, etc.
  - The analyses here are lightweight heuristics built from caption/engagement metadata at `packages/api/src/routes/organic-viral.ts:989-1188`.

### 12. `POST /batch-analyze`
- Route: `packages/api/src/routes/organic-viral.ts:2796`
- Placeholder/mock: **No**
- Actual logic:
  - Parses `postIds`, loads each post, checks org access, and runs `analyzeOrganicViralPost(...)` for each via `Promise.allSettled(...)` at `packages/api/src/routes/organic-viral.ts:2817-2866`.
- Important note:
  - Same caveat as `analyze-all`: real logic, but only the lightweight heuristic pipeline, not the dedicated per-feature implementations.

### 13. `POST /cron/analyze-new`
- Route: `packages/api/src/routes/organic-viral.ts:2877`
- Placeholder/mock: **No**
- Actual logic:
  - Validates limit, fetches posts missing completed heuristic analyses with `getUnanalyzedOrganicViralPosts(...)`, then runs `analyzeOrganicViralPost(...)` over them at `packages/api/src/routes/organic-viral.ts:2910-2949`.
  - `getUnanalyzedOrganicViralPosts(...)` is implemented at `packages/api/src/routes/organic-viral.ts:1247-1270`.
- Important note:
  - Also only drives the heuristic `organic_viral_post_analyses` flow, not the dedicated route/service-backed analyses.

## Summary of Non-Stub Gaps

These handlers are implemented, but the following gaps are worth flagging:

1. `POST /posts/:id/velocity`
- Computes `velocityScore` for the response, but does not persist `velocity_score` into `velocity_snapshots`.

2. `POST /posts/:id/sentiment`
- Persists only positive/neutral/negative ratios plus themes; does not persist full distribution fields like `thirst` or `controversial`.
- Returns synthetic `id` and timestamps instead of the inserted DB row.

3. `GET /posts/:id/contagion`
- Only the source post hash is backfilled. Candidate posts without hashes are excluded from similarity search.

4. `GET /posts/:id/geo-arbitrage`
- Stored geo snapshot is lossy compared with computed response; later reads do not restore detected language mix or benchmark mix.

5. Infra endpoints (`analyze-all`, `batch-analyze`, `cron/analyze-new`)
- Real logic, but they are not orchestration wrappers over the 10 dedicated analyses. They run a separate heuristic summary pipeline.
