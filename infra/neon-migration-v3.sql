CREATE TABLE IF NOT EXISTS algo_timing (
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

CREATE UNIQUE INDEX IF NOT EXISTS idx_algo_timing_org_scope
  ON algo_timing(org_id)
  WHERE page_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_algo_timing_page_scope
  ON algo_timing(org_id, page_id)
  WHERE page_id IS NOT NULL;

