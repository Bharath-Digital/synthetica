-- Synthetica Neon Migration: Viral analytics tables

-- UP

ALTER TABLE fb_organic_posts
  ADD COLUMN IF NOT EXISTS perceptual_hash TEXT;

CREATE TABLE IF NOT EXISTS viral_dna (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  primary_emotion TEXT,
  hook_style TEXT,
  payoff_style TEXT,
  story_arc TEXT,
  cta_style TEXT,
  novelty_score REAL,
  retention_score REAL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS velocity_snapshots (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  snapshot_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  minutes_since_publish INTEGER,
  views_count INTEGER,
  likes_count INTEGER,
  comments_count INTEGER,
  shares_count INTEGER,
  saves_count INTEGER,
  velocity_score REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sound_genome (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  sound_name TEXT,
  sound_creator TEXT,
  sound_url TEXT,
  sound_type TEXT,
  bpm INTEGER,
  duration_sec INTEGER,
  is_original_audio BOOLEAN NOT NULL DEFAULT FALSE,
  usage_count INTEGER,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS engagement_snapshots (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  snapshot_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reactions_count INTEGER,
  comments_count INTEGER,
  shares_count INTEGER,
  saves_count INTEGER,
  views_count INTEGER,
  engagement_rate REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS comment_sentiment (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  positive_ratio REAL,
  neutral_ratio REAL,
  negative_ratio REAL,
  sentiment_score REAL,
  sample_size INTEGER,
  top_positive_themes JSONB NOT NULL DEFAULT '[]'::jsonb,
  top_negative_themes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hook_patterns (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  pattern_type TEXT,
  hook_text TEXT,
  hook_start_ms INTEGER,
  hook_duration_ms INTEGER,
  visual_device TEXT,
  strength_score REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS geo_arbitrage (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  region_code TEXT,
  region_name TEXT,
  language_code TEXT,
  engagement_lift REAL,
  cpm_efficiency REAL,
  demand_index REAL,
  audience_fit REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hashtag_velocity (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  hashtag TEXT NOT NULL,
  snapshot_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  usage_count INTEGER,
  views_count INTEGER,
  rank_position INTEGER,
  velocity_score REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS algo_timing (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES fb_organic_posts(id) ON DELETE CASCADE,
  published_at_local TIMESTAMPTZ,
  timezone TEXT,
  day_of_week INTEGER,
  local_hour INTEGER,
  timing_bucket TEXT,
  early_velocity_score REAL,
  saturation_score REAL,
  recommendation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_viral_dna_post_id
  ON viral_dna(post_id);

CREATE INDEX IF NOT EXISTS idx_velocity_snapshots_post_id
  ON velocity_snapshots(post_id, snapshot_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sound_genome_post_id
  ON sound_genome(post_id);

CREATE INDEX IF NOT EXISTS idx_engagement_snapshots_post_id
  ON engagement_snapshots(post_id, snapshot_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_comment_sentiment_post_id
  ON comment_sentiment(post_id);

CREATE INDEX IF NOT EXISTS idx_hook_patterns_post_id
  ON hook_patterns(post_id, hook_start_ms ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_geo_arbitrage_post_id
  ON geo_arbitrage(post_id, region_code);

CREATE INDEX IF NOT EXISTS idx_hashtag_velocity_post_id
  ON hashtag_velocity(post_id, snapshot_at DESC, hashtag);

CREATE UNIQUE INDEX IF NOT EXISTS idx_algo_timing_post_id
  ON algo_timing(post_id);

-- DOWN

DROP INDEX IF EXISTS idx_algo_timing_post_id;
DROP INDEX IF EXISTS idx_hashtag_velocity_post_id;
DROP INDEX IF EXISTS idx_geo_arbitrage_post_id;
DROP INDEX IF EXISTS idx_hook_patterns_post_id;
DROP INDEX IF EXISTS idx_comment_sentiment_post_id;
DROP INDEX IF EXISTS idx_engagement_snapshots_post_id;
DROP INDEX IF EXISTS idx_sound_genome_post_id;
DROP INDEX IF EXISTS idx_velocity_snapshots_post_id;
DROP INDEX IF EXISTS idx_viral_dna_post_id;

DROP TABLE IF EXISTS algo_timing;
DROP TABLE IF EXISTS hashtag_velocity;
DROP TABLE IF EXISTS geo_arbitrage;
DROP TABLE IF EXISTS hook_patterns;
DROP TABLE IF EXISTS comment_sentiment;
DROP TABLE IF EXISTS engagement_snapshots;
DROP TABLE IF EXISTS sound_genome;
DROP TABLE IF EXISTS velocity_snapshots;
DROP TABLE IF EXISTS viral_dna;

ALTER TABLE fb_organic_posts
  DROP COLUMN IF EXISTS perceptual_hash;
