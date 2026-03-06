-- Synthetica D1 Initial Schema
-- Organizations, Brands, and Strategy Sessions

CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  plan TEXT DEFAULT 'intelligence',
  session_credits INTEGER DEFAULT 10,
  meta_api_token TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE brands (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  target_geo TEXT DEFAULT '[]',
  meta_ad_account_id TEXT,
  cise_pack_id TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_brands_org_id ON brands(org_id);

CREATE TABLE strategy_sessions (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id),
  type TEXT NOT NULL DEFAULT 'full_strategy',
  status TEXT NOT NULL DEFAULT 'queued',
  theme TEXT,
  angles_count INTEGER DEFAULT 0,
  formats TEXT DEFAULT '[]',
  personas_count INTEGER DEFAULT 0,
  jury_size INTEGER DEFAULT 100,
  llm_cost_usd REAL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME
);

CREATE INDEX idx_strategy_sessions_brand_id ON strategy_sessions(brand_id);
CREATE INDEX idx_strategy_sessions_status ON strategy_sessions(status);
