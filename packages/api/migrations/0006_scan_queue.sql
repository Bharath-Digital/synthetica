-- Synthetica D1 Migration: Organic Viral scan queue

-- UP

CREATE TABLE IF NOT EXISTS organic_viral_scan_queue (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  scan_type TEXT DEFAULT 'full',
  status TEXT DEFAULT 'pending',
  priority INTEGER DEFAULT 5,
  posts_found INTEGER DEFAULT 0,
  media_downloaded INTEGER DEFAULT 0,
  started_at DATETIME,
  completed_at DATETIME,
  error TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scan_queue_status ON organic_viral_scan_queue(status, priority);
CREATE INDEX IF NOT EXISTS idx_scan_queue_org ON organic_viral_scan_queue(org_id);

-- DOWN

DROP INDEX IF EXISTS idx_scan_queue_org;
DROP INDEX IF EXISTS idx_scan_queue_status;
DROP TABLE IF EXISTS organic_viral_scan_queue;
