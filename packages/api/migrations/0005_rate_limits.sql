-- UP

CREATE TABLE IF NOT EXISTS organic_viral_rate_limits (
  org_id TEXT NOT NULL,
  date_key TEXT NOT NULL,
  scan_count INTEGER NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (org_id, date_key)
);

-- DOWN

DROP TABLE IF EXISTS organic_viral_rate_limits;
