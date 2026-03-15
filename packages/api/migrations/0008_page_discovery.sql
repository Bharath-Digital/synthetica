-- Synthetica Neon Migration: Page Discovery
-- Stores Facebook pages discovered via scraping (Related Pages sidebar, FB Search, directories)

-- UP

CREATE TABLE IF NOT EXISTS discovered_fb_pages (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_url TEXT NOT NULL,
  page_name TEXT,
  page_category TEXT,
  follower_count INTEGER,
  source TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'suggested',
  sample_posts JSONB DEFAULT '[]'::jsonb,
  relevance_score REAL,
  rejected_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, page_url)
);

CREATE INDEX IF NOT EXISTS idx_discovered_pages_org_status
  ON discovered_fb_pages(org_id, status);

CREATE INDEX IF NOT EXISTS idx_discovered_pages_source
  ON discovered_fb_pages(source);

CREATE INDEX IF NOT EXISTS idx_discovered_pages_created
  ON discovered_fb_pages(created_at DESC);

-- DOWN

DROP INDEX IF EXISTS idx_discovered_pages_created;
DROP INDEX IF EXISTS idx_discovered_pages_source;
DROP INDEX IF EXISTS idx_discovered_pages_org_status;
DROP TABLE IF EXISTS discovered_fb_pages;
