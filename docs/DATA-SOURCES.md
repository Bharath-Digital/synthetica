# Data Sources

Synthetica uses two categories of data: **consumer intelligence** (scraped) and **demographic calibration** (purchased/free datasets). This document details every data source, its purpose, cost, and how it's used.

## Table of Contents

- [Consumer Intelligence (CISE)](#consumer-intelligence-cise)
- [Demographic Calibration](#demographic-calibration)
- [Ad Reception Intelligence](#ad-reception-intelligence)
- [Source Tiering (Legal Risk)](#source-tiering)
- [Data Flow](#data-flow)

---

## Consumer Intelligence (CISE)

CISE (Consumer Intelligence Scraping & Extraction) collects what real consumers say about products and ads in their natural language.

### Source Registry

| # | Source | Type | Access Method | Legal Tier | File | Data Captured |
|---|--------|------|--------------|------------|------|---------------|
| 1 | **Amazon.in** | Product reviews | Web scraping | Tier 1 ✅ | `scrapers/amazon.ts` | Star ratings, review text, verified purchase, helpful votes, review date |
| 2 | **Flipkart** | Product reviews | Web scraping | Tier 1 ✅ | `scrapers/flipkart.ts` | Ratings, review text, certified buyer, upvotes, images |
| 3 | **Reddit** | Discussions | OAuth2 API | Tier 1 ✅ | `apis/reddit.ts` | Posts + comments, upvotes, sentiment, subreddit context |
| 4 | **YouTube** | Video comments | Data API v3 | Tier 1 ✅ | `apis/youtube.ts` | Comments, like count, reply count, channel context |
| 5 | **Quora** | Q&A threads | Web scraping | Tier 2 ⚠️ | `scrapers/quora.ts` | Questions, answers, upvotes, topic tags |
| 6 | **Twitter/X** | Tweets | API v2 | Tier 3 🔴 | `scrapers/twitter.ts` | Tweets (7-day), likes, retweets, replies, language+geo filter |
| 7 | **ShareChat** | Vernacular posts | Web scraping | Tier 3 🔴 | `scrapers/sharechat.ts` | Trending posts in Hindi, Tamil, Telugu, Kannada, Malayalam |
| 8 | **Meta Ad Library** | Active ads | Official API | Tier 1 ✅ | `apis/meta-adlib.ts` | Ad creative, spend ranges, duration, impressions, format |

### LLM Extraction

Raw scraped data passes through the extraction pipeline to produce structured intelligence:

| Extraction Type | Output | Model |
|----------------|--------|-------|
| **Product Intelligence** | Pain points, desires, triggers, objections, price anchors | GPT-4o / Claude Sonnet |
| **Ad Reception** | Format preferences, fatigue signals, cultural triggers | GPT-4o / Gemini Pro |
| **Competitive Intelligence** | Competitor mentions, positioning, share of voice | Claude Sonnet |

### Focus Group Data Packs

Extractions are compiled into **Focus Group Data Packs** — one per category + geography. A pack contains:

- Top 20 pain points (ranked by frequency across sources)
- Top 15 desire themes
- Top 10 purchase triggers (seasonal, event-based, emotional)
- Top 10 objections (with severity scores)
- Price sensitivity ranges (anchored to actual review mentions)
- Competitor landscape (mentions, sentiment, positioning)

---

## Demographic Calibration

CISE data has a known bias: scraped content comes from a self-selected vocal minority (disproportionately male, 20-35, urban, English/Hinglish-literate). Demographic calibration corrects this so personas reflect the **actual buyer population**.

### Dataset 1: NSSO HCES 2023-24

| Attribute | Detail |
|-----------|--------|
| **Full Name** | National Sample Survey — Household Consumption Expenditure Survey |
| **Source** | Ministry of Statistics (MoSPI) / National Statistics Office |
| **Cost** | **Free** — microdata on [microdata.gov.in](https://microdata.gov.in) |
| **Coverage** | ~260,000 households, all states, rural + urban |
| **Granularity** | State-level, district-level, 300+ item categories |
| **File** | `services/demographics/hces.ts` |

**What we extract:**
- Spending by category (personal care, supplements, cleaning, etc.)
- Segmented by: state, rural/urban, income decile, household size, education

**Persona impact:**
- Price sensitivity calibration
- Example: Reddit says ₹1,499 is the top protein powder price anchor. HCES tells us what % of Bihar vs. Maharashtra households can actually afford that.

### Dataset 2: Kantar TGI India

| Attribute | Detail |
|-----------|--------|
| **Full Name** | Target Group Index India |
| **Source** | Kantar (paid subscription) |
| **Cost** | **₹5-15 lakh/year** (deferred until revenue) |
| **Coverage** | 30,000+ respondents, media consumption + brand affinity |
| **Granularity** | Cross-tabulated with NCCS classes |
| **File** | `services/demographics/kantar-tgi.ts` |

**What we extract:**
- Media consumption patterns by NCCS class
- Brand affinity and category usage
- Platform preference (which apps, how much time)

**Persona impact:**
- Media behavior grounding
- Example: 45-year-old NCCS-C Lucknow person's scroll behavior is fundamentally different from 24-year-old NCCS-A Bangalore — TGI quantifies exactly how.

### Dataset 3: TRAI + IAMAI Reports

| Attribute | Detail |
|-----------|--------|
| **Full Name** | Telecom Regulatory Authority of India + Internet and Mobile Association of India |
| **Source** | [trai.gov.in](https://trai.gov.in) + IAMAI reports |
| **Cost** | **Free** (TRAI) + **₹2-3 lakh/year** (IAMAI) |
| **Coverage** | 1B+ telecom subscribers, 22 circles |
| **Granularity** | State/circle level, 4G/5G/device/OS data |
| **File** | `services/demographics/trai.ts` |

**What we extract:**
- 4G/5G penetration by state
- Device types (smartphone tier, feature phone %)
- Internet usage patterns

**Persona impact:**
- Device and connectivity grounding
- Example: Don't recommend vertical video ads for a persona in a state where 40% are still on feature phones.

### Dataset 4: RBI Consumer Confidence

| Attribute | Detail |
|-----------|--------|
| **Full Name** | RBI Consumer Confidence Survey (RCCS + UCCS) |
| **Source** | [rbi.org.in](https://rbi.org.in) |
| **Cost** | **Free** |
| **Coverage** | 19 cities (RCCS), urban consumer confidence indices |
| **File** | `services/demographics/rbi.ts` |

**What we extract:**
- Consumer confidence indices by city
- Spending intention scores
- Economic sentiment (current vs. future expectations)

### Cost Summary

| Dataset | Annual Cost | Status |
|---------|------------|--------|
| NSSO HCES | Free | ✅ Active |
| TRAI Reports | Free | ✅ Active |
| RBI RCCS/UCCS | Free | ✅ Active |
| IAMAI Reports | ₹2-3L/year | 🔜 After revenue |
| Kantar TGI India | ₹5-15L/year | 🔜 After revenue |
| **Total (Phase 1)** | **₹0** | |
| **Total (Phase 2)** | **₹7-18L/year** | |

---

## Ad Reception Intelligence

A v1.3 addition that captures how people **react to ads** (not just products).

| Source | What It Captures | File |
|--------|-----------------|------|
| YouTube ad comments | Comments on branded content, mid-rolls, pre-rolls | `ad-reception/youtube-ads.ts` |
| Reddit ad threads | r/IndianGaming, r/india discussions about specific campaigns | `ad-reception/reddit-ads.ts` |
| Cross-platform | Aggregated format preferences + fatigue signals | `ad-reception/analyzer.ts` |

**Output tables (Neon PG):**

| Table | Purpose |
|-------|---------|
| `category_format_preferences` | Which ad formats resonate per category (sentiment -100 to +100) |
| `category_ad_fatigue` | Fatigue triggers + severity (High/Medium/Low) |
| `category_cultural_triggers` | Cultural sensitivities + recommendations |
| `category_format_durability` | Average active days per format type |

---

## Source Tiering

Sources are tiered by legal risk for scraping:

| Tier | Risk | Sources | Approach |
|------|------|---------|----------|
| **Tier 1** ✅ | Low | Reddit API, YouTube API, Amazon reviews, Flipkart reviews, Meta Ad Library | Official APIs where available, ToS-compliant scraping for reviews |
| **Tier 2** ⚠️ | Medium | Quora | Web scraping with rate limits, no login required |
| **Tier 3** 🔴 | High | Twitter/X, ShareChat, Moj | API access (Twitter v2), web scraping (ShareChat). Use cautiously. |

**Policy:** Tier 1 sources are always preferred. Tier 2 used with rate limiting. Tier 3 available but optional — disable in production if risk is unacceptable.

---

## Data Flow

```
Tier 1-3 Sources → CISE Scrapers → LLM Extraction → Focus Group Packs
                                                          │
HCES + TRAI + RBI → ETL Orchestrator → Weight Calculator ─┤
                                                          │
                                              Weighted Persona Jury
                                                          │
                                              TAFP Matrix → Brief Cards
```

The key insight: CISE tells us **what people say**. Demographics tell us **who the actual buyers are**. The calibration layer bridges the gap so personas don't all sound like Reddit users.
