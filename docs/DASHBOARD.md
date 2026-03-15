# Synthetica Dashboard Documentation

## Table of Contents
1. [Landing Page](#landing-page)
2. [Dashboard Home](#dashboard-home)
3. [Intelligence Page](#intelligence-page)
4. [Demographics Page](#demographics-page)
5. [Strategy Page](#strategy-page)
6. [Shadow Mode](#shadow-mode)
7. [Brands Management](#brands-management)
8. [Settings & Configuration](#settings--configuration)
9. [Consent Management](#consent-management)
10. [System Monitoring](#system-monitoring)
11. [Organic Viral Dashboard](#organic-viral-dashboard)
12. [Creative Studio](#creative-studio)
13. [Core Components](#core-components)

---

## Landing Page

**URL:** `/`
**File:** `packages/dashboard/src/app/(marketing)/page.tsx`
**Type:** Public marketing page (no authentication required)

### Overview
The landing page is a comprehensive marketing site designed to attract and convert Indian D2C brands. It showcases Synthetica's value proposition through multiple sections with scroll-triggered animations and responsive design.

### Page Structure & Sections

#### 1. Navigation Bar
- **Position:** Fixed at top, scrolled state changes styling
- **Elements:**
  - Logo with gradient background (Synthetica "S")
  - Navigation links (How It Works, Features, Pricing)
  - Login button (links to `/dashboard`)
- **Behavior:** Background becomes visible with backdrop blur on scroll

#### 2. Hero Section
- **Headline:** "Stop guessing. Start knowing."
- **Subheadline:** "The creative strategy engine that tells you what ad to make — before you make it."
- **Badge:** "Built for Indian D2C brands"
- **CTA Buttons:**
  - Primary: "Start Free Trial" → `/dashboard`
  - Secondary: "See Demo" → scrolls to How It Works section
- **Stats Display:**
  - 10M+ Data points
  - 85% Prediction accuracy
  - 40% Wasted spend recovered

#### 3. Problem Section
Highlights three pain points for Indian D2C brands:
1. **Guesswork-driven creatives** - teams spend weeks on campaigns that fail
2. **Expensive iteration cycles** - budget burned on failed experiments
3. **Disconnected from India** - Western frameworks miss Indian consumer nuances
- **Stat:** "Indian D2C brands waste 40% of ad spend on creatives that underperform"

#### 4. How It Works Section (ID: `how-it-works`)
Four-step journey with numbered cards and icons:

| Step | Title | Subtitle | Description |
|------|-------|----------|-------------|
| 01 | CISE Intelligence | Consumer Intelligence Scraping & Extraction | Scrapes millions of reviews across India to understand consumer wants |
| 02 | Demographics | Population-weighted calibration | Uses HCES, TRAI, RBI data for real persona representation |
| 03 | TAFP Matrix | Theme × Angle × Format × Persona | AI generates multidimensional strategy matrix |
| 04 | Brief Cards | Production-ready creative briefs | Detailed briefs with headlines, hooks, visual direction |

#### 5. Features Section (ID: `features`)
Six feature cards in 3-column grid:

1. **CISE Intelligence** - Scrapes Amazon, Flipkart, Reddit, YouTube, 50+ Indian platforms
2. **Demographic Calibration** - HCES, TRAI, RBI weighted personas
3. **Strategy Matrix** - TAFP scoring for creative permutations
4. **Prediction Engine** - AI jury votes with confidence scores
5. **Shadow Mode** - Meta ad account integration for feedback loops
6. **Compliance Check** - ASCI guidelines, platform policies, cultural sensitivity

#### 6. Pricing Section (ID: `pricing`)
Three-tier pricing model:

| Plan | Price | Highlights | Status |
|------|-------|-----------|--------|
| **Intelligence** | ₹10,000/mo | CISE pack for 1 category, Basic demographics, 5 sessions/month | Standard |
| **Strategy** | ₹40,000/mo | Everything + TAFP Matrix, Production briefs, Shadow Mode, Unlimited sessions | **Most Popular** |
| **Agency** | ₹30,000/brand/mo | Multi-brand, White-label reports, Custom integrations, API access | For agencies |

- **Trial:** 14 days free, no credit card required

#### 7. Social Proof Section
- **Testimonials:** 3 quotes from different personas (Marketing Head, Founder, Creative Director)
- **Trust Metrics:**
  - Trusted by 50+ brands
  - ₹10Cr+ ad spend optimized
  - 85% prediction accuracy

#### 8. Call-to-Action Section
- **Email Signup Form:** Capture email for personalized demo
- **Message:** "Get your first strategy session free"

#### 9. Footer
**Links organized by category:**
- **Product:** Features, Pricing, API, Documentation
- **Company:** About, Blog, Careers, Contact
- **Legal:** Privacy Policy, Terms of Service, Cookie Policy
- **Social:** Twitter, LinkedIn, GitHub

---

## Dashboard Home

**URL:** `/dashboard`
**File:** `packages/dashboard/src/app/dashboard/page.tsx`
**Type:** Protected (requires authentication)

### Overview
Dashboard home is the main landing page after login, showing user overview, quick stats, and entry points to main features.

### Page Layout

#### Header Section
- **Title:** "Dashboard" (gradient text)
- **Greeting:** "Welcome back, [user.email]"

#### Stats Grid (4 columns on desktop, responsive)
Four stat cards with trend indicators:

| Stat | Value | Trend |
|------|-------|-------|
| Active Brands | 0 | +0% (neutral) |
| Strategy Sessions | 0 | +0% (neutral) |
| Session Credits | 10 | Remaining |
| LLM Cost (Month-to-Date) | $0.00 | +0% (neutral) |

#### Empty State
Shows when user has no brands:
- **Icon:** Plus symbol in circular background
- **Headline:** "Create your first brand"
- **Description:** "Get started by creating a brand. You'll be able to build CISE packs, run strategy sessions, and connect your Meta ad accounts."
- **CTA Button:** "Create Brand" → `/dashboard/brands`

#### Recent Activity Section
- **Title:** "Recent Activity"
- Shows timeline of recent actions when data exists

---

## Intelligence Page

**URL:** `/dashboard/intelligence`
**File:** `packages/dashboard/src/app/dashboard/intelligence/page.tsx`
**Type:** Protected, Category-based

### Overview
The Intelligence page displays CISE (Category Intelligence Source Engine) insights - consumer intelligence scraped from millions of reviews, forums, and social conversations across India.

### Header Section
- **Title:** "Category Intelligence" (gradient)
- **Subtitle:** "CISE (Category Intelligence Source Engine) insights and analytics"
- **Category Selector:** Dropdown to select from SUPPORTED_CATEGORIES

### Status Cards (3-column grid)

| Card | Value | Subtitle |
|------|-------|----------|
| Sources Scraped | 2,847 | Across reviews, forums, social |
| Extractions Completed | 12,453 | Pain points, desires, triggers |
| Pack Freshness | 2 days ago | Last refreshed |

### Tab Navigation (5 Tabs)

#### Tab 1: Pain Points (Default)
**Description:** Consumer complaints, negative sentiments, problem statements

**Display:** 2-column grid of cards
**Card Content:**
- Pain point text
- Frequency bar (visual indicator of mention count)
- Frequency count with sentiment indicator (color-coded)
- Source list (shows up to 3 sources, "+N more" for additional)

**Example Data:**
- "Battery drains too quickly" - 847 mentions - Negative sentiment
- "Customer service takes forever" - 623 mentions - Strong negative

#### Tab 2: Objections
**Description:** Barriers to purchase, conversion blockers

**Display:** 2-column grid with severity badges
**Severity Color Coding:**
- High (sentiment ≤ -0.7): Red
- Medium (sentiment ≤ -0.4): Amber/Orange
- Low: Green

#### Tab 3: Language Patterns
**Description:** Exact phrases and language consumers use

**Display:** 3-column grid of cards
**Card Structure:**
- Pattern (quoted, gradient background)
- Context/usage description
- Up to 2 example quotes (italicized)

**Example Patterns:**
- "game changer" - Used when expressing transformative positive impact
- "worth every rupee" - Justifying purchase decision
- "waste of money" - Strong dissatisfaction expression

#### Tab 4: Competitor Landscape
**Description:** Mentions and sentiment analysis for competitors

**Table Columns:**
| Competitor Name | Sentiment | Mentions | Strengths | Weaknesses |
|-----------------|-----------|----------|-----------|------------|

#### Tab 5: Format Preferences
**Description:** Consumer trust and fatigue levels by ad format

**Format Metrics:**
- Video (15s): 82% trust, 35% fatigue
- Reel: 85% trust, 31% fatigue (highest trust)
- Story: 69% trust, 52% fatigue (highest fatigue)
- Carousel, Static, Collection also tracked

---

## Demographics Page

**URL:** `/dashboard/demographics`
**File:** `packages/dashboard/src/app/dashboard/demographics/page.tsx`
**Type:** Protected, State-based

### Overview
Demographics Intelligence page displays consumer data using government datasets (HCES, TRAI, RBI) calibrated to Indian consumer segments.

### Header Section
- **Title:** "Demographics Intelligence" (gradient)
- **Subtitle:** "HCES, TRAI, and RBI data for Indian consumer insights"
- **State Selector:** Dropdown with all Indian states

### Tab Navigation (5 Tabs)

#### Tab 1: Overview
**4-Column Stats:**
- Internet Subscribers: 954.4M (+2.3% QoQ)
- Consumer Confidence: RBI CPI Index 95.7 (+2.2)
- Spending Intent: 67.8%
- 5G Coverage: 42.7% (+8.5% YoY)

**Two-Column Layout:**
- **Left:** HCES Spending by NCCS Class (horizontal bars for 10 classes)
- **Right:** State Details (Urban/Rural Split, Digital Adoption Index)

#### Tab 2: Spending
**NCCS Classes Reference:**

| Class | Description | Avg Monthly |
|-------|-------------|-------------|
| A1 | Ultra High Income | ₹1,25,000 |
| A2 | High Income | ₹75,000 |
| A3 | Upper Middle | ₹45,000 |
| B1 | Middle | ₹28,000 |
| B2 | Lower Middle | ₹18,000 |
| C1 | Poor | ₹12,000 |
| C2 | Very Poor | ₹8,500 |
| D | Destitute | ₹5,500 |
| E1 | Lowest | ₹6,500 |
| E2 | Lowest | ₹3,500 |

#### Tab 3: Digital Access (TRAI Data)
**Three Feature Cards:**
1. **Internet Subscribers:** 954.4M total, 112.5% urban, 58.3% rural
2. **5G Coverage:** 42.7% coverage, 96.8% wireless, 18.4 GB avg data
3. **Smartphone Penetration:** 78.2% rate, quarterly growth trends

#### Tab 4: Consumer Sentiment (RBI Data)
**Indices:**
- Current Perception Index (CPI): 95.7
- Future Expectation Index (FEI): 124.3

**Sentiment Breakdown (4-column):**
- Spending Intent: 67.8%
- Savings Intent: 72.4%
- Employment Outlook: 61.5%
- Income Expectation: 63.4%

#### Tab 5: Personas
**Top Stats:**
- Total Personas: 2,847
- Categories Covered: 23
- Geographic Coverage: 29 states/metros

**Distribution Sections:**
- By Gender (Male 52%, Female 48%)
- By Age Group (18-24: 18%, 25-34: 28%, 35-44: 24%, 45-54: 16%, 55+: 14%)
- By City Tier (Metro 35%, Tier 2 28%, Tier 3 22%, Rural 15%)
- By Digital Access (High 32%, Medium 41%, Low 27%)

---

## Strategy Page

**URL:** `/dashboard/strategy`
**File:** `packages/dashboard/src/app/dashboard/strategy/page.tsx`

### Overview
The Strategy page displays the TAFP Matrix (Theme × Angle × Format × Persona) - AI-generated creative strategy combinations scored by likelihood of success.

### Top Bar
**Left Section:**
- **Title:** "Strategy Dashboard" (gradient)
- **Subtitle:** "TAFP Matrix - Theme × Angle × Format × Persona"

**Right Section:**
- **Session Selector:** Dropdown with session list
- **Status Badge:** Production recommendations (Produce/Revise/Kill counts)

### Three-Column Layout

#### Left Column (60%): TAFP Matrix
Scrollable matrix visualization with cells containing:
- Theme name
- Angle (creative approach)
- Format (video, carousel, static, reel, story)
- Persona avatar and name
- Composite Score (0-100)
- Recommendation status (color-coded)

#### Right Column (40%): Insights & Details

**1. Brief Card (When Cell Selected)**
- Angle Title
- Composite Score (large badge)
- Confidence Level
- Recommendation status
- Hook headline
- Key Messages (bulleted list)
- DOs & DON'Ts
- Language Tips
- Tone Description
- Visual Direction
- Action Buttons: Send to Creative Team, Download PDF, Revise Brief

**2. Decision Insights Card**
- **High-Lift Themes:** Top performers with lift metrics
- **Low-Lift Themes:** Underperformers to avoid

**3. Behavioral Portfolio Card**
- Portfolio Stats (Segments, Campaigns, Recommended Ads, Engaged People)
- Segment Performance Grid with engagement % and recommendations

---

## Shadow Mode

**URL:** `/dashboard/shadow`
**File:** `packages/dashboard/src/app/dashboard/shadow/page.tsx`

### Overview
Shadow Mode connects historical campaign data to calibrate and improve prediction accuracy over time.

### Header Section
- **Title:** "Shadow Mode" (gradient)
- **Subtitle:** "Analyze historical campaigns and calibrate prediction accuracy"
- **Action Buttons:** "Sync Now", "Connect Meta Account"

### Two-Column Layout (80/20)

#### Left Column: Campaign Data

**1. Campaign Import Section**
- Drop zone for CSV/XLSX files
- Supports Meta Ads Manager export format

**2. Shadow Predictions Table**

| Campaign / Ad Set | Predicted | Actual | Accuracy | Status |
|------------------|-----------|--------|----------|--------|
| Example Campaign | 78 | 82 | 95% | Accurate ✓ |

**Status Indicators:**
- ✓ Accurate (90%+): Green
- ⚠️ Close (80-90%): Amber
- ✗ Off (<80%): Red

#### Right Column: Calibration Metrics

**1. Accuracy Report Card**
- Spearman ρ (Correlation): 0.847
- Mean Absolute Error: ±5.2 points
- Percentile Accuracy: 89%

**2. Calibration Status Card**
- Persona weight adjustments based on accuracy

**3. Self-Competition Alerts Card**
- Audience overlap warnings
- Creative fatigue risks
- Keyword cannibalization alerts

---

## Brands Management

**URL:** `/dashboard/brands`
**File:** `packages/dashboard/src/app/dashboard/brands/page.tsx`

### Overview
Brands page allows users to create and manage multiple brands.

### Page Layout

#### Header Section
- **Title:** "Brands" (gradient)
- **CTA Button:** "+ Create Brand"

#### Create Brand Modal
**Form Fields:**
1. **Brand Name** (required)
2. **Category** (dropdown from SUPPORTED_CATEGORIES)

**Form Actions:** Cancel, Create Brand

---

## Settings & Configuration

**URL:** `/dashboard/settings`
**File:** `packages/dashboard/src/app/dashboard/settings/page.tsx`

### Two-Column Layout (6 Sections)

#### Left Column

**1. Organization Section**
- Organization Name (editable)
- Plan Tier badge
- Session Credits progress bar

**2. API Keys Section**
- Meta Ad Account (connected status)
- YouTube API Key
- Reddit Client ID

**3. LLM Configuration Section**
- Primary Model Dropdown (Claude, GPT-4, Gemini options)
- Cost Metrics: Total Cost, Tokens Used, Avg Cost/Session

#### Right Column

**4. Team Section**
- Invite form (email + role)
- Team members list with roles

**5. Billing Section**
- Current Plan card
- Usage chart (8 weeks)
- Upgrade CTA

**6. Data Retention & DPDP Compliance Section**
- Retention Period dropdown
- Compliance Status
- Data Deletion Requests

---

## Consent Management

**URL:** `/dashboard/consent`
**File:** `packages/dashboard/src/app/dashboard/consent/page.tsx`

### Overview
DPDP Act compliant consent management system.

### Tab Navigation (5 Tabs)

#### Tab 1: Banner Settings
- Banner Text (English/Hindi)
- Position (Top/Bottom)
- Color customization
- Live preview

#### Tab 2: Consent Log
Audit trail table of all consent preferences

#### Tab 3: DPA Generator
Form to generate Data Processing Agreement documents

#### Tab 4: Deletion Requests
Manage user data erasure requests with approval workflow

#### Tab 5: Compliance Score
- Overall score percentage
- 10 compliance requirements with Pass/Partial/Fail status

---

## System Monitoring

**URL:** `/dashboard/monitoring`
**File:** `packages/dashboard/src/app/dashboard/monitoring/page.tsx`

### Overview
Real-time system health monitoring dashboard.

### Service Status Grid (7 services)
- D1 Database, R2 Storage, Neon PostgreSQL
- Supabase Auth, OpenAI API, Anthropic API, Google AI API

### Performance Charts
- Request Volume (24h bar chart)
- Error Rate (24h with color coding)

### Slow Requests Table
Requests exceeding 2 seconds latency

### Active CISE Jobs
Background job monitoring with progress bars

### LLM Cost Tracker
Per-model cost breakdown (GPT-4, Claude, Gemini)

### Shadow Mode Stats
- Predictions Made
- Spearman Correlation
- Calibration Status
- Last Calibration date

---

## Organic Viral Dashboard

**URL:** `/dashboard/organic-viral`
**Files:** `packages/dashboard/src/app/dashboard/organic-viral/page.tsx`, `packages/dashboard/src/app/dashboard/organic-viral/page-detail/page.tsx`
**New Components (v2):** `PostCard.tsx`, `PostGrid.tsx`, `PostCardSkeleton.tsx`, `PageAnalyticsHeader.tsx`, `FilterBar.tsx`, `DiscoveryPanel.tsx`
**New API Routes:** `packages/api/src/routes/page-discovery.ts`
**New Libs:** `discovery-api.ts`, `page-stats-api.ts`
**Type:** Protected, Facebook organic monitoring and viral analysis

### Overview
Organic Viral Intelligence monitors Facebook pages and reels, surfaces recent post performance, and opens page-level explorers for deeper analysis. The main route includes five top-level tabs:

1. **Monitored Pages** - connected Facebook pages, scan status, and page-level entry points
2. **All Posts** - latest scanned posts in a sortable table with toggleable analysis columns
3. **This Week** - recent highlight cards ranked by viral score
4. **Crawl Status** - crawler queue and refresh status
5. **🔍 Discover** - auto-discovered Facebook pages from scraper sidebar extraction and manual FB search, with approve/reject/promote-to-monitoring workflow

### Header Actions
- **Scan Now** - queues a fresh scan
- **Bulk Ingest Reels** - opens ingestion modal for pasted URLs or uploaded screenshots
- **Add Page** - adds a Facebook page to monitoring

### Posts Table View
**Route:** `/dashboard/organic-viral`

- Lists all tracked Facebook organic posts with engagement and derived viral analytics
- Core pinned columns: **Post** (caption preview + page + post link), **Type**, **Likes**, **Comments**, **Shares**, **Viral Score**, **Posted**
- Analysis columns are toggleable from the **Columns** dropdown and can be reset to defaults
- Default visible analysis columns: **Velocity**, **Hook**, **t½**, **Sentiment**

#### Toggleable Analysis Columns (10)
1. **DNA** - inferred creative DNA / hook-type badge (for example: surprise, tutorial, challenge)
2. **Velocity** - icon-coded momentum badge (`🔴` declining, `🟡` peaking, `🟢` rising)
3. **Mirrors** - estimated count of remixes, reposts, or cross-platform copies
4. **Sound** - audio genre or mood badge from normalized sound analysis
5. **t½** - estimated decay half-life in hours for flash-vs-evergreen behavior
6. **Sentiment** - mini donut chart with positive / neutral / negative breakdown
7. **Hook** - opening-pattern / hook-archetype badge
8. **Geo** - language and market flags inferred from caption and geography signals
9. **Hashtags** - trend badge with top extracted tags (`🚀` rising, `⚡` peak, `📉` dying)
10. **Timing** - optimal posting-window badge with named time bucket

### Post Detail View
**Route:** `/dashboard/organic-viral/page-detail?id=...`

- Loads a page-level explorer with page metadata, aggregate stats, sort controls, date filters, viral score filter, and grid/list post views
- Selecting a post opens a full post detail modal with a video player when playable media is available, or a thumbnail/image fallback
- The post card shows caption, status, type, likes, comments, shares, viral score, and posted timestamp
- Current post actions in the implemented UI: **Open on Facebook** and **Download**
- Analysis area exposes **10 tabs / panels**: DNA, Velocity, Mirrors, Sound, t½, Sentiment, Hook, Geo, Hashtags, Timing
- Page-level actions on this route: **Scan Now** and **Refresh**

### Visual Post Cards (v2)
**Component:** `PostCard.tsx`, `PostGrid.tsx`, `PostCardSkeleton.tsx`

- **Card View** replaces the table for visual content scanning, toggled via Table/Cards switcher
- Each card shows:
  - Lazy-loaded R2 thumbnail with content type icon overlay (🎬 Reel, 📸 Photo, 🎥 Video, 📝 Text, 🔗 Link)
  - Play button overlay for video content
  - 2-line caption clamp with "No caption" fallback
  - Engagement row: ❤️ Likes, 💬 Comments, 🔄 Shares (compact notation: 1.2K)
  - Viral Score badge: 🟢 Hot (≥80), 🟡 Warm (≥40), 🔴 Cool (<40)
  - "Open on FB" link + Copy URL button
- **Virtual scrolling** via `react-virtuoso` handles 500+ posts without performance degradation
- **Responsive grid**: 3 columns desktop → 2 tablet → 1 mobile
- **Skeleton loading**: Pulse-animated placeholder cards during data fetch

### Page Analytics Header (v2)
**Component:** `PageAnalyticsHeader.tsx`
**API:** `GET /api/organic-viral/pages/:id/stats`

Renders above the post grid on page detail view:
- **Page identity**: Page name (large text) + formatted follower count badge
- **4 stat cards** (responsive 2x2 on mobile):
  1. 📊 Total Posts — count
  2. 🔥 Viral Posts — count + percentage
  3. 📈 Avg Engagement — formatted percentage
  4. 🏆 Top Content Type — icon + label
- **Last Scanned**: Relative time display ("2h ago")
- **Scan Now button**: Blue with refresh icon, disabled spinner when scan in progress
- Loading state: Skeleton cards with animate-pulse

### Filter Bar (v2)
**Component:** `FilterBar.tsx`

Horizontal filter bar above posts:
- **Date Range**: Dropdown — All Time, Last 7 Days, Last 30 Days, Last 90 Days
- **Content Type**: Pill buttons — All / 🎬 Reels / 📸 Photos / 🎥 Videos / 📝 Text / 🔗 Links
  - Active pill: filled blue background
  - Inactive pill: outline with hover
- **Sort**: Dropdown — Viral Score, Likes, Comments, Shares, Date Posted
- **Sort Order**: Toggle button (↑ ascending / ↓ descending)
- Filters persist in URL params for shareability

### Page Discovery (v2)
**Route:** 🔍 Discover tab on `/dashboard/organic-viral`
**Component:** `DiscoveryPanel.tsx`
**API:** `GET/POST /api/organic-viral/discovery`

Auto-discovers similar Facebook pages during scraping:

#### Discovery Sources
1. **Sidebar extraction** — scraper extracts "Related Pages" from FB page sidebar (best-effort, 5s time budget, fails silently)
2. **FB Search** — manual keyword-based discovery via `scripts/discover-pages-from-fb.mjs`

#### Discovery Workflow
- **Status pipeline**: `suggested` → `approved` → `monitoring` (or `rejected`)
- **Stats bar**: Total suggestions, approved count, monitoring count — colored badges
- **Page cards**: Name + category tag + follower count + source badge + sample post previews from JSONB
- **Actions per card**: ✅ Approve, ❌ Reject (with optional reason), ▶️ Start Monitoring, 👁️ Open on FB
- **Bulk actions**: Checkbox selection + "Approve Selected" / "Reject Selected" toolbar
- **Empty state**: Guidance message when no suggestions exist
- **Promote to monitoring**: Creates entry in `monitored_fb_pages` table automatically

#### Database
- **Table**: `discovered_fb_pages` (migration `0008_page_discovery.sql`)
- **Columns**: id, org_id, page_url, page_name, page_category, follower_count, source, status, sample_posts (JSONB), relevance_score, rejected_reason
- **Constraints**: UNIQUE(org_id, page_url), indexes on (org_id, status), source, created_at
- **Rate limit**: Max 50 discoveries per scrape session per org

### Hashtag Velocity Tab
- Backed by the organic-viral hashtag velocity pipeline and `/api/v1/organic-viral/hashtags/velocity`
- Tracks trending hashtags as **rising**, **peaked**, or **dying**
- Intended to support a hashtag velocity table and post filtering workflow from hashtag clicks

### Timing Heatmap
- Backed by `/api/v1/organic-viral/timing/optimal` and the shared organic timing normalization utilities
- Produces a **7x24** weekly heatmap of posting slots with average velocity and sample counts
- Includes **golden windows** metadata to highlight the best posting windows for an org or a specific monitored page

---

## Creative Studio

**URL:** `/dashboard/creative`
**File:** `packages/dashboard/src/app/dashboard/creative/page.tsx`

### Overview
Creative Studio generates and manages multiple creative variants with festival adaptation and multi-language support.

### Header Section
- **Title:** "Creative Studio" (gradient)
- Language toggle (9 languages)
- Compare button

### Tab Navigation (4 Tabs)
1. **Copy** - Headlines, body copy, CTAs
2. **Image Prompts** - DALL-E/Midjourney prompts
3. **Video Script** - Scene-by-scene scripts
4. **Social** - Platform-specific captions (Instagram, Facebook, Twitter)

### Three-Column Layout

#### Left (70%): Creative Variants
- Variant cards with scores
- Content specific to selected tab

#### Right (30%): Controls

**1. Festival Adapter**
8 festivals: Diwali, Holi, Eid, Onam, Pongal, Durga Puja, Christmas, Navratri

**2. Quick Actions**
- New Variants, A/B Test, Save Set, Export All

**3. Active Brand Voice**
- Brand, Category, Tone, Target info

**4. Performance Predictions**
- Engagement Rate, Click-Through, Brand Recall predictions

---

## Core Components

### Sidebar Navigation
**File:** `packages/dashboard/src/components/Sidebar.tsx`

**Navigation Items:**
1. Dashboard (home)
2. Brands (building)
3. Strategy (lightbulb)
4. Intelligence (bar chart)
5. Shadow Mode (eye)
6. Consent (shield)
7. Monitoring (analytics)

**Plan Badge:** Shows plan name, credits remaining, upgrade link

### AuthGuard Component
**File:** `packages/dashboard/src/components/AuthGuard.tsx`

- Checks Supabase session
- Redirects unauthenticated users
- Shows loading spinner while checking

### ConsentBanner Component
**File:** `packages/dashboard/src/components/consent-banner.tsx`

- Bilingual (English/Hindi)
- DPDP Act compliant
- LocalStorage persistence
- Configurable position and colors

### ErrorBoundary Component
**File:** `packages/dashboard/src/components/error-boundary.tsx`

- Catches rendering errors
- User-friendly error message
- Retry and Reload buttons

---

## Key Features Summary

| Feature | URL | Primary Purpose |
|---------|-----|-----------------|
| Landing | `/` | Marketing/onboarding |
| Dashboard | `/dashboard` | Home overview |
| Intelligence | `/dashboard/intelligence` | CISE insights |
| Demographics | `/dashboard/demographics` | Consumer data |
| Strategy | `/dashboard/strategy` | TAFP matrix |
| Shadow Mode | `/dashboard/shadow` | Prediction calibration |
| Brands | `/dashboard/brands` | Brand management |
| Settings | `/dashboard/settings` | Configuration |
| Consent | `/dashboard/consent` | DPDP compliance |
| Monitoring | `/dashboard/monitoring` | System health |
| Organic Viral | `/dashboard/organic-viral` | Facebook organic monitoring and viral analytics |
| Organic Viral Discover | `/dashboard/organic-viral` (Discover tab) | Auto-discover similar Facebook pages |
| Creative | `/dashboard/creative` | Content generation |
