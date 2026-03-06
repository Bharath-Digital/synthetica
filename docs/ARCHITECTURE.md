# Synthetica Architecture

## System Overview

Synthetica is a multi-layer creative strategy engine deployed on Cloudflare's edge infrastructure. The system processes consumer intelligence through a pipeline: **Scrape → Extract → Calibrate → Generate Personas → Build Strategy → Predict → Brief → Shadow Validate**.

```
                    ┌─────────────────────────────────────┐
                    │         CLIENT LAYER                  │
                    │                                       │
                    │  ┌──────────────────────────────┐    │
                    │  │     Next.js 15 Dashboard       │    │
                    │  │     (Cloudflare Pages)         │    │
                    │  │                                │    │
                    │  │  12 pages · Dark theme · SSG   │    │
                    │  └──────────────┬─────────────────┘    │
                    └─────────────────┼─────────────────────┘
                                      │ HTTPS
                                      ▼
                    ┌─────────────────────────────────────┐
                    │         API GATEWAY                   │
                    │                                       │
                    │  ┌──────────────────────────────┐    │
                    │  │     Hono on CF Workers          │    │
                    │  │                                │    │
                    │  │  Middleware Chain:              │    │
                    │  │  Auth → Rate Limit → Sentry    │    │
                    │  │  → Performance → Route Handler │    │
                    │  │                                │    │
                    │  │  10 Route Groups · 35+ Endpoints│   │
                    │  └──────────────┬─────────────────┘    │
                    └─────────────────┼─────────────────────┘
                                      │
              ┌───────────────────────┼───────────────────────┐
              │                       │                       │
              ▼                       ▼                       ▼
┌──────────────────────┐ ┌──────────────────┐ ┌──────────────────────┐
│   INTELLIGENCE LAYER  │ │  STRATEGY LAYER   │ │    OUTPUT LAYER       │
│                       │ │                   │ │                       │
│ ┌───────────────────┐│ │┌─────────────────┐│ │┌─────────────────────┐│
│ │ CISE Engine       ││ ││ Theme Extractor  ││ ││ Brief Generator     ││
│ │ 8 scrapers        ││ ││ Angle Generator  ││ ││ Creative Generator  ││
│ │ LLM extraction    ││ ││ Format Recommend ││ ││ Recommendation Eng  ││
│ │ Pack builder      ││ ││ Matrix Builder   ││ ││ Shadow Pipeline     ││
│ └───────────────────┘│ ││ LLM Jury (3 AI) ││ │└─────────────────────┘│
│ ┌───────────────────┐│ │└─────────────────┘│ │┌─────────────────────┐│
│ │ Demographics      ││ │┌─────────────────┐│ ││ Prediction Engine   ││
│ │ HCES · TRAI · RBI ││ ││ Persona Engine   ││ ││ Concept → Gate →   ││
│ │ Kantar TGI        ││ ││ Generator        ││ ││ Execution          ││
│ │ ETL Orchestrator  ││ ││ Calibrator       ││ ││ YouTube/Display    ││
│ │ Pop Weighting     ││ ││ Jury Manager     ││ ││ Session Orchestratr││
│ └───────────────────┘│ ││ Multilingual (8) ││ │└─────────────────────┘│
│ ┌───────────────────┐│ │└─────────────────┘│ │┌─────────────────────┐│
│ │ Ad Reception      ││ │                   │ ││ Compliance          ││
│ │ YouTube ads       ││ │                   │ ││ DPDP linter         ││
│ │ Reddit ads        ││ │                   │ ││ Billing credits     ││
│ │ Analyzer          ││ │                   │ │└─────────────────────┘│
│ └───────────────────┘│ │                   │ │                       │
└──────────────────────┘ └──────────────────┘ └──────────────────────┘
              │                       │                       │
              └───────────────────────┼───────────────────────┘
                                      │
              ┌───────────────────────┼───────────────────────┐
              │                       │                       │
              ▼                       ▼                       ▼
┌──────────────────────┐ ┌──────────────────┐ ┌──────────────────────┐
│   Cloudflare D1      │ │  Neon PostgreSQL  │ │   Cloudflare R2      │
│   (SQLite @ Edge)    │ │  (Serverless PG)  │ │   (S3-compatible)    │
│                      │ │                   │ │                       │
│ 5 tables:            │ │ 13 tables:        │ │ Media assets:         │
│ organizations        │ │ cise_sources      │ │ Ad creatives          │
│ brands               │ │ cise_extractions  │ │ Thumbnails            │
│ strategy_sessions    │ │ focus_group_packs │ │ Reports               │
│ shadow_campaigns     │ │ personas          │ │ CSV uploads           │
│ credit_transactions  │ │ predictions       │ │                       │
│                      │ │ + 8 more...       │ │                       │
└──────────────────────┘ └──────────────────┘ └──────────────────────┘
              │
              └──────────► Supabase Auth (JWT + RLS)
```

## Data Pipeline Flow

### Full Strategy Session Pipeline

```
1. Brand Onboarding
   └─▶ Create org + brand in D1
   └─▶ Set category + target geography

2. CISE Intelligence Gathering
   └─▶ Scrape 8 platforms (Amazon, Flipkart, Reddit, YouTube, Quora, Twitter, ShareChat, Meta)
   └─▶ Store raw data in Neon (cise_sources)
   └─▶ LLM extraction: pain points, desires, triggers, objections
   └─▶ Store extractions in Neon (cise_extractions)
   └─▶ Compile Focus Group Pack (focus_group_packs)

3. Demographic Calibration
   └─▶ Load HCES expenditure data for category + state
   └─▶ Load TRAI telecom penetration for digital behavior
   └─▶ Load RBI consumer confidence for spending intentions
   └─▶ Calculate population weights (bias correction)

4. Persona Generation
   └─▶ Generate 15-25 personas per category+geo
   └─▶ Apply population weights (underrepresented groups boosted)
   └─▶ Add multilingual capabilities (8 languages)
   └─▶ Assemble jury (strategy=15, quick=7)
   └─▶ Ensure diversity (gender, age, geo, language, NCCS)

5. Strategy Matrix (TAFP)
   └─▶ Extract themes from CISE intelligence
   └─▶ Generate angles per theme (emotional, rational, social proof, etc.)
   └─▶ Recommend formats per angle (static, carousel, video, reels)
   └─▶ Build matrix: Theme × Angle × Format × Persona
   └─▶ LLM Jury scores each cell (GPT-4o + Claude + Gemini)

6. Prediction
   └─▶ Stage 1: Concept prediction (pre-production)
   └─▶ Percentile gate: Top 40% produce / Middle 30% revise / Bottom 30% kill
   └─▶ Stage 2: Execution prediction (post-production, with vision)
   └─▶ YouTube/Display specific predictions

7. Brief Generation
   └─▶ Top-ranked cells → production-ready briefs
   └─▶ Headline, body copy, CTA, visual direction, color palette, music mood

8. Creative Generation (optional)
   └─▶ AI-generated ad copy in multiple languages
   └─▶ DALL-E image prompts
   └─▶ Video scripts with shot lists
   └─▶ Festival adaptations
   └─▶ A/B variant generation

9. Shadow Mode (calibration)
   └─▶ Import historical campaign data (CSV or API)
   └─▶ Run retroactive predictions
   └─▶ Calculate accuracy (Spearman ρ)
   └─▶ Calibration loop adjusts weights
   └─▶ Self-competition detection
```

## Multi-Model LLM Jury

The jury system uses three models for consensus-based scoring:

| Model | Role | Cost Tier |
|-------|------|-----------|
| GPT-4o | Primary evaluator | Stage 2 (high-scoring concepts) |
| Claude Sonnet | Cross-validation | Stage 2 |
| Gemini Pro | Third opinion + tie-breaking | Stage 2 |
| GPT-4o-mini | Fast screening | Stage 1 (initial scoring) |
| Claude Haiku | Fast screening | Stage 1 |

**Consensus algorithm**: Weighted average of model scores. If any two models disagree by >20 points, the cell is flagged for human review.

**Cost optimization**: Stage 1 uses cheap models (Haiku/4o-mini) to screen all matrix cells. Only the top-scoring concepts escalate to the expensive 3-model jury.

## Auth Flow

```
User Login (Supabase Auth)
    └─▶ JWT issued with org_id claim
    └─▶ Bearer token sent with every API request
    └─▶ auth.ts middleware verifies JWT signature
    └─▶ Extracts org_id from token
    └─▶ Route handlers scope queries to org's brands
    └─▶ D1 queries filter by org_id
    └─▶ Neon queries use org's brand IDs
```

## Edge Deployment

| Component | Region | Latency |
|-----------|--------|---------|
| CF Workers (API) | Global (300+ PoPs) | <50ms cold start |
| D1 Database | APAC | <10ms read from APAC |
| R2 Storage | APAC | Regional auto-replication |
| Neon PostgreSQL | us-east-1 (Neon serverless) | ~100ms from India |
| CF Pages (Dashboard) | Global CDN | <20ms for static assets |
| Supabase Auth | Singapore | <50ms from India |

## Service Communication

All services are in-process (single CF Worker). No inter-service HTTP calls. Services call each other via direct TypeScript imports:

```typescript
// Example: Strategy route handler
import { ThemeExtractor } from '../services/strategy/theme-extractor.js';
import { PersonaGenerator } from '../services/personas/generator.js';
import { ConceptPredictor } from '../services/prediction/concept-predictor.js';
```

This means zero network overhead between services — everything runs in a single V8 isolate on the CF Workers edge.
