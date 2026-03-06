# Synthetica

**AI-powered creative strategy platform for Indian advertising.**

## Features

- **CISE (Consumer Intelligence Scraping & Extraction)**: Scrape reviews, forums, and social media to extract pain points, desires, objections, and triggers
- **Demographic-Weighted Personas**: Generate synthetic personas calibrated to HCES, TRAI, and RBI data
- **TAFP Strategy Matrix**: Multi-dimensional prediction across Theme × Angle × Format × Persona
- **Jury Consensus Scoring**: Simulate focus group reactions with weighted persona voting
- **Brief Card Generation**: Production-ready creative briefs with headline, copy, CTA, and visual direction
- **Shadow Mode**: Connect Meta Ad Accounts to calibrate predictions against real performance
- **Indian Market Focus**: Built-in support for NCCS classes, regional languages, and India-specific consumer behavior

## Quick Start

### Prerequisites

- Node.js >= 20
- pnpm >= 9
- Wrangler CLI (`npm i -g wrangler`)
- Cloudflare account
- Supabase project
- Neon PostgreSQL database

### Installation

```bash
git clone https://github.com/bharath-digital/synthetica.git
cd synthetica
pnpm install
```

### Environment Variables

```bash
cp .env.example .env
```

Required variables:

| Variable | Description |
|----------|-------------|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Supabase anonymous key |
| `SUPABASE_JWT_SECRET` | JWT secret for auth |
| `NEON_DATABASE_URL` | Neon PostgreSQL connection string |
| `OPENAI_API_KEY` | OpenAI API key for LLM calls |

### Development

```bash
# Start all packages in dev mode
pnpm dev

# API runs on http://localhost:8787
# Dashboard runs on http://localhost:3000
```

## Architecture

```
packages/
  api/          — Cloudflare Workers + Hono (REST API)
  dashboard/    — Next.js 15 on Cloudflare Pages (UI)
  shared/       — Shared TypeScript types and utilities
infra/          — Database schemas (D1 + Neon)
docs/           — Product documentation
```

| Layer | Technology |
|-------|------------|
| Compute | Cloudflare Workers (edge-deployed) |
| Operational DB | Cloudflare D1 (SQLite) |
| Analytics DB | Neon PostgreSQL |
| Storage | Cloudflare R2 |
| Auth | Supabase Auth (JWT + RLS) |
| Frontend | Next.js 15 on Cloudflare Pages |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed system design.

## API Reference

Full API documentation: [docs/API.md](docs/API.md)

Key endpoints:

| Endpoint | Description |
|----------|-------------|
| `POST /api/v1/cise/packs/build` | Build CISE category pack |
| `POST /api/v1/strategy/sessions` | Create strategy session |
| `GET /api/v1/strategy/:id/matrix` | Get TAFP prediction matrix |
| `POST /api/v1/shadow/connect` | Connect Meta Ad Account |

## Deployment

### API (Cloudflare Workers)

```bash
cd packages/api
wrangler d1 migrations apply synthetica-db
wrangler deploy
```

### Dashboard (Cloudflare Pages)

```bash
cd packages/dashboard
pnpm build
wrangler pages deploy .vercel/output/static
```

Or connect via Cloudflare Pages dashboard for automatic deployments.

## Testing

```bash
# Run all tests
pnpm test

# Run tests with coverage
pnpm test:coverage

# Type checking
pnpm typecheck
```

## Project Structure

```
synthetica/
├── packages/
│   ├── api/                 # Hono API on CF Workers
│   │   ├── src/
│   │   │   ├── routes/      # API route handlers
│   │   │   ├── services/    # Business logic
│   │   │   ├── db/          # Database queries
│   │   │   └── middleware/  # Auth, rate limiting
│   │   └── wrangler.toml
│   ├── dashboard/           # Next.js 15 app
│   │   ├── src/
│   │   │   ├── app/         # App Router pages
│   │   │   ├── components/  # React components
│   │   │   └── lib/         # Utilities
│   │   └── wrangler.toml
│   └── shared/              # Shared types/utils
│       └── src/
│           ├── types.ts     # TypeScript interfaces
│           ├── constants.ts # Shared constants
│           └── utils.ts     # Utility functions
├── infra/
│   ├── d1-schema.sql        # D1 operational schema
│   └── neon-schema.sql      # Neon analytics schema
├── docs/
│   ├── API.md               # API reference
│   └── ARCHITECTURE.md      # System architecture
└── .github/workflows/       # CI/CD pipelines
```

## License

UNLICENSED - Private and proprietary. All rights reserved by Bharath Digital.
