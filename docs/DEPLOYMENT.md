# Deployment Guide

Synthetica deploys to Cloudflare's edge infrastructure. This guide covers production deployment.

## Table of Contents

- [Infrastructure Overview](#infrastructure-overview)
- [Prerequisites](#prerequisites)
- [API Deployment (Workers)](#api-deployment-workers)
- [Dashboard Deployment (Pages)](#dashboard-deployment-pages)
- [Database Setup](#database-setup)
- [Secrets Management](#secrets-management)
- [CI/CD Pipeline](#cicd-pipeline)
- [Custom Domains](#custom-domains)
- [Monitoring](#monitoring)

---

## Infrastructure Overview

```
┌─────────────────────────────────────────────────────────┐
│                    Cloudflare Edge                        │
│                                                          │
│  ┌──────────────────┐    ┌──────────────────────────┐   │
│  │  Workers (API)    │    │  Pages (Dashboard)        │   │
│  │  Hono framework   │    │  Next.js 15 static        │   │
│  │  Port: —          │    │  Port: —                   │   │
│  │                   │    │                            │   │
│  │  ┌─────┐ ┌────┐ │    │  Static HTML/JS/CSS        │   │
│  │  │ D1  │ │ R2 │ │    │  CDN-served globally       │   │
│  │  │(SQL)│ │(S3)│ │    │                            │   │
│  │  └─────┘ └────┘ │    └──────────────────────────┘   │
│  └────────┬─────────┘                                    │
│           │ HTTPS                                        │
└───────────┼──────────────────────────────────────────────┘
            │
    ┌───────┴───────┐
    │   Neon (PG)    │    External services:
    │  Intelligence  │    • Supabase (Auth)
    │  data (13 tbl) │    • OpenAI / Anthropic / Google (LLMs)
    └────────────────┘    • Sentry (Monitoring)
```

| Component | Service | Region | URL |
|-----------|---------|--------|-----|
| **API** | Cloudflare Workers | Global edge | `synthetica-api.ashwinsokke.workers.dev` |
| **Dashboard** | Cloudflare Pages | Global CDN | `synthetica-dashboard.pages.dev` |
| **D1** | Cloudflare D1 | APAC | `synthetica-d1` |
| **R2** | Cloudflare R2 | Auto | `synthetica-assets` |
| **PostgreSQL** | Neon Serverless | — | Connection pooler URL |
| **Auth** | Supabase | — | `tfkmgftzcwvvfbudoafx.supabase.co` |

---

## Prerequisites

```bash
# Login to Cloudflare
npx wrangler login

# Verify account
npx wrangler whoami
# Account: Ashwin Sokke (9081274c8da975cdabe7199fecde7ec7)
```

---

## API Deployment (Workers)

### Manual Deploy

```bash
cd packages/api

# Build shared dependency first
cd ../shared && pnpm build && cd ../api

# Deploy to production
npx wrangler deploy

# Deploy to preview (staging)
npx wrangler deploy --env preview
```

### Verify

```bash
curl https://synthetica-api.ashwinsokke.workers.dev/api/v1/health
# {"success":true,"data":{"status":"healthy","version":"0.8.0"}}
```

### Wrangler Configuration

Key settings in `wrangler.toml`:

```toml
name = "synthetica-api"
main = "src/index.ts"
compatibility_date = "2024-01-01"

[[d1_databases]]
binding = "DB"
database_name = "synthetica-d1"
database_id = "eb6f819d-c97f-4500-b449-2991f394d41a"

[[r2_buckets]]
binding = "ASSETS"
bucket_name = "synthetica-assets"
```

---

## Dashboard Deployment (Pages)

### Manual Deploy

```bash
cd packages/dashboard

# Build static export
pnpm build

# Deploy to Cloudflare Pages
npx wrangler pages deploy out --project-name=synthetica-dashboard
```

### Important: Static Export

The dashboard uses Next.js `output: 'export'` for Cloudflare Pages compatibility. This means:

- ✅ Static HTML/JS/CSS — no server-side rendering
- ✅ API calls from client to Workers API
- ❌ No `getServerSideProps` or API routes in Next.js
- ❌ No `next/image` optimization (use standard `<img>`)

---

## Database Setup

### D1 (Cloudflare — Organizations/Brands/Sessions)

```bash
# Create database (already done)
npx wrangler d1 create synthetica-d1

# Run migrations
cd packages/api
npx wrangler d1 execute synthetica-d1 --file=migrations/0001_initial.sql
npx wrangler d1 execute synthetica-d1 --file=migrations/0002_shadow_campaigns.sql

# Verify
npx wrangler d1 execute synthetica-d1 --command="SELECT name FROM sqlite_master WHERE type='table'"
```

### Neon (PostgreSQL — Intelligence Data)

The Neon database stores all CISE intelligence, personas, predictions, and demographics. Schema is in `infra/neon-schema.sql`.

```bash
# Apply schema (use psql or Neon console)
psql $NEON_DATABASE_URL < infra/neon-schema.sql
```

---

## Secrets Management

**Never commit secrets.** Use Wrangler secrets for production:

```bash
cd packages/api

# Required secrets
npx wrangler secret put SUPABASE_JWT_SECRET
npx wrangler secret put NEON_DATABASE_URL
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put GOOGLE_AI_API_KEY

# Scraping API keys
npx wrangler secret put REDDIT_CLIENT_ID
npx wrangler secret put REDDIT_CLIENT_SECRET
npx wrangler secret put YOUTUBE_API_KEY
npx wrangler secret put META_AD_LIBRARY_TOKEN

# Monitoring
npx wrangler secret put SENTRY_DSN
```

### Verify Secrets

```bash
npx wrangler secret list
```

---

## CI/CD Pipeline

### CI (`ci.yml`)

Runs on every push and PR:

1. **Install** — `pnpm install`
2. **Build** — `cd packages/shared && pnpm build`
3. **Type Check** — `pnpm -r exec tsc --noEmit`
4. **Test** — `pnpm test`
5. **Lint** — `pnpm lint`

### Deploy (`deploy.yml`)

Runs on push to `main`:

1. All CI steps pass
2. **API** — `npx wrangler deploy` (packages/api)
3. **Dashboard** — `pnpm build && npx wrangler pages deploy out` (packages/dashboard)

### Required GitHub Secrets

| Secret | Value |
|--------|-------|
| `CLOUDFLARE_API_TOKEN` | Wrangler deploy token |
| `CLOUDFLARE_ACCOUNT_ID` | `9081274c8da975cdabe7199fecde7ec7` |

---

## Custom Domains

### API

```bash
# Add custom domain to Workers
npx wrangler domains add synthetica-api api.synthetica.in
```

Or configure in Cloudflare dashboard → Workers → synthetica-api → Settings → Domains & Routes.

### Dashboard

Configure in Cloudflare dashboard → Pages → synthetica-dashboard → Custom domains.

---

## Monitoring

### Sentry

Error tracking is enabled via `SENTRY_DSN` secret. Errors are captured in:
- API middleware (`middleware/sentry.ts`)
- Dashboard error boundary (`components/ErrorBoundary.tsx`)

### Cloudflare Analytics

- Workers analytics available in Cloudflare dashboard
- Request count, latency, error rate, CPU time
- D1 query analytics

### Health Checks

```bash
# API health
curl https://synthetica-api.ashwinsokke.workers.dev/api/v1/health

# Dashboard (any 200 response)
curl -I https://synthetica-dashboard.pages.dev
```

---

## Rollback

### API

```bash
# List recent deployments
npx wrangler deployments list

# Rollback to previous version
npx wrangler rollback
```

### Dashboard

Cloudflare Pages keeps all deployments. Rollback via dashboard → Pages → synthetica-dashboard → Deployments → select previous → "Retry deployment".
