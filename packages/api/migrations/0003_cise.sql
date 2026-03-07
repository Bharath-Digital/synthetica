-- Synthetica D1 Migration: CISE packs, sources, extractions, and jobs

-- UP

CREATE TABLE IF NOT EXISTS cise_packs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  brand_id TEXT NOT NULL REFERENCES brands(id),
  category TEXT NOT NULL,
  geo TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  requested_sources TEXT NOT NULL DEFAULT '[]',
  source_counts TEXT NOT NULL DEFAULT '{}',
  sources_count INTEGER NOT NULL DEFAULT 0,
  pack_data TEXT NOT NULL DEFAULT '{}',
  built_at DATETIME,
  expires_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME,
  error TEXT
);

CREATE INDEX IF NOT EXISTS idx_cise_packs_org_id ON cise_packs(org_id);
CREATE INDEX IF NOT EXISTS idx_cise_packs_brand_id ON cise_packs(brand_id);
CREATE INDEX IF NOT EXISTS idx_cise_packs_category_geo ON cise_packs(category, geo);

CREATE TABLE IF NOT EXISTS cise_sources (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES cise_packs(id),
  category TEXT NOT NULL,
  source_type TEXT NOT NULL,
  platform TEXT,
  raw_text TEXT,
  url TEXT,
  scraped_at DATETIME NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_cise_sources_pack_id ON cise_sources(pack_id);
CREATE INDEX IF NOT EXISTS idx_cise_sources_category ON cise_sources(category);
CREATE INDEX IF NOT EXISTS idx_cise_sources_platform ON cise_sources(platform);

CREATE TABLE IF NOT EXISTS cise_extractions (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES cise_packs(id),
  source_id TEXT NOT NULL REFERENCES cise_sources(id),
  extraction_type TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  model_used TEXT,
  confidence REAL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_cise_extractions_pack_id ON cise_extractions(pack_id);
CREATE INDEX IF NOT EXISTS idx_cise_extractions_source_id ON cise_extractions(source_id);

CREATE TABLE IF NOT EXISTS cise_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  category TEXT NOT NULL,
  geo TEXT NOT NULL,
  platforms TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'queued',
  progress TEXT NOT NULL DEFAULT '{}',
  result_pack_id TEXT REFERENCES cise_packs(id),
  webhook_url TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  started_at DATETIME,
  completed_at DATETIME,
  error TEXT
);

CREATE INDEX IF NOT EXISTS idx_cise_jobs_org_id ON cise_jobs(org_id);
CREATE INDEX IF NOT EXISTS idx_cise_jobs_status ON cise_jobs(status);
CREATE INDEX IF NOT EXISTS idx_cise_jobs_pack_id ON cise_jobs(result_pack_id);

-- DOWN

DROP INDEX IF EXISTS idx_cise_jobs_pack_id;
DROP INDEX IF EXISTS idx_cise_jobs_status;
DROP INDEX IF EXISTS idx_cise_jobs_org_id;
DROP TABLE IF EXISTS cise_jobs;

DROP INDEX IF EXISTS idx_cise_extractions_source_id;
DROP INDEX IF EXISTS idx_cise_extractions_pack_id;
DROP TABLE IF EXISTS cise_extractions;

DROP INDEX IF EXISTS idx_cise_sources_platform;
DROP INDEX IF EXISTS idx_cise_sources_category;
DROP INDEX IF EXISTS idx_cise_sources_pack_id;
DROP TABLE IF EXISTS cise_sources;

DROP INDEX IF EXISTS idx_cise_packs_category_geo;
DROP INDEX IF EXISTS idx_cise_packs_brand_id;
DROP INDEX IF EXISTS idx_cise_packs_org_id;
DROP TABLE IF EXISTS cise_packs;
