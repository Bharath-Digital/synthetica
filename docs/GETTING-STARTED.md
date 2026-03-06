# Getting Started

This guide walks you through setting up Synthetica for local development.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Environment Setup](#environment-setup)
- [Running Locally](#running-locally)
- [Project Structure](#project-structure)
- [Your First Task](#your-first-task)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| **Node.js** | ≥ 20.x | [nodejs.org](https://nodejs.org) |
| **pnpm** | ≥ 9.x | `npm install -g pnpm` |
| **Wrangler** | ≥ 3.x | `npm install -g wrangler` |
| **Git** | ≥ 2.x | [git-scm.com](https://git-scm.com) |

**Optional for full functionality:**

| Tool | Purpose |
|------|---------|
| Cloudflare account | Deploy API + dashboard |
| Supabase project | Authentication |
| Neon database | Intelligence data storage |
| OpenAI API key | LLM extraction + jury |
| Anthropic API key | Multi-model jury consensus |
| Google AI API key | Gemini jury + YouTube API |
| Reddit app credentials | Reddit scraping |

---

## Installation

```bash
# 1. Clone the repository
git clone git@github.com:Bharath-Digital/synthetica.git
cd synthetica

# 2. Install all dependencies (pnpm workspaces handles linking)
pnpm install

# 3. Build the shared package first (other packages depend on it)
cd packages/shared
pnpm build
cd ../..
```

---

## Environment Setup

### API (`packages/api/.dev.vars`)

Create this file for Wrangler local dev:

```env
# Authentication (Supabase)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_JWT_SECRET=your-jwt-secret

# Database (Neon PostgreSQL)
NEON_DATABASE_URL=postgresql://user:pass@host:5432/db

# LLM Providers
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
GOOGLE_AI_API_KEY=AIza...

# Scraping APIs
REDDIT_CLIENT_ID=your-reddit-app-id
REDDIT_CLIENT_SECRET=your-reddit-secret
YOUTUBE_API_KEY=AIza...
META_AD_LIBRARY_TOKEN=EAA...

# Monitoring
SENTRY_DSN=https://...@sentry.io/...

# Environment
ENVIRONMENT=development
```

### Dashboard (`packages/dashboard/.env.local`)

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_API_URL=http://localhost:8787/api/v1
```

> **Note:** API keys are optional for development. Services gracefully degrade when keys are missing — scraping returns mock data, LLM calls return placeholder responses.

---

## Running Locally

### All packages (recommended)

```bash
pnpm dev
```

This starts:
- **API** at `http://localhost:8787` (Wrangler dev server with D1 local)
- **Dashboard** at `http://localhost:3000` (Next.js dev server)

### Individual packages

```bash
pnpm dev:api        # API only
pnpm dev:dashboard  # Dashboard only
```

### Verify it's working

```bash
# Health check
curl http://localhost:8787/api/v1/health

# Expected response:
# {"success": true, "data": {"status": "healthy", "version": "0.8.0"}}
```

---

## Project Structure

```
synthetica/
├── packages/
│   ├── shared/                  # Shared types, constants, utilities
│   │   └── src/
│   │       ├── types.ts         # All TypeScript interfaces (Brand, Persona, TAFPCell, etc.)
│   │       ├── constants.ts     # Indian geos, NCCS classes, languages, platforms
│   │       └── utils.ts         # Shared utilities (slug, truncate, validate)
│   │
│   ├── api/                     # Cloudflare Workers API (Hono framework)
│   │   ├── src/
│   │   │   ├── index.ts         # Hono app entrypoint + route mounting
│   │   │   ├── routes/          # API route handlers
│   │   │   │   ├── health.ts    # GET /health
│   │   │   │   ├── brands.ts    # CRUD /brands
│   │   │   │   ├── cise.ts      # /cise/* (scraping, extraction, packs)
│   │   │   │   ├── demographics.ts  # /demographics/* (HCES, TRAI, RBI)
│   │   │   │   ├── personas.ts  # /personas/* (generation, calibration, jury)
│   │   │   │   ├── strategy.ts  # /strategy/* (TAFP matrix, sessions)
│   │   │   │   ├── shadow.ts    # /shadow/* (campaigns, predictions)
│   │   │   │   ├── assets.ts    # /assets/* (R2 uploads)
│   │   │   │   ├── creative.ts  # /creative/* (AI generation)
│   │   │   │   └── recommendations.ts  # /recommendations/*
│   │   │   ├── services/        # Business logic
│   │   │   │   ├── cise/        # Consumer Intelligence Scraping Engine
│   │   │   │   │   ├── scrapers/    # Platform scrapers (amazon, flipkart, etc.)
│   │   │   │   │   ├── apis/        # API clients (reddit, youtube, meta)
│   │   │   │   │   ├── extraction/  # LLM extraction pipeline
│   │   │   │   │   ├── ad-reception/  # Ad reception intelligence
│   │   │   │   │   └── pack-builder.ts  # Focus Group Pack assembly
│   │   │   │   ├── demographics/    # Indian demographic data parsers
│   │   │   │   │   ├── hces.ts      # NSSO HCES 2023-24
│   │   │   │   │   ├── trai.ts      # TRAI telecom data
│   │   │   │   │   ├── rbi.ts       # RBI consumer confidence
│   │   │   │   │   ├── kantar-tgi.ts  # Kantar TGI adapter
│   │   │   │   │   ├── etl.ts       # ETL orchestrator
│   │   │   │   │   └── weighting.ts   # Population weight calculator
│   │   │   │   ├── personas/        # Synthetic persona engine
│   │   │   │   │   ├── generator.ts   # Persona generation
│   │   │   │   │   ├── calibrator.ts  # Accuracy calibration
│   │   │   │   │   ├── jury.ts        # Jury assembly + voting
│   │   │   │   │   └── multilingual.ts  # 8 Indian languages
│   │   │   │   ├── strategy/        # TAFP strategy engine
│   │   │   │   │   ├── theme-extractor.ts
│   │   │   │   │   ├── angle-generator.ts
│   │   │   │   │   ├── format-recommender.ts
│   │   │   │   │   ├── matrix-builder.ts
│   │   │   │   │   └── llm-jury.ts    # Multi-model consensus
│   │   │   │   ├── prediction/      # Two-stage prediction
│   │   │   │   │   ├── concept-predictor.ts   # Stage 1 (pre-production)
│   │   │   │   │   ├── execution-predictor.ts # Stage 2 (GPT-4o Vision)
│   │   │   │   │   ├── youtube-predictor.ts   # YouTube ad prediction
│   │   │   │   │   ├── percentile-gate.ts     # Produce/Revise/Kill
│   │   │   │   │   ├── brief-generator.ts     # Creative brief cards
│   │   │   │   │   └── session-orchestrator.ts
│   │   │   │   ├── shadow/          # Shadow mode calibration
│   │   │   │   │   ├── campaign-ingester.ts
│   │   │   │   │   ├── csv-importer.ts
│   │   │   │   │   ├── retroactive-predictor.ts
│   │   │   │   │   ├── accuracy-tracker.ts
│   │   │   │   │   ├── calibration-loop.ts
│   │   │   │   │   └── self-competition.ts
│   │   │   │   ├── recommendation/  # Ongoing recommendation engine
│   │   │   │   ├── creative/        # AI creative generation
│   │   │   │   ├── billing/         # Credit-based billing
│   │   │   │   └── compliance/      # DPDP Act 2023 linter
│   │   │   ├── middleware/          # Auth, rate limiting, CORS, Sentry
│   │   │   ├── db/                  # D1 + Neon database access
│   │   │   └── lib/                 # Cache, Sentry, utilities
│   │   ├── wrangler.toml           # Cloudflare Workers config
│   │   └── migrations/             # D1 SQL migrations
│   │
│   └── dashboard/               # Next.js 15 dashboard (CF Pages)
│       └── src/
│           ├── app/
│           │   ├── page.tsx         # Landing page
│           │   └── dashboard/       # Authenticated dashboard
│           │       ├── page.tsx         # Home / overview
│           │       ├── brands/          # Brand management
│           │       ├── intelligence/    # CISE intelligence
│           │       ├── demographics/    # Demographic data
│           │       ├── strategy/        # TAFP matrix
│           │       ├── shadow/          # Shadow mode
│           │       ├── creative/        # AI creative
│           │       ├── monitoring/      # System health
│           │       ├── consent/         # DPDP consent
│           │       └── settings/        # Account settings
│           ├── components/          # Reusable React components
│           └── lib/                 # Supabase client, API helpers
│
├── infra/                       # Database schemas
│   ├── d1-schema.sql            # Cloudflare D1 (organizations, brands, sessions)
│   └── neon-schema.sql          # Neon PostgreSQL (13 intelligence tables)
│
├── docs/                        # Documentation
│   ├── API.md                   # Complete API reference
│   ├── ARCHITECTURE.md          # System architecture + PRD flowcharts
│   ├── DASHBOARD.md             # Dashboard pages guide
│   ├── CODE-REVIEW.md           # Code review findings
│   ├── DATA-SOURCES.md          # Indian demographic data sources
│   ├── DEPLOYMENT.md            # Cloudflare deployment guide
│   ├── GETTING-STARTED.md       # This file
│   └── SECURITY.md              # Security & compliance
│
├── .github/workflows/           # CI/CD
│   ├── ci.yml                   # Type checking + tests
│   └── deploy.yml               # Cloudflare Workers + Pages deploy
│
├── CONTRIBUTING.md              # Contribution guidelines
├── CHANGELOG.md                 # Version history
└── README.md                    # Project overview (start here)
```

---

## Your First Task

### Option A: Add a new scraper

1. Create `packages/api/src/services/cise/scrapers/myntra.ts`
2. Implement the `ScraperResult` interface from `scrapers/utils.ts`
3. Add to `scrapers/index.ts` registry
4. Add route in `routes/cise.ts`
5. Test: `curl -X POST localhost:8787/api/v1/cise/scrape -d '{"source":"myntra","query":"protein powder"}'`

### Option B: Add a new dashboard page

1. Create `packages/dashboard/src/app/dashboard/analytics/page.tsx`
2. Add navigation link in `components/Sidebar.tsx`
3. Use mock data initially (real API integration later)
4. Run: `cd packages/dashboard && pnpm dev` → visit `localhost:3000/dashboard/analytics`

### Option C: Improve a shared type

1. Open `packages/shared/src/types.ts`
2. Add JSDoc to an undocumented type
3. Add stricter typing (replace `string` with union type)
4. Build: `cd packages/shared && pnpm build`
5. Verify: `cd ../api && npx tsc --noEmit` + `cd ../dashboard && npx tsc --noEmit`

---

## Troubleshooting

### `Cannot find module '@synthetica/shared'`

```bash
cd packages/shared && pnpm build && cd ../..
```

The shared package must be built before other packages can import from it.

### Wrangler dev server fails

```bash
# Ensure you have a .dev.vars file
cp packages/api/.dev.vars.example packages/api/.dev.vars

# Check Wrangler login
npx wrangler whoami
```

### D1 migrations

```bash
cd packages/api
npx wrangler d1 execute synthetica-d1 --local --file=migrations/0001_initial.sql
npx wrangler d1 execute synthetica-d1 --local --file=migrations/0002_shadow_campaigns.sql
```

### Dashboard build fails

```bash
# Static export requires specific Next.js config
cd packages/dashboard
# Ensure next.config.js has: output: 'export'
pnpm build
```

### tsc errors after pulling

```bash
# Always rebuild shared first after pulling new changes
cd packages/shared && pnpm build && cd ../..
pnpm -r exec tsc --noEmit
```

---

## Next Steps

- Read the [Architecture](ARCHITECTURE.md) to understand the system design
- Browse the [API Reference](API.md) for all endpoints
- Check the [Dashboard Guide](DASHBOARD.md) for page layouts
- Review [Data Sources](DATA-SOURCES.md) for Indian demographic data
- See [Deployment](DEPLOYMENT.md) for Cloudflare setup
