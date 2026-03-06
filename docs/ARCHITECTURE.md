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

---

## PRD v1.3 Flowcharts (Detailed)

These flowcharts map directly to the 5 architectural gaps addressed in PRD v1.3.

### Flow 1: Demographic Calibration Pipeline (PRD Gap 1)

```
┌─────────────────────────────────────────────────────────────────────┐
│                    DEMOGRAPHIC CALIBRATION                           │
│                                                                      │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────────────┐    │
│  │ HCES 2023-24 │   │  Kantar TGI  │   │ TRAI + IAMAI Reports │    │
│  │ (Free/MoSPI) │   │ (₹5-15L/yr) │   │    (Free + ₹2-3L)   │    │
│  │              │   │              │   │                      │    │
│  │ 260K HH      │   │ 30K+ resp   │   │ 1B+ subscribers      │    │
│  │ All states   │   │ Media+Brand  │   │ 22 telecom circles   │    │
│  │ 300+ items   │   │ NCCS cross   │   │ 4G/5G/device data    │    │
│  └──────┬───────┘   └──────┬───────┘   └──────────┬───────────┘    │
│         │                  │                       │                │
│         ▼                  ▼                       ▼                │
│  ┌─────────────────────────────────────────────────────────┐       │
│  │              ETL Orchestrator (etl.ts)                    │       │
│  │  • Incremental loading with change detection              │       │
│  │  • Cross-dataset joining on state + urban/rural           │       │
│  │  • Auto cache invalidation on new survey rounds           │       │
│  └────────────────────────┬────────────────────────────────┘       │
│                           │                                         │
│                           ▼                                         │
│  ┌─────────────────────────────────────────────────────────┐       │
│  │           Population Weight Calculator (weighting.ts)     │       │
│  │                                                           │       │
│  │  Step 1: Population Weighting                             │       │
│  │    HCES shows 35% supplement spend from NCCS-B Tier-2     │       │
│  │    → 35/100 personas reflect that segment                 │       │
│  │                                                           │       │
│  │  Step 2: Attribute Grounding                              │       │
│  │    Income range ← HCES                                    │       │
│  │    Media consumption ← TGI                                │       │
│  │    Device type + connectivity ← TRAI/IAMAI                │       │
│  │                                                           │       │
│  │  Step 3: Behavioral Realism                               │       │
│  │    Scroll behavior grounded in TGI data                   │       │
│  │    45yo NCCS-C Lucknow ≠ 24yo NCCS-A Bangalore           │       │
│  │                                                           │       │
│  │  Output: Per-persona weight (0.3x – 3.0x)                │       │
│  └─────────────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────────────┘
```

### Flow 2: Ad Reception Intelligence Pipeline (PRD Gap 2)

```
┌─────────────────────────────────────────────────────────────────────┐
│                   AD RECEPTION INTELLIGENCE                          │
│                                                                      │
│  ┌───────────────────────────────────────────────────────┐          │
│  │             6 CISE Source Categories                    │          │
│  │                                                        │          │
│  │  v1.2 Sources:              v1.3 NEW Source:           │          │
│  │  ① Product Reviews          ⑥ Ad Reception Corpus     │          │
│  │  ② Reddit Discussions        • YouTube ad comments     │          │
│  │  ③ YouTube Comments          • Reddit ad threads       │          │
│  │  ④ Quora Q&A                 • Twitter campaign rx     │          │
│  │  ⑤ Meta Ad Library           • ShareChat/Moj comments  │          │
│  │                              • Meta AdLib longevity     │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │         LLM Extraction (ad-reception.ts)                │          │
│  │  Specialized prompt extracts:                           │          │
│  │  • Format preferences + sentiment scores                │          │
│  │  • Ad fatigue triggers + severity                       │          │
│  │  • Cultural sensitivities + recommendations             │          │
│  │  • Format durability (avg active days)                  │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │         4 Intelligence Tables (Neon PG)                  │         │
│  │                                                          │         │
│  │  category_format_preferences   category_ad_fatigue       │         │
│  │  ├─ format_type               ├─ fatigue_trigger         │         │
│  │  ├─ sentiment_score (-100→+100)├─ severity (H/M/L)      │         │
│  │  ├─ trust_level               ├─ frequency_mentioned     │         │
│  │  └─ demographic_skew          └─ trending (↑/→/↓)       │         │
│  │                                                          │         │
│  │  category_cultural_triggers    category_format_durability│         │
│  │  ├─ trigger_description       ├─ format_type             │         │
│  │  ├─ severity                  ├─ avg_active_days          │         │
│  │  └─ recommendation            └─ confidence_level        │         │
│  └───────────────────┬──────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │    Injected into Persona "Media Layer"                   │         │
│  │    → Jury evaluation now includes ad reception context   │         │
│  └───────────────────────────────────────────────────────┘          │
└─────────────────────────────────────────────────────────────────────┘
```

### Flow 3: Two-Stage Prediction Pipeline (PRD Gap 3)

```
┌─────────────────────────────────────────────────────────────────────┐
│                  TWO-STAGE PREDICTION                                 │
│                                                                      │
│  60 TAFP Combinations (Theme × Angle × Format × Persona)            │
│  │                                                                   │
│  ▼                                                                   │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  STAGE 1: CONCEPT PREDICTION (Pre-Production)          │          │
│  │                                                        │          │
│  │  Models: GPT-4o-mini + Claude Haiku (cheap screening)  │          │
│  │  Input: theme + angle + format description + persona   │          │
│  │  Cost: ~₹200 total for all 60 combinations             │          │
│  │  Time: 15–20 minutes                                   │          │
│  │                                                        │          │
│  │  Output: Concept Prediction Score (CPS) 0–100          │          │
│  │  Components:                                           │          │
│  │  • Angle Resonance Score                               │          │
│  │  • Theme Relevance Score                               │          │
│  │  • Format Fit Score                                    │          │
│  │  • Audience Match Score                                │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  PERCENTILE GATE                                        │          │
│  │                                                        │          │
│  │  CPS ≥ 65  ───────▶  ✅ PRODUCE (Top 40%)              │          │
│  │                       ~20-25 concepts proceed           │          │
│  │                       Production savings: 60-70%        │          │
│  │                                                        │          │
│  │  CPS 50-64 ───────▶  🔄 REVISE with jury feedback      │          │
│  │                       (Middle 30%)                      │          │
│  │                                                        │          │
│  │  CPS < 50  ───────▶  ❌ KILL (Bottom 30%)               │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │ (only produced assets)                        │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  STAGE 2: EXECUTION PREDICTION (Post-Production)       │          │
│  │                                                        │          │
│  │  Models: GPT-4o + Claude Sonnet + Gemini Pro (full jury)│         │
│  │  + GPT-4o Vision (for actual creative asset analysis)   │         │
│  │  Input: finished creative asset (image/video/carousel)  │         │
│  │                                                        │          │
│  │  Output: Execution Prediction Score (EPS) 0–100        │          │
│  │  Composite = CPS × 0.55 + EPS × 0.45                   │          │
│  │                                                        │          │
│  │  (Weights start 50/50, learn per-category from          │         │
│  │   calibration data over time)                           │         │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│             Launch Top 10-15 Creatives                                │
│                      │                                               │
│                      ▼                                               │
│          Real performance data → Calibration Loop                    │
└─────────────────────────────────────────────────────────────────────┘
```

### Flow 4: Shadow Mode Calibration (PRD Gap 4)

```
┌─────────────────────────────────────────────────────────────────────┐
│                      SHADOW MODE                                     │
│                                                                      │
│  Brand connects Meta Ads API (read-only)                             │
│  OR uploads historical CSV                                           │
│  │                                                                   │
│  ▼                                                                   │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  CAMPAIGN INGESTION (campaign-ingester.ts)              │          │
│  │  Pull 6 months of:                                     │          │
│  │  • Creative assets (images, videos)                    │          │
│  │  • Ad copy text                                        │          │
│  │  • Targeting parameters                                │          │
│  │  • Performance metrics (CTR, CPA, ROAS, impressions)   │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  CISE builds Focus Group Data Pack (~3 hrs automated)   │         │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  RETROACTIVE RUN (retroactive-predictor.ts)             │         │
│  │  Every historical creative through:                     │         │
│  │  Stage 1 (concept extraction) + Stage 2 (asset analysis)│        │
│  │  Each gets a predicted composite score                  │         │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  ACCURACY TRACKING (accuracy-tracker.ts)                │         │
│  │  Correlation: predicted scores vs actual ROAS/CPA/CTR   │        │
│  │  Metric: Spearman ρ (target ≥ 0.35 launch, ≥ 0.50 90d)│         │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  CALIBRATION LOOP (calibration-loop.ts)                 │         │
│  │  Auto-adjusts: persona weights, model weights,          │         │
│  │  CPS/EPS ratio, format scoring parameters               │         │
│  │  + Self-competition detection (self-competition.ts)      │        │
│  └───────────────────────────────────────────────────────┘          │
│                                                                      │
│  Accuracy Disclosure (transparent):                                  │
│  "Current accuracy: 63%. With 3 months of your data, expect 72%."   │
└─────────────────────────────────────────────────────────────────────┘
```

### Flow 5: GTM Sequencing (PRD Gap 4 continued)

```
┌─────────────────────────────────────────────────────────────────────┐
│                    GO-TO-MARKET SEQUENCE                              │
│                                                                      │
│  Phase 1 (Months 1-3): Intelligence-Led                              │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  CISE Intelligence Reports (standalone product)         │          │
│  │  • Focus Group Packs per category                       │          │
│  │  • Pain point rankings, desire themes, triggers         │          │
│  │  • Competitive intelligence                             │          │
│  │  Pricing: ₹10,000/mo                                   │          │
│  │  Purpose: Proves data quality, builds relationship      │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │ customer trust earned                         │
│                      ▼                                               │
│  Phase 2 (Months 3-6): Shadow Prediction                             │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  CISE + Shadow Mode prediction reports                  │          │
│  │  • Retroactive predictions on their historical campaigns │         │
│  │  • Accuracy report with transparent Spearman ρ          │         │
│  │  Pricing: ₹25,000/mo                                   │          │
│  │  Purpose: Proves prediction accuracy, gets calibration  │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │ prediction accuracy ≥70%                      │
│                      ▼                                               │
│  Phase 3 (Months 6+): Full Strategy Engine                           │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  Complete Creative Strategy Engine                      │          │
│  │  • TAFP Matrix generation                               │          │
│  │  • Brief cards + creative generation                    │          │
│  │  • Ongoing recommendations                              │          │
│  │  Pricing: ₹40,000-75,000/mo                            │          │
│  │  Purpose: Full product with proven accuracy              │         │
│  └───────────────────────────────────────────────────────┘          │
└─────────────────────────────────────────────────────────────────────┘
```

### Flow 6: Creative Strategy Engine Output (PRD Gap 5)

```
┌─────────────────────────────────────────────────────────────────────┐
│              CREATIVE STRATEGY ENGINE OUTPUTS                        │
│                                                                      │
│  Input: Brand + Category                                             │
│  │                                                                   │
│  ▼                                                                   │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  OUTPUT 1: Prioritized TAFP Matrix                      │          │
│  │  Theme × Angle × Format × Persona grid                 │          │
│  │  Each cell: composite score, differentiation flags,     │          │
│  │  production approach, estimated cost/effort              │         │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  OUTPUT 2: Angle Brief Cards                            │          │
│  │  Per-angle executable creative briefs:                  │          │
│  │  • Headline, body copy, CTA                             │          │
│  │  • Visual direction + color palette                     │          │
│  │  • Music mood + voiceover tone                          │          │
│  │  • Target persona profile                               │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  OUTPUT 3: Production Priority Queue                    │          │
│  │  Ranked by: score × urgency × efficiency × diversity    │          │
│  │  "Make this first, then this, then this"                │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼ Production + Launch                           │
│                      │                                               │
│                      ▼ Real performance data flows back              │
│                      │                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  OUTPUT 4: Ongoing Recommendations                      │          │
│  │  • 🟢 Double-down alerts (high performers)              │          │
│  │  • 🔴 Kill alerts (underperformers)                     │          │
│  │  • 🟡 New opportunity alerts (market shifts)            │          │
│  │  • Budget reallocation suggestions                      │          │
│  │  • Creative fatigue predictions                         │          │
│  └───────────────────────────────────────────────────────┘          │
└─────────────────────────────────────────────────────────────────────┘
```

### Flow 7: Complete Data Flow (CISE → Persona → Evaluation)

```
┌─────────────────────────────────────────────────────────────────────┐
│                    END-TO-END DATA FLOW                               │
│                                                                      │
│  CISE Scraped Data                                                   │
│  (reviews, Reddit, YouTube, Quora, Meta AdLib, Ad Reception)         │
│  │                                                                   │
│  │  ⚠️ Self-selected vocal minority bias identified                  │
│  │  (70%+ male, 20-35, urban, English-literate)                      │
│  │                                                                   │
│  ▼                                                                   │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  Demographic Calibration Layer                          │          │
│  │  HCES (spending power) + TGI (media) + TRAI (device)   │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  Weighted Persona Jury Generated                        │          │
│  │  Reflects ACTUAL buyer demographics:                    │          │
│  │  • Tier-3 mother who WhatsApp-forward shops             │          │
│  │  • 55-yo father who clicks YouTube mid-rolls            │          │
│  │  • College student in Indore (Flipkart sale buyer)      │          │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  ┌───────────────────────────────────────────────────────┐          │
│  │  Each Persona Gets:                                     │          │
│  │  ├─ Product Intelligence (what people think about products)│       │
│  │  ├─ Ad Reception Intelligence (how people react to ads) │         │
│  │  ├─ Demographic Attributes (income, media, device)      │         │
│  │  └─ Cultural Context (language, festivals, regional)    │         │
│  └───────────────────┬───────────────────────────────────┘          │
│                      │                                               │
│                      ▼                                               │
│  Persona evaluates ad concept or finished asset                      │
│  → Multi-model jury consensus → Composite score                      │
│  → Strategy matrix ranked → Brief cards generated                    │
│  → Creative assets produced → Shadow validates                       │
│  → Calibration loop improves → Accuracy increases over time          │
└─────────────────────────────────────────────────────────────────────┘
```

---

## v1.3 Stack Summary (from PRD)

| Layer | Components | Status |
|-------|-----------|--------|
| **Data** | HCES parser, TRAI parser, RBI parser, Kantar TGI adapter, ETL orchestrator | ✅ Implemented |
| **CISE** | 8 scrapers (Amazon, Flipkart, Reddit, YouTube, Quora, Twitter, ShareChat, Meta), LLM extraction, Pack builder | ✅ Implemented |
| **Ad Reception** | YouTube ad analyzer, Reddit ad analyzer, Cross-platform analyzer | ✅ Implemented |
| **Personas** | Generator, Calibrator, Jury manager, Weighting, Multilingual (8 langs) | ✅ Implemented |
| **Strategy** | Theme extractor, Angle generator, Format recommender, Matrix builder, LLM jury | ✅ Implemented |
| **Prediction** | Concept predictor, Percentile gate, Execution predictor (vision), YouTube predictor, Brief generator, Session orchestrator | ✅ Implemented |
| **Shadow** | Campaign ingester, CSV importer, Retroactive predictor, Accuracy tracker, Calibration loop, Self-competition detector | ✅ Implemented |
| **Recommendation** | Anomaly detection, Creative fatigue, Budget reallocation | ✅ Implemented |
| **Creative** | AI copy/image/video/carousel generation, Festival adaptation, A/B variants | ✅ Implemented |
| **Compliance** | DPDP linter, Consent management | ✅ Implemented |
| **Billing** | Credit system | ✅ Implemented |
| **Monitoring** | Sentry, Performance middleware | ✅ Implemented |
