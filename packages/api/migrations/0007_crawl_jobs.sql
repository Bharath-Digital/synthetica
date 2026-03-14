-- Crawl jobs table for reel chain crawler instance rotation system
-- Tracks crawl progress per page with instance count, phase, and reels found

CREATE TABLE IF NOT EXISTS organic_viral_crawl_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  page_name TEXT,
  page_url TEXT,
  status TEXT DEFAULT 'queued',
  phase TEXT DEFAULT 'discovery',
  reels_found INTEGER DEFAULT 0,
  reels_target INTEGER DEFAULT 200,
  instances_used INTEGER DEFAULT 0,
  consecutive_empty INTEGER DEFAULT 0,
  last_reel_url TEXT,
  error TEXT,
  proxy_endpoint TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_crawl_jobs_org_status ON organic_viral_crawl_jobs(org_id, status);
CREATE INDEX IF NOT EXISTS idx_crawl_jobs_page ON organic_viral_crawl_jobs(page_id, status);

-- DOWN
-- DROP TABLE IF EXISTS organic_viral_crawl_jobs;
