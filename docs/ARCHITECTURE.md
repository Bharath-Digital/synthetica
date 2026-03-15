# Synthetica Architecture

Last verified against the repository on 2026-03-14.

## Current Architecture

Synthetica is now a Cloudflare-first application with one important exception: the primary analytical/content database lives on Railway PostgreSQL and is reached from Cloudflare Workers through Hyperdrive. The organic viral pipeline is split between Cloudflare edge services and a local scraper/enrichment worker:

- API: Cloudflare Workers (`synthetica-api.ashwinsokke.workers.dev`)
- Dashboard: Cloudflare Pages (`synthetica.bharath-digital.com`)
- Object storage: Cloudflare R2 (`synthetica-assets`)
- Ops/cache/queues: Cloudflare D1 (`synthetica-d1`)
- Postgres proxy: Cloudflare Hyperdrive
- Primary relational database: Railway PostgreSQL

The repo still contains older `Neon` naming in file names and env vars such as `infra/neon-schema.sql` and `NEON_DATABASE_URL`, but the Worker runtime already prefers `env.HYPERDRIVE.connectionString` when it is available.

## Monorepo Structure

- `packages/api`: Hono API deployed to Cloudflare Workers
- `packages/dashboard`: Next.js 15 dashboard deployed to Cloudflare Pages via OpenNext
- `packages/scraper`: local Facebook scraper and `yt-dlp` enrichment worker
- `packages/shared`: shared types, constants, and utilities
- `infra/`: legacy schema/setup artifacts for the Postgres layer (`neon-schema.sql`, migrations, setup scripts)

## Runtime Topology

```mermaid
flowchart LR
  Dashboard["Dashboard<br/>Next.js 15 on CF Pages<br/>synthetica.bharath-digital.com"]
  API["API<br/>Hono on CF Workers<br/>synthetica-api.ashwinsokke.workers.dev"]
  D1["Cloudflare D1<br/>ops, queues, rate limits"]
  R2["Cloudflare R2<br/>synthetica-assets"]
  Hyperdrive["Cloudflare Hyperdrive"]
  PG["Railway PostgreSQL<br/>primary content + analytics store"]
  Scraper["Local scraper/enrichment worker<br/>Playwright + yt-dlp"]
  FB["Facebook pages / posts"]

  Dashboard --> API
  API --> D1
  API --> R2
  API --> Hyperdrive --> PG

  FB --> Scraper
  Scraper --> API
  Scraper --> R2
  Scraper --> PG
```

## Component Responsibilities

### `packages/api`

The Worker is the public control plane. It:

- exposes the Hono API under `/api/v1/*`
- handles auth, rate limiting, CORS, performance, and error middleware
- uses D1 for operational state such as queues and rate limits
- uses Hyperdrive-backed Postgres for monitored pages, posts, scans, analytics, timing, personas, demographics, and predictions
- serves public media under `/api/v1/organic-viral/media/*`
- runs the only in-repo Cloudflare cron: Monday at `06:00 UTC`

Important route groups:

- `/api/v1/organic-viral`
- `/api/v1/batch`
- `/api/v1/media-upload`
- `/api/v1/crawl`
- `/api/v1/brands`
- `/api/v1/cise`
- `/api/v1/strategy`
- `/api/v1/predictions`

### Page Discovery System

**Database:** `discovered_fb_pages` table (Neon Postgres)
- Stores auto-discovered Facebook pages from scraper sidebar extraction
- Status workflow: `suggested` -> `approved` / `rejected` -> `monitoring`
- JSONB `sample_posts` column stores 2-3 preview posts per discovery
- Current implementation rate limits to 50 discoveries per hour per org
- Deduplication via UNIQUE(org_id, page_url) constraint

**API Route:** `packages/api/src/routes/page-discovery.ts`
- Mounted at `/api/organic-viral/discovery`
- 4 endpoints: list, create (with dedup), status transition, stats
- Status transition to `monitoring` auto-creates `monitored_fb_pages` entry

**Scraper Integration:** `scripts/scrape-full-page.mjs`
- Best-effort sidebar extraction with 5-second time budget
- Fails silently; discovery is additive and never blocks core scraping
- Manual FB Search via `scripts/discover-pages-from-fb.mjs`

**Proxy Configuration:** `packages/scraper/src/proxy-config.ts`
- Thordata residential proxy with session-based IP rotation
- Env vars: `THORDATA_HOST`, `THORDATA_PORT`, `THORDATA_USER`, `THORDATA_PASS`
- Fallback: direct mode when env vars not set

### `packages/dashboard`

The dashboard is a Next.js 15 app deployed to Cloudflare Pages. It talks to the Worker API, uses Supabase auth tokens client-side, and renders the organic viral views from:

- `src/app/dashboard/organic-viral/page.tsx`
- `src/app/dashboard/organic-viral/page-detail/page.tsx`
- `src/lib/organic-viral-api.ts`

### Organic Viral v2 Components

| Component | File | Purpose |
|-----------|------|---------|
| `PostCard` | `PostCard.tsx` | Visual card for Facebook posts with lazy thumbnails, engagement badges, viral score |
| `PostGrid` | `PostGrid.tsx` | Virtualized responsive grid using `react-virtuoso` for 500+ post rendering |
| `PostCardSkeleton` | `PostCardSkeleton.tsx` | Pulse-animated loading placeholder card |
| `PageAnalyticsHeader` | `PageAnalyticsHeader.tsx` | Page-level stats (total posts, viral %, engagement, top type) + scan button |
| `FilterBar` | `FilterBar.tsx` | Date range dropdown, content type pills, sort dropdown with order toggle |
| `DiscoveryPanel` | `DiscoveryPanel.tsx` | Page discovery tab: suggestion cards, approve/reject/monitor, bulk actions |

All components are in `packages/dashboard/src/components/organic-viral/` and exported via barrel `index.ts`.

Dashboard-specific dependency:

- `react-virtuoso` - Virtual scrolling for large post grids (500+ items)

### `packages/scraper`

The scraper package is not deployed to Cloudflare. It runs locally and does the work that the Worker intentionally avoids:

- page scraping through Playwright (`fb-page-scraper.ts`)
- post parsing and normalization
- video download with `yt-dlp` (`enrichment-worker.ts`)
- R2 upload, including multipart uploads for large videos
- direct Postgres reads for posts needing enrichment
- authenticated calls back into the Worker’s `/api/v1/media-upload/*` endpoints

### `packages/shared`

This package carries the shared contract between API, dashboard, and scraper:

- organic viral types
- API response envelopes
- IDs, constants, and utility helpers

## Storage Model

### Cloudflare D1

D1 is the operational store. In the current codebase it holds:

- org and brand metadata
- strategy session metadata
- shadow campaign billing metadata
- CISE queue/control data
- organic viral rate limits
- scan queue state
- crawl job state

### Railway PostgreSQL via Hyperdrive

Postgres is the durable analytical/content store for the app’s heavier datasets:

- monitored Facebook pages
- scraped Facebook posts
- enrichment metadata
- weekly scan records
- timing snapshots
- demographics
- personas
- predictions
- viral analytics artifacts

### Cloudflare R2

R2 stores binary media for the organic viral system:

- videos
- thumbnails
- original media assets

Current key pattern:

```text
organic-viral/{orgId}/{pageId}/{postId}/{filename}
```

## Key Flows

### 1. Scraping

The Worker no longer scrapes Facebook directly. The flow is:

1. Facebook page or post URL is added through the dashboard or API.
2. The Worker stores monitored pages and/or stub posts.
3. The local scraper picks up the work, scrapes Facebook with Playwright, and pushes normalized results back through the API or directly into Postgres-backed records.
4. Posts are persisted in the Hyperdrive-backed Postgres path, even though some helpers still use legacy `Neon` names.

High-signal code paths:

- `packages/api/src/services/organic-viral/scan-job.ts`
- `packages/scraper/src/fb-page-scraper.ts`
- `packages/api/src/routes/organic-viral.ts`

### 2. Enrichment

Enrichment is handled by the local worker, not a Worker cron:

1. The enrichment worker selects pending `fb_organic_posts`.
2. `yt-dlp` downloads reel/video media.
3. Media is uploaded to `synthetica-assets` on R2.
4. The worker calls `/api/v1/media-upload/:pageId/:postId` or `/api/v1/media-upload/:postId`.
5. The API updates `fb_organic_posts` with R2 keys and enrichment metadata.

High-signal code paths:

- `packages/scraper/src/enrichment-worker.ts`
- `packages/api/src/routes/media-upload.ts`
- `packages/api/src/services/organic-viral/enrichment.ts`

### 3. Analysis

Each organic post can be sent through 10 analysis engines:

1. `dna`
2. `velocity`
3. `contagion`
4. `sound`
5. `decay`
6. `sentiment`
7. `hook`
8. `geo`
9. `hashtag`
10. `timing`

Persistence is split across two layers:

- generic analysis status/results in `organic_viral_post_analyses`
- dedicated normalized tables for the 9 specialized analytics datasets listed below

The dashboard then reads the aggregated post + analysis state through the Worker API.

High-signal code paths:

- `packages/api/src/routes/organic-viral.ts`
- `packages/api/src/db/viral-analytics.ts`
- `packages/dashboard/src/lib/organic-viral-api.ts`

### 4. Scheduling and Cron

The current codebase has two different schedulers:

- Cloudflare Worker cron: weekly, every Monday at `06:00 UTC` (`packages/api/wrangler.toml`)
- local/external enrichment scheduling: the repo contains the enrichment CLI and cron-oriented endpoints, but no hourly Cloudflare enrichment cron is defined in `wrangler.toml`

The weekly Worker cron currently triggers scan orchestration and cleanup, but actual Facebook scraping is still delegated to the local scraper agent.

Related code:

- `packages/api/src/index.ts`
- `packages/api/src/routes/organic-viral.ts` (`/cron/analyze-new`)
- `packages/scraper/src/enrichment-worker.ts`

## Current Data Model

The current codebase centers on 32 core application tables across D1 and Hyperdrive-backed Postgres. This is the set reflected in the active API/data-access layer and the organic viral workflow. The repo also contains a few legacy/schema-only definitions outside this core set; those are called out separately at the end of this section.

### D1 Operational Tables

| Table | Purpose |
| --- | --- |
| `organizations` | top-level org record and plan metadata |
| `brands` | org-scoped brands and category metadata |
| `strategy_sessions` | strategy run metadata and status |
| `shadow_campaigns` | imported campaign data for shadow mode |
| `credit_transactions` | billing and credit ledger |
| `cise_packs` | D1-side CISE pack control record |
| `cise_sources` | D1-side raw CISE source metadata |
| `cise_extractions` | D1-side extracted CISE payloads |
| `cise_jobs` | D1 queue/status table for CISE jobs |
| `organic_viral_rate_limits` | per-org daily scan counters |
| `organic_viral_scan_queue` | pending/completed scan work for the local scraper |
| `organic_viral_crawl_jobs` | crawl fan-out progress and instance tracking |

### Hyperdrive-backed Postgres Tables

| Table | Purpose |
| --- | --- |
| `demographic_hces` | HCES demographic and spend data |
| `demographic_telecom` | telecom and connectivity data |
| `demographic_rbi_confidence` | RBI consumer confidence data |
| `persona_configs` | generated/calibrated persona definitions |
| `predictions` | concept/execution prediction results |
| `focus_group_packs` | compiled intelligence packs used downstream |
| `category_format_preferences` | ad-reception format preference rollups |
| `monitored_fb_pages` | pages being tracked for organic viral scans |
| `fb_organic_posts` | normalized Facebook posts plus enrichment fields |
| `organic_viral_post_analyses` | generic per-post analysis state/results |
| `organic_viral_scans` | weekly/on-demand scan runs |
| `algo_timing` | org/page timing heatmaps and golden windows |
| `viral_dna` | per-post narrative/emotion/hook decomposition |
| `velocity_snapshots` | early and follow-on velocity points over time |
| `sound_genome` | audio lineage and metadata |
| `engagement_snapshots` | reactions/comments/shares/views snapshots |
| `comment_sentiment` | sentiment distribution and theme summaries |
| `hook_patterns` | classified hook structures and start offsets |
| `geo_arbitrage` | region/language arbitrage opportunities |
| `hashtag_velocity` | hashtag trend velocity over time |

## Important Table Details

### `monitored_fb_pages`

Primary page registry for the organic viral system.

Important fields:

- `page_url`
- `page_name`
- `page_category`
- `follower_count`
- `status`
- `error_count`
- `last_scan_at`
- `last_scan_post_count`

### `fb_organic_posts`

Primary content table for Facebook posts. This table now carries both scrape and enrichment state.

Important fields:

- identifiers: `id`, `org_id`, `page_id`, `fb_post_id`, `post_url`
- content: `post_type`, `caption`
- engagement: `likes_count`, `views_count`, `comments_count`, `shares_count`, `raw_engagement`, `viral_score`
- media: `thumbnail_url`, `r2_thumbnail_key`, `media_type`, `media_url`, `r2_video_key`, `r2_original_key`, `media_width`, `media_height`, `video_duration_sec`
- enrichment: `enrichment_status`, `enriched_at`
- timing: `posted_at`, `scraped_at`, `scan_id`
- dedupe/contagion support: `perceptual_hash`

### `organic_viral_scans`

Tracks weekly and on-demand scan runs.

Important fields:

- `scan_type`
- `status`
- `pages_scanned`
- `new_posts_found`
- `viral_posts_found`
- `viral_threshold`
- `started_at`
- `completed_at`
- `error`

## Viral Analytics Tables

These are the 9 specialized analytics tables introduced for the viral analytics engine. They sit beside `organic_viral_post_analyses`, which stores generic per-analysis status/results.

| Table | What it stores |
| --- | --- |
| `viral_dna` | `primary_emotion`, `hook_style`, `payoff_style`, `story_arc`, `cta_style`, novelty/retention scoring, and freeform metadata |
| `velocity_snapshots` | time-series velocity points such as `minutes_since_publish`, `views_count`, `likes_count`, `comments_count`, `shares_count`, `saves_count`, and `velocity_score` |
| `sound_genome` | audio identity including `sound_name`, `sound_creator`, `sound_url`, `sound_type`, `bpm`, `duration_sec`, `is_original_audio`, `usage_count`, and metadata |
| `engagement_snapshots` | periodic engagement captures including reactions, comments, shares, saves, views, and computed engagement rate |
| `comment_sentiment` | positive/neutral/negative ratios, aggregate sentiment score, sample size, and top positive/negative themes |
| `hook_patterns` | hook classification with `pattern_type`, `hook_text`, start/duration offsets, `visual_device`, and `strength_score` |
| `geo_arbitrage` | region and language expansion signals including `engagement_lift`, `cpm_efficiency`, `demand_index`, and `audience_fit` |
| `hashtag_velocity` | per-hashtag snapshots with usage count, views, rank position, and velocity score |
| `algo_timing` | timing heatmaps and posting windows; current runtime code uses the org/page snapshot form rather than the older per-post version still present in legacy schema files |

## Analysis Engine Mapping

The 10 analysis engines do not map 1:1 to 10 dedicated tables:

- `dna` -> `viral_dna`
- `velocity` -> `velocity_snapshots`
- `sound` -> `sound_genome`
- `sentiment` -> `comment_sentiment`
- `hook` -> `hook_patterns`
- `geo` -> `geo_arbitrage`
- `hashtag` -> `hashtag_velocity`
- `timing` -> `algo_timing`
- `contagion` -> `organic_viral_post_analyses` JSON result
- `decay` -> `organic_viral_post_analyses` JSON result

## Code-Level Notes and Drift

There are a few important architecture mismatches visible in the repo:

- file and env names still say `Neon`, but the Worker already prefers Hyperdrive-backed Postgres
- `packages/api/migrations/` contains D1 migrations plus a Postgres-oriented `0003_viral_analytics.sql`; treat that directory as mixed historical state, not a pure D1 truth source
- `infra/neon-schema.sql` still contains older/superseded definitions, including an older `algo_timing` shape
- the weekly Cloudflare cron is implemented; enrichment scheduling is external/local, not an in-repo hourly Worker cron

### Legacy or Parked Schema Definitions

These exist in the repo but are not on the main runtime path described above:

- `category_ad_fatigue`
- `category_format_durability`
- `creative_embeddings`
- `shadow_calibration`
- `organic_viral_scan_jobs`

## Source Files Used For This Document

- `packages/api/wrangler.toml`
- `packages/dashboard/wrangler.toml`
- `packages/api/src/index.ts`
- `packages/api/src/routes/organic-viral.ts`
- `packages/api/src/routes/media-upload.ts`
- `packages/api/src/routes/batch-scan.ts`
- `packages/api/src/routes/crawl-status.ts`
- `packages/api/src/db/neon.ts`
- `packages/api/src/db/viral-analytics.ts`
- `packages/api/src/db/d1.ts`
- `packages/api/migrations/*.sql`
- `packages/scraper/src/fb-page-scraper.ts`
- `packages/scraper/src/enrichment-worker.ts`
- `infra/neon-schema.sql`
