<div align="center">

# 🧬 Synthetica

**AI Creative Strategy + Viral Analytics Engine for Indian Advertising**

*Don't rate your ad. Tell me what to make next, and why it spreads.*

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?logo=typescript)](https://typescriptlang.org)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare)](https://workers.cloudflare.com)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org)
[![Hono](https://img.shields.io/badge/Hono-4.x-E36002)](https://hono.dev)
[![License](https://img.shields.io/badge/license-UNLICENSED-red)]()

**125+ source files · 45,000+ lines · Creative strategy + viral analytics · 8 Indian languages**

[Live API](https://synthetica-api.ashwinsokke.workers.dev) · [Dashboard](https://synthetica-dashboard.pages.dev) · [Getting Started](docs/GETTING-STARTED.md) · [API Reference](docs/API.md) · [Architecture](docs/ARCHITECTURE.md)

[Data Sources](docs/DATA-SOURCES.md) · [Dashboard Guide](docs/DASHBOARD.md) · [Deployment](docs/DEPLOYMENT.md) · [Security](docs/SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

</div>

---

## What is Synthetica?

Synthetica is a **creative strategy and viral analytics engine**. While legacy ad-tech asks "will this ad work?", Synthetica answers the harder question: **"What ad should I make next, why will it work, and what is already going viral in-market?"**

The product ingests consumer intelligence from 8+ data sources (Amazon reviews, Reddit discussions, YouTube comments, Twitter, ShareChat, Flipkart, Quora, Meta Ad Library), calibrates it against real Indian demographic data (NSSO HCES, TRAI, RBI), and generates a prioritized **TAFP Matrix** — Theme × Angle × Format × Persona — ranked by multi-model LLM jury consensus. The output isn't a score. It's a production-ready creative brief with predicted performance.

It now also includes a **Viral Analytics Engine** for monitored Facebook pages and imported post URLs, with post-level analyses for viral DNA, velocity, contagion, sound, decay, sentiment, hooks, geo-arbitrage, hashtag momentum, and timing windows. Operational state lives on Cloudflare (Workers, Pages, D1, R2, Hyperdrive), while long-lived analytics data is stored in Railway Postgres and secured with Supabase Auth.

Built India-first. Every persona understands NCCS classes, regional languages (Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati), code-switching patterns (Hinglish, Tanglish), festival calendars, and tier-city purchasing behavior. The demographic calibration layer corrects for the Reddit/urban/English bias that plagues most consumer intelligence — so a Tier-3 Jharkhand persona has a different price ceiling than a Mumbai persona, grounded in actual HCES expenditure data.

---

## Table of Contents

- [Core Features](#core-features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Monorepo Structure](#monorepo-structure)
- [API Endpoints](#api-endpoints)
- [Dashboard Pages](#dashboard-pages)
- [Database](#database)
- [Pricing Model](#pricing-model)
- [Indian Market Features](#indian-market-features)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [Testing](#testing)
- [Security & Compliance](#security--compliance)
- [Project Stats](#project-stats)

---

## Core Features

### 1. CISE Engine (Consumer Intelligence Scraping & Extraction)

The foundational data pipeline. Scrapes consumer conversations across 8 platforms and extracts structured intelligence.

| Scraper | Source | File | What It Captures |
|---------|--------|------|------------------|
| **Amazon.in** | Product reviews | `scrapers/amazon.ts` | Star ratings, review text, verified purchase flag, helpful votes, review date |
| **Flipkart** | Product reviews | `scrapers/flipkart.ts` | Ratings, review text, certified buyer flag, upvotes, images |
| **Reddit** | Subreddit discussions | `apis/reddit.ts` | Posts + comments via OAuth2 API, upvotes, sentiment, subreddit context |
| **YouTube** | Video comments | `apis/youtube.ts` | Comments via Data API v3, like count, reply count, channel context |
| **Quora** | Q&A threads | `scrapers/quora.ts` | Questions, answers, upvotes, topic tags |
| **Twitter/X** | Tweets | `scrapers/twitter.ts` | API v2 search/recent (7-day), likes, retweets, replies, language filter (hi/en), India geo |
| **ShareChat** | Vernacular posts | `scrapers/sharechat.ts` | Web scraping of trending + hashtag posts in Hindi, Tamil, Telugu, Kannada, Malayalam |
| **Meta Ad Library** | Active ads | `apis/meta-adlib.ts` | Ad creative, spend ranges, duration, impressions, format, advertiser info |

**LLM Extraction Pipeline** (`extraction/`):
- `product-intelligence.ts` — Extracts: pain points, desires, purchase triggers, objections, price anchors, competitor mentions
- `ad-reception.ts` — Extracts: format preferences, ad fatigue signals, creative reception patterns
- Models: GPT-4o, Claude Sonnet, Gemini Pro (configurable per extraction type)

**Pack Builder** (`pack-builder.ts`):
- Compiles extracted intelligence into **Focus Group Data Packs** per category + geography
- Packs include: top pain points ranked by frequency, desire themes, trigger events, objection patterns, price sensitivity ranges

**Job Queue** (`job-queue.ts`):
- Durable Objects-compatible async job management for long-running scrape operations
- Status tracking, retry logic, progress callbacks

### 2. Ad Reception Intelligence

Goes beyond product sentiment — captures how people feel about *ads themselves*.

| Component | File | Purpose |
|-----------|------|---------|
| **YouTube Ad Analyzer** | `ad-reception/youtube-ads.ts` (644 lines) | Scrapes comments on YouTube ads (brand channels, sponsored content), extracts creative fatigue, format preferences, emotional responses |
| **Reddit Ad Analyzer** | `ad-reception/reddit-ads.ts` (582 lines) | Mines r/IndianGaming, r/india, r/IndianBeauty etc. for ad discussion threads, captures authenticity signals |
| **Cross-Platform Analyzer** | `ad-reception/analyzer.ts` (745 lines) | Merges YouTube + Reddit signals, produces category-level format preference scores, ad fatigue severity, trending creative styles |

**Output**: Category-level ad reception intelligence (format preferences with sentiment scores, fatigue triggers with severity, format durability estimates).

### 3. Demographic Calibration

Corrects the "everyone sounds like a Reddit user" bias by grounding personas in real population data.

| Dataset | Parser | Source | Cost | Coverage |
|---------|--------|--------|------|----------|
| **NSSO HCES 2023-24** | `hces-parser.ts` (469 lines) | MoSPI / microdata.gov.in | Free | 260K households, all states, rural+urban, 300+ consumption categories |
| **TRAI Telecom** | `trai-parser.ts` (356 lines) | trai.gov.in | Free (₹2-3L/yr for premium) | Mobile/broadband penetration by state, operator market share, 4G/5G adoption |
| **RBI RCCS/UCCS** | `rbi-parser.ts` (417 lines) | RBI | Free | Consumer confidence index, urban/rural split, spending intentions |
| **Kantar TGI India** | `kantar-tgi.ts` (1421 lines) | Kantar | ₹5-15L/yr (deferred) | Media consumption, brand usage, psychographics. Adapter ready, awaiting subscription. |

**ETL Orchestrator** (`etl.ts`, 673 lines):
- Incremental data loading with change detection
- Cross-dataset joining on state + urban/rural dimensions
- Automatic cache invalidation when new survey rounds release

### 4. Population Weighting

`personas/weighting.ts` (541 lines)

The **Population Weight Calculator** applies bias correction to ensure personas represent *actual buyers*, not just *vocal internet users*.

- **Problem**: CISE data is 70%+ male, 20-35, urban, English-literate
- **Correction**: Weight by HCES expenditure data per category per geography
- **Underrepresented groups boosted**: Tier-3/rural households, 45+ age group, non-English speakers, female purchasers in male-skewed categories
- **Output**: Per-persona weight factor (0.3x to 3.0x) based on how much their demographic spends in the target category

### 5. Persona Engine

Generates, calibrates, and manages synthetic consumer personas that form prediction juries.

| Component | File | Lines | Purpose |
|-----------|------|-------|---------|
| **Generator** | `generator.ts` | 737 | Creates 15-25 personas per category+geo with NCCS class, age, gender, urban/rural, media diet, purchase triggers, price ceiling |
| **Calibrator** | `calibrator.ts` | — | Shadow mode alignment — adjusts persona behavior based on actual vs predicted performance |
| **Jury Manager** | `jury.ts` | — | Assembles juries (strategy=15, quick=7 personas), ensures diversity scoring (gender, age, geo, language, NCCS balance) |
| **Population Weighting** | `weighting.ts` | 541 | Bias correction (see above) |
| **Multilingual** | `multilingual.ts` | 1201 | 8 Indian language persona panels with code-switching simulation |

**Multi-Language Persona Panels** (8 languages):

| Language | Code | Cultural Profile | Code-Switching |
|----------|------|-----------------|----------------|
| Hindi | hi | Family-oriented, price-sensitive, Bollywood-influenced, WhatsApp-heavy | Hinglish (English mixing by education level) |
| Tamil | ta | Quality-conscious, brand-loyal, cinema-influenced, regional pride | Tanglish for tech/business topics |
| Telugu | te | Aspirational, tech-savvy (Hyderabad), agriculture-aware (rural AP) | English for brands/tech terms |
| Kannada | kn | Balanced urban-rural, IT corridor influence, traditional values | English in Bangalore context |
| Malayalam | ml | High literacy, quality-focused, Gulf diaspora influence | English for professional contexts |
| Bengali | bn | Cultural sophistication, intellectual appeal, Kolkata urban vs rural Bengal | English for aspirational messaging |
| Marathi | mr | Strong regional identity, value-conscious, Bollywood + regional cinema | English for metro Mumbai |
| Gujarati | gu | Business-oriented, family values, vegetarian lifestyle influence | English for business terms |

Each language persona includes: default media diet, cultural values, festival calendar, purchase triggers, language mixing ratios (based on education + urban/rural).

### 6. Strategy Engine (TAFP Matrix)

The core product output. Generates a multi-dimensional matrix of **what to create** with **predicted performance**.

| Component | File | Purpose |
|-----------|------|---------|
| **Theme Extractor** | `theme-extractor.ts` | Identifies top themes from CISE intelligence (e.g., "struggling with consistency", "price anxiety", "ingredient trust") |
| **Angle Generator** | `angle-generator.ts` | Generates creative angles per theme: emotional, rational, social proof, fear, aspiration, humor |
| **Format Recommender** | `format-recommender.ts` | Recommends ad formats based on ad reception intelligence: static image, carousel, video, UGC, reels, stories |
| **Matrix Builder** | `matrix-builder.ts` | Combines Theme × Angle × Format × Persona into a ranked matrix (potentially 1000+ cells) |
| **LLM Jury** | `llm-jury.ts` | Multi-model consensus scoring using GPT-4o + Claude Sonnet + Gemini Pro |

**LLM Jury Architecture**:
- Each matrix cell is evaluated by 3 models independently
- Scoring: 0-100 on relevance, memorability, purchase intent, brand fit
- Consensus algorithm: weighted average with disagreement flagging
- Cost optimization: Stage 1 uses Haiku/GPT-4o-mini; high-scoring concepts escalate to full models

### 7. Prediction Engine

Two-stage prediction with a quality gate between stages.

| Stage | Component | File | Description |
|-------|-----------|------|-------------|
| **Stage 1** | Concept Predictor | `concept-predictor.ts` | Pre-production evaluation. Input: theme + angle + format + target persona. Output: predicted engagement score 0-100 |
| **Gate** | Percentile Gate | `percentile-gate.ts` | **Top 40%** → Produce. **Middle 30%** → Revise. **Bottom 30%** → Kill. |
| **Stage 2** | Execution Predictor | `execution-predictor.ts` (853 lines) | Post-production evaluation with GPT-4o Vision. Analyzes actual creative assets (images, video thumbnails) |
| **YouTube** | YouTube Predictor | `youtube-predictor.ts` (1056 lines) | YouTube/Google Display specific: skip rate, view-through rate, watch time, thumbnail CTR, banner blindness risk |
| **Brief** | Brief Generator | `brief-generator.ts` | Produces production-ready creative briefs: headline, body copy, CTA, visual direction, color palette, music mood |
| **Orchestrator** | Session Orchestrator | `session-orchestrator.ts` | Manages the full prediction pipeline: CISE → Demographics → Personas → Strategy → Prediction → Briefs |

**YouTube/Google Display Prediction** signals:
- Skip rate estimation (based on first 5 seconds analysis)
- View-through rate for TrueView In-Stream
- Thumbnail click-through prediction
- Audio/music impact scoring
- Banner blindness risk score for Display
- Responsive display element scoring (headline × description × image combos)

### 8. Recommendation Engine

`recommendation/engine.ts` (1450 lines)

Real-time campaign optimization recommendations based on performance monitoring.

**Anomaly Detection**:
- CTR drop >20% in 24h → alert + suggest creative refresh
- CPA spike >30% → suggest audience adjustment
- Frequency >3.5 → suggest new creative rotation
- ROAS declining 3 consecutive days → escalate

**Creative Fatigue Prediction**:
- Tracks impression-to-engagement ratio over time
- Predicts fatigue inflection point (when creative will stop performing)
- Suggests replacement creative from TAFP matrix

**Budget Reallocation**:
- Shift spend from underperforming to overperforming creatives
- Dayparting recommendations based on engagement patterns
- Geo-targeting adjustments based on regional performance

### 9. AI Creative Generation

`creative/generator.ts` (1203 lines)

Generates production-ready ad creative assets from TAFP briefs using AI.

| Output Type | Description |
|-------------|-------------|
| **Ad Copy** | Headline, subheadline, body, CTA in multiple languages |
| **Image Prompts** | DALL-E 3 / Stable Diffusion prompts with style, composition, color palette |
| **Video Scripts** | Shot list with hook (0-3s), problem (3-8s), solution (8-20s), CTA (20-30s), voiceover text, music mood |
| **Carousel** | 3-5 cards with progressive storytelling |
| **Story/Reels** | Vertical format, text overlay positions, sticker suggestions |
| **A/B Variants** | 3-5 variants per brief with controlled variable changes |

**Indian Market Specifics**:
- Festival-themed variants (Diwali, Holi, Eid, Pongal, Onam, Navratri)
- Regional language copy variants in 8 languages
- ₹ formatting, EMI callouts, "starting at" patterns
- Celebrity/influencer reference suggestions

### 10. Shadow Mode

Calibrates predictions against real campaign performance.

| Component | File | Lines | Purpose |
|-----------|------|-------|---------|
| **Campaign Ingester** | `campaign-ingester.ts` | 11,800 | Imports campaign data from Meta/Google ad platforms |
| **CSV Importer** | `csv-importer.ts` | 539 | Manual CSV upload for historical campaign data |
| **Retroactive Predictor** | `retroactive-predictor.ts` | 18,000 | Runs prediction engine on historical campaigns to generate comparison data |
| **Accuracy Tracker** | `accuracy-tracker.ts` | 15,100 | Calculates Spearman ρ between predicted and actual performance |
| **Calibration Loop** | `calibration-loop.ts` | 13,200 | Automatically adjusts model weights based on prediction accuracy |
| **Self-Competition** | `self-competition.ts` | 11,000 | Detects when brand's own ads cannibalize each other in the same auction |

**Accuracy targets**: Spearman ρ ≥ 0.35 at launch, ρ ≥ 0.50 at 90 days.

### 11. Compliance & Billing

| Component | File | Purpose |
|-----------|------|---------|
| **DPDP Linter** | `compliance/dpdp.ts` (9,900 lines) | Digital Personal Data Protection Act 2023 compliance checks |
| **Compliance Linter** | `compliance/linter.ts` (15,800 lines) | Automated scanning of data flows for compliance violations |
| **Credit System** | `billing/credits.ts` (6,600 lines) | Session-based credit billing. Strategy sessions cost N credits. Credits purchased in packs. |

### 12. Monitoring & Middleware

| Component | File | Purpose |
|-----------|------|---------|
| **Sentry** | `lib/sentry.ts` (472 lines) | Error tracking and performance monitoring |
| **Sentry Middleware** | `middleware/sentry.ts` (312 lines) | Request-level error capture |
| **Performance** | `middleware/performance.ts` | Request timing, response size tracking |
| **Rate Limiter** | `middleware/rateLimit.ts` | Tiered rate limiting (Free=60/min, Intelligence=120, Strategy=300, Agency=1000) |
| **Auth** | `middleware/auth.ts` | Supabase JWT verification + org/brand access control |
| **Cache** | `lib/cache.ts` | Response caching for CISE packs and demographic data |

### 13. Viral Analytics Engine

Post-level organic viral intelligence for monitored Facebook pages, imported post URLs, and screenshot-assisted ingestion.

**10 analytics modules**:
- **Viral DNA** — Extracts hook type, emotional arc, text overlay pattern, cut rhythm, and retention signals
- **Velocity Radar** — Captures early traction snapshots and converts them into momentum scoring
- **Contagion Map** — Finds perceptual-hash mirrors and nearby variants of winning posts
- **Sound Genome** — Profiles audio usage, originality, BPM, and reusable sound cues
- **Decay Analysis** — Estimates engagement half-life and content drop-off curves
- **Comment Sentiment** — Scores positive/neutral/negative mix and recurring themes
- **Hook Pattern Matching** — Classifies opening hooks, visual devices, and strength signals
- **Geo-Arbitrage** — Surfaces regional lift opportunities by language, demand, and CPM efficiency
- **Hashtag Velocity** — Tracks momentum for attached hashtags over time
- **Algorithm Timing** — Computes golden posting windows and heatmaps from observed performance

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                        SYNTHETICA ARCHITECTURE                       │
│                                                                      │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────────────┐    │
│  │  Dashboard   │    │   API Gate   │    │   External Sources   │    │
│  │  (Next.js)   │───▶│   (Hono)     │◀───│  Amazon, Reddit,     │    │
│  │  CF Pages    │    │  CF Workers   │    │  YouTube, Twitter,   │    │
│  └─────────────┘    └──────┬───────┘    │  ShareChat, Meta     │    │
│                            │             └──────────────────────┘    │
│         ┌──────────────────┼──────────────────┐                     │
│         ▼                  ▼                  ▼                      │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────┐           │
│  │    CISE      │    │ Demographics  │    │   Personas    │          │
│  │  Scrapers    │    │  HCES/TRAI   │    │  Generation   │          │
│  │  Extraction  │    │  RBI/Kantar  │    │  Calibration  │          │
│  │  Pack Build  │    │  ETL + Weight│    │  Jury + i18n  │          │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘          │
│         │                   │                    │                   │
│         └───────────────────┼────────────────────┘                   │
│                             ▼                                        │
│                   ┌──────────────────┐                               │
│                   │  Strategy Engine  │                               │
│                   │  Theme → Angle    │                               │
│                   │  → Format → TAFP  │                               │
│                   │  LLM Jury (3 AI)  │                               │
│                   └────────┬─────────┘                               │
│                            ▼                                         │
│              ┌─────────────────────────┐                             │
│              │   Prediction Engine      │                            │
│              │  Concept → Gate → Exec   │                            │
│              │  + YouTube/Display        │                            │
│              │  + Brief Generation       │                            │
│              └────────────┬─────────────┘                            │
│                           ▼                                          │
│         ┌─────────────────┼─────────────────┐                       │
│         ▼                 ▼                  ▼                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │  Creative     │  │   Shadow      │  │ Recommend    │             │
│  │  Generation   │  │   Mode        │  │ Engine       │             │
│  │  Copy/Image/  │  │  Calibration  │  │ Anomaly      │             │
│  │  Video/Fest   │  │  Loop         │  │ Detection    │             │
│  └──────────────┘  └──────────────┘  └──────────────┘              │
│                                                                      │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐           │
│  │ D1 (SQL) │  │Railway PG│  │  R2 Blob │  │ Supabase │           │
│  │ Ops data │  │Analytics │  │  Assets  │  │   Auth   │           │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘           │
└──────────────────────────────────────────────────────────────────────┘
```

**Data Flow**: Brand onboard → CISE scrapes category → Demographics calibrate → Personas generated → Strategy matrix built → LLM jury scores → Top concepts get briefs → Shadow mode validates → Calibration loop improves.

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Compute** | Cloudflare Workers | Edge-deployed API and scheduled jobs |
| **Dashboard Hosting** | Cloudflare Pages | Static dashboard delivery |
| **API Framework** | Hono 4.x | Lightweight, CF Workers native, typed routes |
| **Frontend** | Next.js 15 | React 19, App Router, static export for CF Pages |
| **Operational DB** | Cloudflare D1 | Organizations, brands, sessions, job state, rate limits |
| **Postgres Connectivity** | Cloudflare Hyperdrive | Worker-safe pooled access to external Postgres |
| **Analytics DB** | Railway Postgres | Viral analytics, intelligence, predictions, and timing data |
| **Object Storage** | Cloudflare R2 | S3-compatible storage for media assets |
| **Auth** | Supabase Auth | JWT tokens with RLS, SSO-ready |
| **AI Models** | GPT-4o, Claude Sonnet, Gemini Pro | Multi-model LLM jury + extraction |
| **Vision** | GPT-4o Vision | Execution prediction (post-production asset analysis) |
| **Image Gen** | DALL-E 3 / Stable Diffusion | Creative generation image prompts |
| **Styling** | Tailwind CSS | Utility-first CSS (dark theme) |
| **Monorepo** | pnpm Workspaces | 3 packages: shared, api, dashboard |
| **Type System** | TypeScript 5.x | Strict mode, shared types across packages |
| **Testing** | Vitest | Unit + integration tests |
| **Monitoring** | Sentry | Error tracking + performance monitoring |
| **Language** | TypeScript | 100% TypeScript codebase |

---

## Monorepo Structure

```
synthetica/
├── packages/
│   ├── shared/                          # Shared TypeScript types + utilities
│   │   └── src/
│   │       ├── types.ts                 # All interfaces (364 lines): Brand, Persona, CISESource, TAFPCell, etc.
│   │       ├── constants.ts             # Shared constants: NCCS classes, Indian states, languages
│   │       ├── utils.ts                 # Utility functions: scoring, normalization, date helpers
│   │       └── index.ts                 # Barrel export
│   │
│   ├── api/                             # Cloudflare Workers API (Hono)
│   │   ├── src/
│   │   │   ├── index.ts                 # App entry: route mounting, middleware chain
│   │   │   ├── types.ts                 # API-specific types (Env bindings, etc.)
│   │   │   ├── routes/                  # 10 route groups
│   │   │   │   ├── health.ts            # GET /health — system status
│   │   │   │   ├── brands.ts            # CRUD brand management
│   │   │   │   ├── cise.ts              # CISE scraping + pack building
│   │   │   │   ├── strategy.ts          # Strategy sessions + TAFP matrix
│   │   │   │   ├── shadow.ts            # Shadow mode + CSV import
│   │   │   │   ├── assets.ts            # R2 file upload/download
│   │   │   │   ├── demographics.ts      # Demographic data endpoints
│   │   │   │   ├── personas.ts          # Persona generation + jury
│   │   │   │   ├── recommendations.ts   # Campaign recommendations
│   │   │   │   └── creative.ts          # AI creative generation
│   │   │   ├── services/                # Business logic (12 service groups)
│   │   │   │   ├── cise/                # Consumer Intelligence
│   │   │   │   │   ├── scrapers/        # 6 platform scrapers + utils + index
│   │   │   │   │   ├── apis/            # Reddit, YouTube, Meta Ad Library APIs
│   │   │   │   │   ├── extraction/      # LLM extraction (product intel + ad reception)
│   │   │   │   │   ├── ad-reception/    # YouTube + Reddit ad analysis
│   │   │   │   │   ├── pack-builder.ts  # Focus Group Pack compilation
│   │   │   │   │   └── job-queue.ts     # Async job management
│   │   │   │   ├── demographics/        # 4 dataset parsers + ETL
│   │   │   │   ├── personas/            # Generator, calibrator, jury, weighting, multilingual
│   │   │   │   ├── strategy/            # Theme, angle, format, matrix, LLM jury
│   │   │   │   ├── prediction/          # Concept, execution, YouTube, brief, percentile, orchestrator
│   │   │   │   ├── shadow/              # Ingester, retroactive, accuracy, calibration, self-competition, CSV
│   │   │   │   ├── recommendation/      # Engine (anomaly, fatigue, budget)
│   │   │   │   ├── creative/            # Generator (copy, image, video, carousel, festival)
│   │   │   │   ├── billing/             # Credit system
│   │   │   │   └── compliance/          # DPDP + linter
│   │   │   ├── middleware/              # Auth, rate limit, performance, Sentry
│   │   │   ├── lib/                     # Sentry init, cache
│   │   │   ├── db/                      # D1 + Postgres database clients
│   │   │   └── utils/                   # R2 helpers
│   │   ├── migrations/                  # D1 SQL migrations
│   │   │   ├── 0001_initial.sql         # Organizations, brands, strategy_sessions
│   │   │   └── 0002_shadow_campaigns.sql # Shadow campaigns, credit transactions
│   │   └── wrangler.toml               # CF Workers config
│   │
│   └── dashboard/                       # Next.js 15 on Cloudflare Pages
│       ├── src/
│       │   ├── app/
│       │   │   ├── (marketing)/page.tsx # Landing page
│       │   │   ├── dashboard/           # 16 app/dashboard pages
│       │   │   │   ├── page.tsx         # Dashboard home
│       │   │   │   ├── intelligence/    # CISE Intelligence (5 tabs)
│       │   │   │   ├── demographics/    # Demographics (5 tabs)
│       │   │   │   ├── strategy/        # Strategy + TAFP Matrix
│       │   │   │   ├── shadow/          # Shadow Mode
│       │   │   │   ├── brands/          # Brand Management
│       │   │   │   ├── settings/        # Settings
│       │   │   │   ├── consent/         # DPDP Consent
│       │   │   │   ├── monitoring/      # System Monitoring
│       │   │   │   └── creative/        # Creative Studio
│       │   │   └── layout.tsx           # Root layout
│       │   ├── components/              # Shared components
│       │   │   ├── Sidebar.tsx          # Navigation sidebar
│       │   │   ├── AuthGuard.tsx        # Auth wrapper
│       │   │   ├── consent-banner.tsx   # Cookie/DPDP consent
│       │   │   └── error-boundary.tsx   # Error boundary
│       │   └── lib/                     # API client + Supabase
│       └── wrangler.toml               # CF Pages config
│
├── infra/
│   ├── d1-schema.sql                    # Reference D1 schema
│   └── neon-schema.sql                  # Postgres analytics schema (legacy filename)
│
├── docs/
│   ├── API.md                           # Full API reference (1100+ lines)
│   ├── ARCHITECTURE.md                  # System architecture
│   ├── DASHBOARD.md                     # Dashboard page documentation (600+ lines)
│   └── prd-v2.0.html                   # Product Requirements Document v2.0
│
└── .github/workflows/                   # CI/CD pipelines
```

---

## API Endpoints

Base URL: `https://synthetica-api.ashwinsokke.workers.dev/api/v1`

### Health
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | System health check (DB, R2, auth status) |

### Brands (`/brands`)
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/brands` | List all brands for organization |
| `GET` | `/brands/:id` | Get brand details |
| `POST` | `/brands` | Create new brand (name, category, target_geo) |

### CISE Intelligence (`/cise`)
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/cise/scrape` | Trigger scraping for category+platform |
| `GET` | `/cise/packs/:category/:geo` | Get compiled Focus Group Pack |
| `POST` | `/cise/packs/build` | Build new pack from scraped data |
| `GET` | `/cise/sources` | List raw CISE sources |
| `GET` | `/cise/extractions/:sourceId` | Get LLM extractions for a source |

### Strategy (`/strategy`)
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/strategy/sessions` | Create new strategy session |
| `GET` | `/strategy/sessions/:id` | Get session status + results |
| `POST` | `/strategy/sessions/:id/run` | Execute strategy pipeline |
| `GET` | `/strategy/sessions/:id/matrix` | Get TAFP prediction matrix |
| `GET` | `/strategy/sessions/:id/briefs` | Get generated brief cards |
| `GET` | `/strategy/sessions/:id/insights` | Get decision insights |

### Shadow Mode (`/shadow`)
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/shadow/import/csv` | Upload CSV of historical campaign data |
| `POST` | `/shadow/connect` | Connect Meta/Google ad account |
| `GET` | `/shadow/:brandId/report` | Get shadow prediction accuracy report |

### Assets (`/assets`)
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/assets/upload` | Upload file to R2 storage |

### Demographics (`/demographics`)
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/demographics/load` | Trigger demographic data load |
| `GET` | `/demographics/hces` | HCES consumption data |
| `GET` | `/demographics/telecom` | TRAI telecom penetration data |
| `GET` | `/demographics/confidence` | RBI consumer confidence data |
| `GET` | `/demographics/weights/:category/:geo` | Population weights for category+geo |

### Personas (`/personas`)
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/personas` | List generated personas |
| `GET` | `/personas/:category/:geo` | Get personas for category+geo |
| `POST` | `/personas/generate` | Generate new persona panel |
| `POST` | `/personas/jury` | Assemble jury from personas |
| `GET` | `/personas/:id/calibration` | Get persona calibration data |

### Recommendations (`/recommendations`)
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/recommendations/:brandId` | Active recommendations for brand |
| `POST` | `/recommendations/analyze` | Trigger analysis for brand |
| `GET` | `/recommendations/anomalies` | List detected anomalies |
| `POST` | `/recommendations/dismiss/:id` | Dismiss a recommendation |
| `GET` | `/recommendations/:brandId/fatigue` | Creative fatigue analysis |
| `GET` | `/recommendations/:brandId/budget` | Budget reallocation suggestions |

### Creative (`/creative`)
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/creative/generate` | Generate creative set from brief |
| `POST` | `/creative/variants` | Generate A/B variants |
| `POST` | `/creative/adapt/festival` | Festival adaptation |
| `GET` | `/creative/templates` | List available templates |

### Organic Viral (`/organic-viral`)
| Method | Path | Description |
|--------|------|-------------|
| `GET`, `POST` | `/organic-viral/pages` | List monitored pages or add a new page |
| `GET`, `DELETE` | `/organic-viral/pages/:id` | Fetch or remove a monitored page |
| `POST` | `/organic-viral/pages/:id/reactivate` | Reactivate a paused or failed page |
| `GET` | `/organic-viral/posts` | List monitored posts with filters and sorting |
| `GET` | `/organic-viral/posts/:id` | Fetch post detail |
| `POST` | `/organic-viral/posts/ingest` | Import post URLs directly |
| `POST` | `/organic-viral/posts/ingest-screenshot` | Extract post metadata from screenshots |
| `POST` | `/organic-viral/posts/:id/dna` | Run viral DNA extraction |
| `POST` | `/organic-viral/posts/:id/velocity` | Capture a velocity snapshot and radar |
| `GET` | `/organic-viral/posts/:id/contagion` | Build perceptual-hash contagion map |
| `POST` | `/organic-viral/posts/:id/sound-genome` | Analyze sound profile |
| `GET` | `/organic-viral/posts/:id/decay` | Fit engagement decay / half-life |
| `POST` | `/organic-viral/posts/:id/sentiment` | Analyze comment sentiment |
| `POST` | `/organic-viral/posts/:id/hook-pattern` | Detect opening hook pattern |
| `GET` | `/organic-viral/posts/:id/geo-arbitrage` | Compute geo-arbitrage opportunities |
| `POST` | `/organic-viral/posts/:id/enrich` | Accept external enrichment/media results |
| `POST` | `/organic-viral/posts/:id/analyze-all` | Run the full 10-module analysis suite |
| `POST` | `/organic-viral/batch-analyze` | Analyze multiple posts in one request |
| `GET` | `/organic-viral/highlights` | Fetch top recent viral posts |
| `GET`, `POST` | `/organic-viral/hashtags/velocity`, `/organic-viral/hashtags/velocity/snapshot` | Read or persist hashtag momentum |
| `GET` | `/organic-viral/timing/optimal` | Retrieve best posting windows + heatmap |
| `POST`, `GET` | `/organic-viral/scan`, `/organic-viral/scans` | Trigger scans and inspect scan history |
| `GET`, `POST` | `/organic-viral/scan-queue/pending`, `/organic-viral/scan-queue` | Manage scraper-facing queue state |
| `POST` | `/organic-viral/cron/analyze-new` | Cron-triggered analysis for newly ingested posts |
| `GET` | `/organic-viral/media/:orgId/:pageId/:postId/:filename` | Serve R2-backed media |
| `GET` | `/organic-viral/health` | Health check for the organic viral subsystem |

See [docs/API.md](docs/API.md) for the full API reference and request/response details.

---

## Dashboard Pages

### Landing Page (`/`)
Marketing homepage with product overview, feature highlights, pricing preview, and CTA.

### Dashboard Home (`/dashboard`)
Overview with key metrics: active brands, strategy sessions this month, prediction accuracy, credit balance.

### Intelligence (`/dashboard/intelligence`)
CISE data explorer with 5 tabs:
- **Sources** — Raw scraped data by platform
- **Extractions** — LLM-extracted intelligence
- **Focus Packs** — Compiled category packs
- **Trends** — Cross-platform trend analysis
- **Ad Reception** — Format preferences and fatigue signals

### Ad Reception (`/dashboard/ad-reception`)
Category-level creative reception view for format preference scoring, fatigue triggers, durability signals, and seasonal / cultural timing opportunities.

### Demographics (`/dashboard/demographics`)
Population data explorer with 5 tabs:
- **HCES** — Household consumption data by state/category
- **Telecom** — TRAI mobile/broadband penetration
- **Confidence** — RBI consumer confidence index
- **Weights** — Population weight calculator
- **Overview** — Demographic summary dashboard

### Strategy (`/dashboard/strategy`)
The core product page with 4 components:
- **TAFP Matrix** — Interactive Theme × Angle × Format × Persona grid with color-coded scores
- **Behavioral Portfolio** — Segments, campaigns, recommended ads, engagement metrics
- **Decision Insights** — High lift vs low lift themes with percentage point deltas
- **Brief Cards** — Production-ready creative briefs with headline, copy, CTA, visual direction

### Shadow (`/dashboard/shadow`)
Shadow mode management: campaign import, CSV upload, accuracy charts, calibration status, self-competition alerts.

### Brands (`/dashboard/brands`)
Brand CRUD: create, edit, delete brands. Set category, target geography, connect ad accounts.

### Settings (`/dashboard/settings`)
Organization settings: plan management, API keys, team members, notification preferences.

### Consent (`/dashboard/consent`)
DPDP Act compliance: data processing consent management, user rights portal, data retention settings.

### Monitoring (`/dashboard/monitoring`)
System health: API response times, error rates, scraper status, LLM API usage, credit consumption.

### Organic Viral (`/dashboard/organic-viral`)
Monitored-page workflow for scans, highlights, post grids, queue state, and deep post analytics across viral DNA, hooks, velocity, sound, geo-arbitrage, and timing.

### Creative Studio (`/dashboard/creative`)
AI creative generation UI: brief selector, generate button, variant comparison (side-by-side A/B/C), language toggle (EN/HI/TA/TE), festival adaptation panel, export (copy to clipboard, download JSON).

See [docs/DASHBOARD.md](docs/DASHBOARD.md) for detailed page documentation.

---

## Database

Synthetica now tracks **32 primary application tables** across Cloudflare D1 and Railway Postgres: **13 operational tables in D1** and **19 analytics tables in Railway Postgres via Hyperdrive**.

### Cloudflare D1 (13 operational tables)

| Group | Tables |
|-------|--------|
| **Org + brand control** | `organizations`, `brands`, `strategy_sessions` |
| **Shadow mode + billing** | `shadow_campaigns`, `credit_transactions` |
| **CISE job state** | `cise_packs`, `cise_sources`, `cise_extractions`, `cise_jobs` |
| **Organic viral orchestration** | `organic_viral_scan_jobs`, `organic_viral_rate_limits`, `organic_viral_scan_queue`, `organic_viral_crawl_jobs` |

### Railway Postgres via Hyperdrive (19 analytics tables)

| Group | Tables |
|-------|--------|
| **Strategy + intelligence** | `focus_group_packs`, `category_format_preferences`, `category_ad_fatigue`, `category_format_durability`, `persona_configs`, `predictions` |
| **Organic viral content graph** | `monitored_fb_pages`, `fb_organic_posts`, `organic_viral_post_analyses`, `organic_viral_scans` |
| **Viral analytics engine** | `viral_dna`, `velocity_snapshots`, `sound_genome`, `engagement_snapshots`, `comment_sentiment`, `hook_patterns`, `geo_arbitrage`, `hashtag_velocity`, `algo_timing` |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the architecture breakdown and the schema files under `packages/api/migrations/` and `infra/neon-schema.sql` for implementation details.

---

## Pricing Model

| Tier | Monthly | Features |
|------|---------|----------|
| **Intelligence** | ₹10,000 | CISE scraping, Focus Group Packs, demographic data, basic personas |
| **Shadow + Predict** | ₹25,000 | + Shadow mode, concept prediction, accuracy tracking |
| **Strategy** | ₹40,000–75,000 | + Full TAFP matrix, multi-model jury, brief generation, creative gen |
| **Strategy + Execution** | ₹1,50,000 | + Execution prediction (vision), recommendation engine, priority support |
| **Agency** (min 5 brands) | ₹30,000/brand | All features, white-label option, dedicated support |

**Credit system**: Strategy sessions consume credits. Packs replenished monthly. Overage billed per-session.

**LLM cost per session**: ~₹4,200 ($50) for a full strategy session using GPT-4o + Claude + Gemini.

**Gross margin target**: 85%+

---

## Indian Market Features

### NCCS Classes (New Consumer Classification System)
Personas are assigned NCCS class (A1, A2, A3, B1, B2, C, D, E) based on education of chief earner + number of durables owned. This determines purchasing power, media consumption, and brand preference.

### Regional Languages (8 supported)
Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati — each with:
- Native language LLM prompts
- Code-switching patterns (Hinglish, Tanglish, etc.)
- Cultural value profiles
- Festival calendars
- Media diet templates

### Tier City Targeting
- **Tier 1**: Mumbai, Delhi, Bangalore, Chennai, Hyderabad, Kolkata, Pune
- **Tier 2**: Jaipur, Lucknow, Kochi, Indore, Chandigarh, etc.
- **Tier 3**: Smaller cities with distinct purchase behavior, WhatsApp-forward driven

### Festival Calendar
Built-in support for campaign timing around: Diwali, Holi, Eid, Pongal, Onam, Navratri, Durga Puja, Ganesh Chaturthi, Makar Sankranti, Christmas, New Year.

### Population Weighting
Corrects for digital bias: Tier-3/rural/45+/non-English underrepresentation. Weight factors range 0.3x–3.0x based on actual HCES expenditure data.

---

## Quick Start

### Prerequisites

- Node.js >= 20
- pnpm >= 9
- Wrangler CLI (`npm i -g wrangler`)
- Cloudflare account
- Supabase project
- Railway Postgres database (or a compatible Postgres URL for local development)

### Installation

```bash
git clone https://github.com/Bharath-Digital/synthetica.git
cd synthetica
pnpm install
cp .env.example .env.local
```

Fill the required environment variables before starting services:
- Dashboard: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- API: `SUPABASE_JWT_SECRET`, `NEON_URL` (legacy variable name still used for the Railway Postgres connection string), and any provider keys you need such as `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_AI_KEY`, `YOUTUBE_API_KEY`

### Development

```bash
# Build shared package first
cd packages/shared && pnpm build && cd ../..

# Start API (Cloudflare Workers / Wrangler dev)
cd packages/api && pnpm dev

# Start Dashboard (Next.js dev)
cd packages/dashboard && pnpm dev
```

- API: `http://localhost:8787`
- Dashboard: `http://localhost:3000`

---

## Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ (dashboard) | Supabase project URL for the dashboard |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ (dashboard) | Supabase anonymous key for the dashboard |
| `NEXT_PUBLIC_API_URL` | ✅ (dashboard) | API base URL, defaults to local Worker in dev |
| `SUPABASE_JWT_SECRET` | ✅ | JWT secret for auth verification |
| `SUPABASE_URL` | Optional | Explicit Supabase project URL for Worker-side verification |
| `NEON_URL` | ✅ | Railway Postgres connection string used by the API (legacy env var name) |
| `NEON_DATABASE_URL` | Optional | Backward-compatible Postgres URL fallback |
| `OPENAI_API_KEY` | Optional | OpenAI API key for LLM and vision flows |
| `ANTHROPIC_API_KEY` | Optional | Anthropic API key (Claude Sonnet) |
| `GOOGLE_AI_KEY` | Optional | Google AI API key (Gemini Pro) |
| `REDDIT_CLIENT_ID` | For Reddit | Reddit OAuth2 client ID |
| `REDDIT_CLIENT_SECRET` | For Reddit | Reddit OAuth2 secret |
| `YOUTUBE_API_KEY` | For YouTube | YouTube Data API v3 key |
| `SCRAPER_ENDPOINT_URL` | For organic viral scan jobs | External scraper / enrichment worker endpoint |
| `META_APP_ID` | For Meta | Meta Ad Library app ID |
| `META_APP_SECRET` | For Meta | Meta Ad Library app secret |
| `SENTRY_DSN` | Optional | Sentry error tracking DSN |

### Wrangler Secrets (CF Workers)

```bash
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_JWT_SECRET
npx wrangler secret put NEON_URL
npx wrangler secret put NEON_DATABASE_URL
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put GOOGLE_AI_KEY
npx wrangler secret put SCRAPER_ENDPOINT_URL
```

---

## Deployment

### API (Cloudflare Workers)

```bash
cd packages/api

# Run D1 migrations
npx wrangler d1 migrations apply synthetica-d1 --remote --env production

# Deploy to production
npx wrangler deploy --env production
```

Deployed on Cloudflare Workers. The Worker uses D1 + R2 directly and reaches Railway Postgres through Hyperdrive.

### Dashboard (Cloudflare Pages)

```bash
cd packages/dashboard

# Build static export
pnpm build

# Deploy to CF Pages
npx wrangler pages deploy out --project-name=synthetica-dashboard --branch=main
```

Deployed on Cloudflare Pages as a static export.

### Cron Triggers

`packages/api/wrangler.toml` defines a scheduled trigger for the API Worker:
- `0 6 * * 1` — weekly Monday 06:00 UTC organic viral scan run

The `scheduled()` handler in `packages/api/src/index.ts` fans out monitored-page scans, then runs cleanup for the organic viral pipeline. Railway Postgres is provisioned separately and accessed from the Worker through Hyperdrive.

---

## Testing

```bash
# Type checking (all packages)
cd packages/shared && npx tsc --noEmit
cd packages/api && npx tsc --noEmit
cd packages/dashboard && npx tsc --noEmit

# Unit tests
cd packages/api && pnpm test
cd packages/shared && pnpm test

# Test files:
# - __tests__/services/billing/credits.test.ts
# - __tests__/services/cise/pack-builder.test.ts
# - __tests__/services/prediction/percentile-gate.test.ts
# - __tests__/services/shadow/accuracy-tracker.test.ts
# - __tests__/services/strategy/llm-jury.test.ts
```

---

## Security & Compliance

### Authentication
- Supabase Auth with JWT tokens
- All API routes require valid Bearer token (except `/health`)
- Organization-level access control (brands scoped to org)

### Rate Limiting
Tiered by plan: Free=60/min, Intelligence=120/min, Strategy=300/min, Agency=1000/min.

### DPDP Act 2023 Compliance
- Consent management UI (banner + dedicated page)
- Data retention policies (configurable per-org)
- User rights: access, correction, erasure, portability
- Cross-border data transfer safeguards
- Automated compliance linting on data flows

### Scraping Legal Framework
- Tier 1 (API-first, low risk): Reddit API, YouTube Data API, Amazon product pages
- Tier 2 (Moderate): Meta Ad Library (requires approval), Quora
- Tier 3 (Deferred): X/Twitter advanced, ShareChat, Moj
- All scrapers respect robots.txt and rate limits

---

## Project Stats

| Metric | Value |
|--------|-------|
| Source Files | 125+ |
| Lines of Code | 45,000+ |
| Commits | 101 |
| Dashboard Pages | 16 |
| API Route Groups | 18 |
| API Endpoints | 90+ |
| Indian Languages | 8 |
| Scraper Sources | 8 |
| LLM Models in Jury | 3 (GPT-4o, Claude, Gemini) |
| D1 Tables | 13 |
| Primary Analytics Tables | 19 |
| Primary Application Tables | 32 |
| Demographic Datasets | 4 |
| Test Suites | 5 |

---

## Built By

**Bharat Digital** — Making fitness accessible & engaging for all Indians.

Synthetica is an internal creative strategy and viral analytics platform built to power advertising decisions for the Indian D2C ecosystem.

## License

**UNLICENSED** — Private and proprietary. All rights reserved by Bharat Digital.
