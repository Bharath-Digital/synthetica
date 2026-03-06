# Synthetica Architecture

Synthetica is an AI-powered creative strategy platform built for the Indian advertising market. It combines consumer intelligence scraping, demographic-weighted persona generation, and multi-dimensional strategy prediction to deliver data-driven ad briefs.

## Data Flow

```
┌─────────────┐    ┌──────────────┐    ┌─────────────┐    ┌──────────────┐
│  Scrapers   │───▶│     CISE     │───▶│ Extraction  │───▶│  CISE Pack   │
│ (Reviews,   │    │  (Sources)   │    │ (Pain/Desire│    │  (Category   │
│  Forums,    │    │              │    │  Objections)│    │   Insights)  │
│  Social)    │    │              │    │             │    │              │
└─────────────┘    └──────────────┘    └─────────────┘    └──────┬───────┘
                                                                  │
                                                                  ▼
┌─────────────┐    ┌──────────────┐    ┌─────────────┐    ┌──────────────┐
│   Briefs    │◀───│  Prediction  │◀───│    TAFP     │◀───│   Personas   │
│  (Creative  │    │  (Scoring +  │    │  (Theme ×   │    │  (Demo-      │
│   Cards)    │    │   Ranking)   │    │   Angle ×   │    │   weighted)  │
│             │    │              │    │   Format ×  │    │              │
│             │    │              │    │   Persona)  │    │              │
└─────────────┘    └──────────────┘    └─────────────┘    └──────────────┘
                          │
                          ▼
                   ┌──────────────┐
                   │ Demographics │
                   │ (HCES, TRAI, │
                   │  RBI CCS)    │
                   └──────────────┘
```

## Services

| Service | Package | Runtime | Storage | Purpose |
|---------|---------|---------|---------|---------|
| API | `packages/api` | Cloudflare Workers | D1, Neon PG, R2 | REST API layer |
| Dashboard | `packages/dashboard` | Cloudflare Pages | - | React UI (Next.js 15) |
| Shared | `packages/shared` | N/A (library) | - | Types, constants, utils |

## Infrastructure

| Component | Technology | Purpose |
|-----------|------------|---------|
| Compute | Cloudflare Workers | Edge-deployed API handlers |
| Operational DB | Cloudflare D1 (SQLite) | Brands, sessions, predictions |
| Analytics DB | Neon PostgreSQL | Demographics, CISE sources, time-series |
| Object Storage | Cloudflare R2 | Creative assets, CISE pack exports |
| Authentication | Supabase Auth | JWT-based auth, RLS |
| Frontend Hosting | Cloudflare Pages | Static + SSR Next.js |

## Security

### Authentication
- **JWT-based auth** via Supabase Auth
- Tokens include `org_id` claim for tenant isolation
- API validates JWT signature on every request

### Authorization
- **Row-Level Security (RLS)** on Neon PostgreSQL
- D1 queries filter by `org_id` from JWT
- Brand/session ownership verified before mutations

### Data Privacy (DPDP Act Compliance)
- **Data minimization**: Only collect necessary consumer insights
- **Purpose limitation**: Data used solely for ad strategy generation
- **Storage limitation**: CISE sources expire after 7 days
- **User consent**: Supabase Auth handles consent flows
- **Data isolation**: Multi-tenant separation via `org_id`

### API Security
- Rate limiting per tier (see API.md)
- Input validation via Zod schemas
- CORS restricted to dashboard domains
- Secrets stored in Cloudflare environment variables
