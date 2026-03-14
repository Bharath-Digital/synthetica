-- Synthetica Neon PostgreSQL Schema
-- Intelligence data: CISE, demographics, personas, predictions
-- Run against Neon serverless PostgreSQL

-- ============================================
-- CISE (Category Intelligence Scraping Engine)
-- ============================================

CREATE TABLE cise_sources (
  id BIGSERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  source_type TEXT NOT NULL,  -- 'review' | 'reddit' | 'youtube' | 'quora' | 'meta_adlib' | 'ad_reception'
  platform TEXT,              -- 'amazon_in', 'flipkart', 'reddit', 'youtube', etc.
  raw_text TEXT,
  url TEXT,
  scraped_at TIMESTAMPTZ DEFAULT NOW(),
  language TEXT DEFAULT 'en'  -- 'en', 'hi', 'ta', 'te', 'hinglish'
);
CREATE INDEX idx_cise_sources_category ON cise_sources(category, source_type);
CREATE INDEX idx_cise_sources_platform ON cise_sources(platform);

CREATE TABLE cise_extractions (
  id BIGSERIAL PRIMARY KEY,
  source_id BIGINT REFERENCES cise_sources(id) ON DELETE CASCADE,
  extraction_type TEXT NOT NULL,  -- 'product_intelligence' | 'ad_reception'
  data JSONB NOT NULL,
  model_used TEXT,                -- 'gpt-4o' | 'claude-sonnet' | 'gemini-pro'
  confidence REAL,                -- 0-1 extraction confidence
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_cise_extractions_source ON cise_extractions(source_id);

-- Focus Group Data Packs (compiled CISE intelligence per category)
CREATE TABLE focus_group_packs (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  geo TEXT NOT NULL,
  pack_data JSONB NOT NULL,  -- Full compiled intelligence
  sources_count INTEGER,
  built_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);
CREATE INDEX idx_fgp_category ON focus_group_packs(category, geo);

-- ============================================
-- Ad Reception Intelligence (v1.3 addition)
-- ============================================

CREATE TABLE category_format_preferences (
  id BIGSERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  format_type TEXT NOT NULL,      -- 'ugc' | 'static' | 'founder_video' | 'routine' | 'meme'
  sentiment_score REAL,           -- -100 to +100
  trust_level TEXT,               -- 'high' | 'medium' | 'low'
  engagement_rate_signal REAL,
  verbatim_quotes JSONB,
  source_ids BIGINT[],
  platform TEXT,
  demographic_skew TEXT
);

CREATE TABLE category_ad_fatigue (
  id BIGSERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  fatigue_trigger TEXT NOT NULL,   -- e.g. "same influencer everywhere"
  severity TEXT,                   -- 'high' | 'medium' | 'low'
  platform TEXT,
  frequency_mentioned INTEGER,
  first_seen TIMESTAMPTZ,
  trending TEXT DEFAULT 'stable'   -- 'increasing' | 'stable' | 'decreasing'
);

CREATE TABLE category_format_durability (
  id BIGSERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  format_type TEXT NOT NULL,
  avg_active_days REAL,            -- From Meta Ad Library longevity analysis
  sample_size INTEGER,
  confidence_level REAL,
  trend TEXT DEFAULT 'stable'      -- 'improving' | 'declining'
);

-- ============================================
-- Demographics: HCES (Household Consumption)
-- ============================================

CREATE TABLE demographic_hces (
  state TEXT NOT NULL,
  rural_urban TEXT NOT NULL,       -- 'rural' | 'urban'
  nccs TEXT,                       -- 'A1' | 'A2' | 'B1' | 'B2' | 'C' | 'D' | 'E'
  category TEXT NOT NULL,          -- HCES category mapped to our categories
  avg_monthly_spend REAL,
  household_pct REAL,              -- % of households in this cell
  survey_year TEXT,
  PRIMARY KEY (state, rural_urban, nccs, category)
);

-- ============================================
-- Demographics: TRAI Telecom Data
-- ============================================

CREATE TABLE demographic_telecom (
  telecom_circle TEXT NOT NULL,
  rural_urban TEXT NOT NULL,
  internet_subscribers BIGINT,
  wireless_pct REAL,
  five_g_pct REAL,
  avg_data_gb REAL,
  quarter TEXT,                    -- '2025-Q4'
  PRIMARY KEY (telecom_circle, rural_urban, quarter)
);

-- ============================================
-- Demographics: RBI Consumer Confidence
-- ============================================

CREATE TABLE demographic_rbi_confidence (
  survey_round TEXT NOT NULL,
  rural_urban TEXT NOT NULL,
  current_perception_index REAL,
  future_expectation_index REAL,
  spending_intent_pct REAL,
  survey_date DATE,
  PRIMARY KEY (survey_round, rural_urban)
);

-- ============================================
-- Persona Engine
-- ============================================

CREATE TABLE persona_configs (
  id BIGSERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  geo TEXT NOT NULL,
  persona_json JSONB NOT NULL,     -- Full persona spec for LLM prompt
  demographic_source TEXT,         -- 'hces' | 'tgi' | 'cise_derived'
  accuracy_tier TEXT DEFAULT 'experimental',  -- 'validated' | 'calibrating' | 'experimental'
  calibration_score REAL           -- Spearman ρ against real performance data
);
CREATE INDEX idx_persona_category ON persona_configs(category, geo);

-- ============================================
-- Predictions & Strategy Matrix
-- ============================================

CREATE TABLE predictions (
  id BIGSERIAL PRIMARY KEY,
  session_id TEXT NOT NULL,        -- FK to D1 strategy_sessions
  angle TEXT NOT NULL,
  format TEXT NOT NULL,
  persona_type TEXT NOT NULL,
  stage TEXT,                      -- 'concept' | 'execution'
  score REAL NOT NULL,             -- 0-100
  composite_score REAL,
  percentile_rank REAL,            -- Rank within this session
  jury_consensus REAL,             -- 0-1, higher = more agreement
  jury_details JSONB,              -- Per-persona scores + reasoning
  brief_card JSONB,                -- Generated creative brief
  actual_performance JSONB,        -- Filled after launch for calibration
  self_competition_score REAL,     -- 0-1, similarity to active creatives (F7)
  compliance_risk TEXT,            -- 'clear' | 'review_needed' | 'likely_rejection' (F8)
  compliance_flags JSONB,          -- Specific flagged phrases/claims
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_predictions_session ON predictions(session_id);
CREATE INDEX idx_predictions_score ON predictions(session_id, composite_score DESC);

-- ============================================
-- Creative Asset Embeddings (F7: Self-Competition)
-- ============================================

CREATE TABLE creative_embeddings (
  id BIGSERIAL PRIMARY KEY,
  brand_id TEXT NOT NULL,
  asset_id TEXT NOT NULL,          -- R2 object key
  full_embedding REAL[] NOT NULL,  -- Full-asset multimodal embedding
  hook_embedding REAL[],           -- First 2-3 seconds embedding
  meta_ad_id TEXT,                 -- Meta ad ID if from connected account
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_embeddings_brand ON creative_embeddings(brand_id, is_active);

-- ============================================
-- Shadow Mode Calibration
-- ============================================

CREATE TABLE shadow_calibration (
  id BIGSERIAL PRIMARY KEY,
  brand_id TEXT NOT NULL,
  predicted_rank INTEGER NOT NULL,
  actual_rank INTEGER NOT NULL,
  predicted_score REAL NOT NULL,
  actual_roas REAL,
  actual_cpa REAL,
  creative_id TEXT,
  calibration_run_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_shadow_brand ON shadow_calibration(brand_id);

-- ============================================
-- Organic Viral Scrape List (v1.4)
-- ============================================

CREATE TABLE monitored_fb_pages (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_url TEXT NOT NULL,
  page_name TEXT,
  page_category TEXT,
  follower_count INTEGER,
  status TEXT DEFAULT 'active',
  error_count INTEGER DEFAULT 0,
  last_scan_at TIMESTAMPTZ,
  last_scan_post_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_fb_pages_org ON monitored_fb_pages(org_id);
CREATE UNIQUE INDEX idx_fb_pages_url ON monitored_fb_pages(org_id, page_url);

CREATE TABLE fb_organic_posts (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_id TEXT NOT NULL REFERENCES monitored_fb_pages(id) ON DELETE CASCADE,
  fb_post_id TEXT,
  post_url TEXT NOT NULL,
  post_type TEXT NOT NULL,
  caption TEXT,
  likes_count INTEGER DEFAULT 0,
  comments_count INTEGER DEFAULT 0,
  shares_count INTEGER DEFAULT 0,
  viral_score REAL DEFAULT 0,
  raw_engagement INTEGER DEFAULT 0,
  video_duration_sec INTEGER,
  thumbnail_url TEXT,
  r2_thumbnail_key TEXT,
  posted_at TIMESTAMPTZ,
  scraped_at TIMESTAMPTZ DEFAULT NOW(),
  scan_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_fb_posts_org ON fb_organic_posts(org_id);
CREATE INDEX idx_fb_posts_page ON fb_organic_posts(page_id);
CREATE INDEX idx_fb_posts_viral ON fb_organic_posts(org_id, viral_score DESC);
CREATE INDEX idx_fb_posts_posted ON fb_organic_posts(org_id, posted_at DESC);
CREATE UNIQUE INDEX idx_fb_posts_url ON fb_organic_posts(org_id, post_url);

CREATE TABLE organic_viral_post_analyses (
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL,
  analysis_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  result JSONB,
  error TEXT,
  analyzed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, analysis_type)
);
CREATE INDEX idx_organic_viral_post_analyses_org_post ON organic_viral_post_analyses(org_id, post_id);
CREATE INDEX idx_organic_viral_post_analyses_org_status ON organic_viral_post_analyses(org_id, status, analyzed_at DESC);

CREATE TABLE organic_viral_scans (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  scan_type TEXT NOT NULL,
  status TEXT DEFAULT 'queued',
  pages_scanned INTEGER DEFAULT 0,
  new_posts_found INTEGER DEFAULT 0,
  viral_posts_found INTEGER DEFAULT 0,
  viral_threshold REAL DEFAULT 0.05,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_viral_scans_org ON organic_viral_scans(org_id);
CREATE INDEX idx_viral_scans_status ON organic_viral_scans(org_id, status);

CREATE TABLE algo_timing (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_id TEXT REFERENCES monitored_fb_pages(id) ON DELETE CASCADE,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  sample_size INTEGER NOT NULL DEFAULT 0,
  heatmap JSONB NOT NULL DEFAULT '[]',
  golden_windows JSONB NOT NULL DEFAULT '[]',
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_algo_timing_org_scope ON algo_timing(org_id) WHERE page_id IS NULL;
CREATE UNIQUE INDEX idx_algo_timing_page_scope ON algo_timing(org_id, page_id) WHERE page_id IS NOT NULL;
