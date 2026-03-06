# Synthetica

**Creative Strategy Engine** — AI-powered advertising strategy platform built for the Indian market.

## Architecture

```
packages/
  api/          — Cloudflare Workers + Hono (API layer)
  dashboard/    — Next.js 15 on Cloudflare Pages (UI)
  shared/       — Shared TypeScript types and utilities
infra/          — Database schemas (D1 + Neon)
docs/           — Product documentation
```

## Tech Stack

- **API**: Hono v4 on Cloudflare Workers
- **Database**: Cloudflare D1 (operational) + Neon PostgreSQL (analytics)
- **Storage**: Cloudflare R2
- **Auth**: Supabase Auth (JWT)
- **UI**: Next.js 15 (App Router) + Tailwind CSS v4
- **Monorepo**: pnpm + Turborepo

## Getting Started

### Prerequisites

- Node.js >= 20
- pnpm >= 9
- Wrangler CLI (`npm i -g wrangler`)
- Cloudflare account
- Supabase project
- Neon PostgreSQL database

### Setup

1. Clone and install dependencies:
```bash
pnpm install
```

2. Copy environment variables:
```bash
cp .env.example .env
# Fill in your values
```

3. Set up D1 database:
```bash
cd packages/api
wrangler d1 create synthetica-db
# Update wrangler.toml with database_id
wrangler d1 migrations apply synthetica-db
```

4. Set up Neon PostgreSQL:
```bash
# Run the schema in infra/neon-schema.sql against your Neon database
```

5. Start development:
```bash
pnpm dev
```

## Development

```bash
# Run all packages in dev mode
pnpm dev

# Build all packages
pnpm build

# Deploy to Cloudflare
pnpm deploy

# Type checking
pnpm typecheck
```

## Project Structure

### API Routes

| Route | Method | Description |
|-------|--------|-------------|
| `/api/v1/health` | GET | Health check |
| `/api/v1/brands` | GET, POST | Brand management |
| `/api/v1/cise/build` | POST | Build CISE pack |
| `/api/v1/cise/:packId/report` | GET | Get CISE report |
| `/api/v1/strategy/session` | POST | Create strategy session |
| `/api/v1/strategy/:sessionId/matrix` | GET | Get strategy matrix |
| `/api/v1/shadow/connect` | POST | Connect Meta account |
| `/api/v1/shadow/:brandId/report` | GET | Get shadow report |
| `/api/v1/assets/upload` | POST | Upload to R2 |

### Dashboard Pages

- `/` — Landing/Login
- `/dashboard` — Main dashboard
- `/dashboard/brands` — Brand management
- `/dashboard/strategy` — Strategy sessions
- `/dashboard/intelligence` — CISE reports
- `/dashboard/shadow` — Shadow mode

## License

Proprietary — Bharath Digital
