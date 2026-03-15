-- Migration 0009: Add viral filter outcome tracking
-- Tracks which posts were auto-filtered by the scraper's viral filter

ALTER TABLE fb_organic_posts
  ADD COLUMN IF NOT EXISTS filter_outcome TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS filter_reason TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT FALSE;

-- Index for finding quarantined/needs-review posts
CREATE INDEX IF NOT EXISTS idx_fb_organic_posts_needs_review 
  ON fb_organic_posts (org_id, needs_review) 
  WHERE needs_review = TRUE;

-- Index for filter outcome analytics
CREATE INDEX IF NOT EXISTS idx_fb_organic_posts_filter_outcome 
  ON fb_organic_posts (org_id, filter_outcome) 
  WHERE filter_outcome IS NOT NULL;

-- Comment explaining the filter outcomes
COMMENT ON COLUMN fb_organic_posts.filter_outcome IS 
  'Viral filter decision: pass, override, skip (enforce mode only), quarantine';
COMMENT ON COLUMN fb_organic_posts.filter_reason IS 
  'Human-readable reason for the filter decision (e.g., "shares=600 >= 500")';
COMMENT ON COLUMN fb_organic_posts.needs_review IS 
  'TRUE for quarantined posts where engagement could not be parsed';
