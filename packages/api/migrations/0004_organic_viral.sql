-- Synthetica D1 Migration: Organic Viral scan jobs

-- UP

CREATE TABLE IF NOT EXISTS organic_viral_scan_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  scan_type TEXT NOT NULL DEFAULT 'initial',
  status TEXT NOT NULL DEFAULT 'queued',
  pages_scanned INTEGER DEFAULT 0,
  new_posts_found INTEGER DEFAULT 0,
  viral_posts_found INTEGER DEFAULT 0,
  started_at DATETIME,
  completed_at DATETIME,
  error TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_viral_scan_jobs_org ON organic_viral_scan_jobs(org_id);
CREATE INDEX IF NOT EXISTS idx_viral_scan_jobs_status ON organic_viral_scan_jobs(status);

-- DOWN

DROP INDEX IF EXISTS idx_viral_scan_jobs_status;
DROP INDEX IF EXISTS idx_viral_scan_jobs_org;
DROP TABLE IF EXISTS organic_viral_scan_jobs;
