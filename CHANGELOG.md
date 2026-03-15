# Changelog

All notable changes to Synthetica are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [v2.1.0] - 2026-03-14

### Added — Organic Viral v2: UI Upgrade + Page Discovery

#### Visual Post Cards
- New `PostCard` component with lazy-loaded R2 thumbnails, engagement badges, viral score color coding
- `PostGrid` with `react-virtuoso` virtual scrolling for 500+ posts
- `PostCardSkeleton` pulse-animated loading state
- Table/Cards view toggle on page detail view
- Responsive grid: 3-col -> 2-col -> 1-col

#### Page Analytics Header
- New `PageAnalyticsHeader` component on page detail view
- 4 stat cards: Total Posts, Viral Posts (with %), Avg Engagement, Top Content Type
- Scan Now button with loading state
- `GET /api/organic-viral/pages/:id/stats` aggregation endpoint

#### Filter Bar
- New `FilterBar` component with date range, content type pills, sort dropdown
- Date ranges: All Time, 7d, 30d, 90d
- Content type pills: Reels, Photos, Videos, Text, Links
- Sort by: Viral Score, Likes, Comments, Shares, Date
- URL-persisted filters

#### Page Discovery Engine
- 🔍 Discover tab (5th tab) on Organic Viral dashboard
- `DiscoveryPanel` component with suggestion cards, bulk actions, approve/reject/monitor workflow
- `discovered_fb_pages` table (migration `0008_page_discovery.sql`)
- Discovery API: 4 endpoints (list, create with dedup, status transition, stats)
- Rate limit: 50 discoveries/hour/org, URL normalization, dedup on (org_id, page_url)
- Scraper sidebar extraction: best-effort "Related Pages" with 5s time budget
- FB Search discovery script: `scripts/discover-pages-from-fb.mjs`

#### Proxy Configuration
- Thordata residential proxy module (`proxy-config.ts`)
- Session-based IP rotation for Camoufox
- Env-var config with fallback to direct mode

#### API Client Libraries
- `discovery-api.ts` — frontend client for discovery endpoints
- `page-stats-api.ts` — frontend client for page stats

### Technical
- Added `react-virtuoso` dependency for virtual scrolling
- Barrel exports updated in `components/organic-viral/index.ts`
- Discovery route mounted at `/api/organic-viral/discovery`
- tsc clean across dashboard + API packages
- Built by 19 parallel Codex agents in ~25 min wall clock

---

## [0.4.0] - 2026-03-14

### Video Pipeline (Early Morning)
- Fixed page detail 404 (GET /pages/:id endpoint)
- Fixed CORS apikey header
- Fixed health check (NEON_URL -> HYPERDRIVE)
- Fixed post mappers (8 missing video fields)
- Added range request support (HTTP 206)
- Added enrichment API (media-upload DB update, batch transitions)
- Added enrichment worker CLI (yt-dlp based)
- Made media route public (no auth for <video src>)
- Added multipart R2 upload for large videos (>100MB)
- Added min-likes threshold (200) for enrichment

### Viral Analytics Engine (10 New Features)
- Viral DNA Extractor - hook/emotion/music decomposition
- Pre-Viral Radar - velocity tracking with logistic growth curves
- Cross-Platform Contagion Map - perceptual hash matching
- Sound Genome Tagger - BPM/genre/mood analysis
- Engagement Decay Half-Life - exponential decay classification
- Comment Sentiment Swarm - sentiment distribution + toxicity
- Hook Pattern Matcher - classify viral hook archetypes
- Geo-Arbitrage Detector - language detection + untapped geos
- Hashtag Velocity Tracker - rising/peaked/dying trends
- Algorithmic Slot Timing - 7x24 heatmap + golden windows

### Infrastructure
- Batch analyze-all + cron endpoint
- Consolidated DB migration (9 new tables, 9 indexes)
- Unified dashboard columns (toggleable, 10 types)
- 7 new service files (2,594 LOC)
- Type definitions for all analytics (278 LOC)

### Stats
- 26 commits, ~8,000 LOC added
- Built using 15 parallel Codex agents + 5 gap-fill agents
- Database migration: 19/19 statements clean
- tsc: 0 errors across API + Dashboard

---

## [0.8.0] - 2026-03-06

### Added
- **Code Review Fixes** — All 75 issues from comprehensive code review resolved
  - 12 Critical: API key exposure, XSS, race conditions, auth handling
  - 17 High: Type safety, input validation, ReDoS prevention, memory leaks
  - 25 Medium: Discriminated unions, typed extraction data, pagination
  - 21 Low: Accessibility, memoization, JSDoc, dead code removal

### Changed
- `ApiResponse<T>` is now a discriminated union (breaking type change)
- Shared types use optional (`?`) instead of `| null` consistently
- Domain union types added: `Language`, `Platform`, `NccsClass`, `TierCity`

### Security
- API keys moved from URL parameters to Authorization headers
- Error messages sanitized — no more raw API response logging
- Rate limiter race condition fixed with proper synchronization
- XSS vulnerability in email display patched
- ASIN input validation added to Amazon scraper

---

## [0.7.0] - 2026-03-06

### Added
- **v2 Features** (Sprint 7) — 9,155 lines across 44 files
  - Kantar TGI adapter for paid demographic data integration
  - Twitter/X scraper (API v2, 7-day search, India geo-filter)
  - ShareChat scraper (Hindi, Tamil, Telugu, Kannada, Malayalam)
  - Recommendation engine (anomaly detection, fatigue prediction, budget reallocation)
  - YouTube/Google ad prediction (view-through, click-through, cost models)
  - Multi-language persona generation (8 Indian languages + Hinglish/Tanglish)
  - AI creative generator (copy, image prompts, video scripts, carousel layouts)
  - Creative dashboard page

### Changed
- CISE scraper index updated to include Twitter + ShareChat
- Persona service extended with multilingual generation

---

## [0.6.0] - 2026-03-05

### Added
- **Phase 2 Complete** (Sprint 6) — All PRD v1.3 gaps closed
  - Execution predictor with GPT-4o Vision for creative asset analysis
  - Meta Ad Library scraper (production-ready, 931 lines)
  - CSV shadow campaign importer (539 lines)
  - Sentry error tracking (library + middleware, 784 lines combined)
  - Durable Objects-compatible job queue (466 lines)
  - Cookie consent banner with DPDP compliance (294 lines)
  - Error boundary component (122 lines)
  - Monitoring dashboard page
  - Consent management dashboard page
  - Calibration loop enhanced with execution prediction integration

### Changed
- Shadow service updated with CSV import capability
- Compliance routes expanded for consent management
- API redeployed to Cloudflare Workers

---

## [0.5.0] - 2026-03-05

### Added
- **CI/CD + Deployment** (Sprint 5)
  - GitHub Actions CI workflow (type checking, tests, lint)
  - GitHub Actions deploy workflow (Wrangler + Pages)
  - Landing page for `synthetica-dashboard.pages.dev`
  - Test suite: payment E2E, auth, API contracts, k6 load tests
  - Comprehensive documentation suite

### Deployed
- API: `synthetica-api.ashwinsokke.workers.dev`
- Dashboard: `synthetica-dashboard.pages.dev`
- D1 database: `synthetica-d1` (APAC region)
- R2 bucket: `synthetica-assets`

---

## [0.4.0] - 2026-03-05

### Added
- **Shadow Mode + Billing + Compliance** (Sprint 4)
  - Campaign ingester for Meta Ads API integration
  - Retroactive predictor for historical campaign analysis
  - Accuracy tracker (Spearman ρ correlation)
  - Calibration loop for model weight adjustment
  - Self-competition detector
  - Credit-based billing system
  - DPDP Act 2023 compliance linter
  - Shadow mode dashboard page
  - Settings dashboard page
  - 5 new API route groups (cise, strategy, shadow, assets, brands)

---

## [0.3.0] - 2026-03-05

### Added
- **TAFP Strategy + Prediction** (Sprint 3)
  - Theme extractor (identifies 5-8 themes from CISE intelligence)
  - Angle generator (3-5 angles per theme)
  - Format recommender (image, video, carousel, story, reel)
  - Matrix builder (Theme × Angle × Format × Persona)
  - LLM jury system (GPT-4o + Claude Sonnet + Gemini Pro consensus)
  - Concept predictor (Stage 1, pre-production scoring)
  - Brief card generator (production-ready creative briefs)
  - Execution predictor stub (Stage 2, post-production)
  - Percentile gate (top 40% produce / middle 30% revise / bottom 30% kill)
  - Strategy dashboard page

---

## [0.2.0] - 2026-03-05

### Added
- **Demographics + Persona Engine** (Sprint 2)
  - NSSO HCES 2023-24 microdata parser
  - TRAI telecom report parser
  - RBI consumer confidence parser
  - ETL orchestrator for cross-dataset joining
  - Population weight calculator (bias correction for Tier-3/rural/45+/non-English)
  - Persona generator (15-25 synthetic personas per category + geo)
  - Persona calibrator (shadow mode accuracy tracking)
  - Jury manager (strategy=15 / quick=7 personas, diversity scoring)
  - YouTube ad comment scraper
  - Reddit ad discussion scraper
  - Ad reception analyzer
  - Demographics dashboard page (5 tabs)

---

## [0.1.0] - 2026-03-05

### Added
- **CISE Core** (Sprint 1)
  - Amazon.in product review scraper
  - Flipkart product review scraper
  - Reddit OAuth2 API client
  - YouTube Data API v3 client
  - Meta Ad Library API stub
  - LLM extraction pipeline (product intelligence)
  - Focus Group Pack builder
  - CISE intelligence dashboard page (5 tabs)

---

## [0.0.1] - 2026-03-05

### Added
- **Foundation** (Sprint 0) — Project scaffold
  - pnpm monorepo with 3 packages: `shared`, `api`, `dashboard`
  - D1 schema (organizations, brands, strategy_sessions)
  - Neon PostgreSQL schema (13 tables for intelligence data)
  - Supabase JWT authentication
  - R2 upload service for creative assets
  - Hono API with 6 route groups
  - Next.js 15 dashboard with 5 initial pages
  - Shared types library (364 lines)
  - Constants for Indian states, NCCS classes, languages, geos

---

[0.8.0]: https://github.com/Bharath-Digital/synthetica/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/Bharath-Digital/synthetica/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/Bharath-Digital/synthetica/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Bharath-Digital/synthetica/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Bharath-Digital/synthetica/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Bharath-Digital/synthetica/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Bharath-Digital/synthetica/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Bharath-Digital/synthetica/compare/v0.0.1...v0.1.0
[0.0.1]: https://github.com/Bharath-Digital/synthetica/releases/tag/v0.0.1
