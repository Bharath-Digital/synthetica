-- Synthetica D1 Migration: Shadow Campaigns & Credit Transactions
-- Shadow Mode for A/B testing predicted vs actual ad performance
-- Credit system for metered billing

-- UP

-- Shadow campaigns store predicted ads alongside actual campaign results
-- Used for backtesting strategy engine predictions against real performance
CREATE TABLE shadow_campaigns (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id),
  ad_id TEXT,                          -- External ad platform ID (Meta, Google, etc.)
  ad_text TEXT,                        -- Ad copy text
  media_type TEXT,                     -- image, video, carousel
  format TEXT,                         -- story, feed, reel, etc.
  platform TEXT,                       -- meta, google, tiktok, youtube
  start_date DATETIME,
  end_date DATETIME,
  -- Actual performance metrics from ad platform
  impressions INTEGER,
  clicks INTEGER,
  ctr REAL,                            -- Click-through rate
  conversions INTEGER,
  conversion_rate REAL,
  spend REAL,                          -- Total spend in USD
  cpm REAL,                            -- Cost per mille
  roas REAL,                           -- Return on ad spend
  -- Synthetica predictions
  predicted_score REAL,                -- Strategy engine prediction (0-100)
  actual_rank INTEGER,                 -- Actual performance rank in cohort
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Index for querying campaigns by brand
CREATE INDEX idx_shadow_brand ON shadow_campaigns(brand_id);

-- Index for time-based queries
CREATE INDEX idx_shadow_dates ON shadow_campaigns(start_date, end_date);

-- Credit transactions track usage for billing
-- Positive amounts = credits purchased, negative = credits consumed
CREATE TABLE credit_transactions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  amount INTEGER NOT NULL,             -- Positive for purchases, negative for usage
  reason TEXT,                         -- 'strategy_session', 'cise_generation', 'purchase', etc.
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Index for querying transactions by org
CREATE INDEX idx_credits_org ON credit_transactions(org_id);

-- Index for time-based billing queries
CREATE INDEX idx_credits_date ON credit_transactions(created_at);

-- DOWN

DROP INDEX IF EXISTS idx_credits_date;
DROP INDEX IF EXISTS idx_credits_org;
DROP TABLE IF EXISTS credit_transactions;
DROP INDEX IF EXISTS idx_shadow_dates;
DROP INDEX IF EXISTS idx_shadow_brand;
DROP TABLE IF EXISTS shadow_campaigns;
