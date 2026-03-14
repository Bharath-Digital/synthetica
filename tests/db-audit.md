# Live Database Schema Audit

- Audited at: `2026-03-14T13:18:25.684Z`
- Database: `railway`
- Schema: `public`
- Connection target: `crossover.proxy.rlwy.net:44215/railway`
- Auditor: Node.js using `pg` from `/tmp/node_modules/pg`

## Summary

| Object | Exists | Columns | Indexes | FK to `fb_organic_posts(id)` |
| --- | --- | ---: | ---: | --- |
| `viral_dna` | YES | 12 | 2 | YES |
| `velocity_snapshots` | YES | 11 | 2 | YES |
| `sound_genome` | YES | 13 | 2 | YES |
| `engagement_snapshots` | YES | 10 | 2 | YES |
| `comment_sentiment` | YES | 11 | 2 | YES |
| `hook_patterns` | YES | 10 | 2 | YES |
| `geo_arbitrage` | YES | 11 | 2 | YES |
| `hashtag_velocity` | YES | 9 | 2 | YES |
| `algo_timing` | YES | 12 | 2 | YES |
| `fb_organic_posts.perceptual_hash` | YES | 1 | n/a | n/a |

- Total rows in `fb_organic_posts`: **36**

## fb_organic_posts Verification

- `perceptual_hash` exists: **YES**
- Column type: `text`
- Nullable: `YES`
- Default: `null`

Indexes on `fb_organic_posts`:

- `fb_organic_posts_pkey` [primary]: `CREATE UNIQUE INDEX fb_organic_posts_pkey ON public.fb_organic_posts USING btree (id)`
- `idx_fb_posts_org`: `CREATE INDEX idx_fb_posts_org ON public.fb_organic_posts USING btree (org_id)`
- `idx_fb_posts_page`: `CREATE INDEX idx_fb_posts_page ON public.fb_organic_posts USING btree (page_id)`
- `idx_fb_posts_posted`: `CREATE INDEX idx_fb_posts_posted ON public.fb_organic_posts USING btree (org_id, posted_at DESC)`
- `idx_fb_posts_url` [unique]: `CREATE UNIQUE INDEX idx_fb_posts_url ON public.fb_organic_posts USING btree (org_id, post_url)`
- `idx_fb_posts_viral`: `CREATE INDEX idx_fb_posts_viral ON public.fb_organic_posts USING btree (org_id, viral_score DESC)`

## Table Details

### viral_dna

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('viral_dna_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `primary_emotion` | `text` | YES | `null` |
| `hook_style` | `text` | YES | `null` |
| `payoff_style` | `text` | YES | `null` |
| `story_arc` | `text` | YES | `null` |
| `cta_style` | `text` | YES | `null` |
| `novelty_score` | `real` | YES | `null` |
| `retention_score` | `real` | YES | `null` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `idx_viral_dna_post_id` [unique]: `CREATE UNIQUE INDEX idx_viral_dna_post_id ON public.viral_dna USING btree (post_id)`
- `viral_dna_pkey` [primary]: `CREATE UNIQUE INDEX viral_dna_pkey ON public.viral_dna USING btree (id)`

Foreign keys:

- `viral_dna_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`

### velocity_snapshots

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('velocity_snapshots_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `snapshot_at` | `timestamp with time zone` | NO | `now()` |
| `minutes_since_publish` | `integer` | YES | `null` |
| `views_count` | `integer` | YES | `null` |
| `likes_count` | `integer` | YES | `null` |
| `comments_count` | `integer` | YES | `null` |
| `shares_count` | `integer` | YES | `null` |
| `saves_count` | `integer` | YES | `null` |
| `velocity_score` | `real` | YES | `null` |
| `created_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `idx_velocity_snapshots_post_id`: `CREATE INDEX idx_velocity_snapshots_post_id ON public.velocity_snapshots USING btree (post_id, snapshot_at DESC)`
- `velocity_snapshots_pkey` [primary]: `CREATE UNIQUE INDEX velocity_snapshots_pkey ON public.velocity_snapshots USING btree (id)`

Foreign keys:

- `velocity_snapshots_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`

### sound_genome

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('sound_genome_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `sound_name` | `text` | YES | `null` |
| `sound_creator` | `text` | YES | `null` |
| `sound_url` | `text` | YES | `null` |
| `sound_type` | `text` | YES | `null` |
| `bpm` | `integer` | YES | `null` |
| `duration_sec` | `integer` | YES | `null` |
| `is_original_audio` | `boolean` | NO | `false` |
| `usage_count` | `integer` | YES | `null` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `idx_sound_genome_post_id` [unique]: `CREATE UNIQUE INDEX idx_sound_genome_post_id ON public.sound_genome USING btree (post_id)`
- `sound_genome_pkey` [primary]: `CREATE UNIQUE INDEX sound_genome_pkey ON public.sound_genome USING btree (id)`

Foreign keys:

- `sound_genome_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`

### engagement_snapshots

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('engagement_snapshots_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `snapshot_at` | `timestamp with time zone` | NO | `now()` |
| `reactions_count` | `integer` | YES | `null` |
| `comments_count` | `integer` | YES | `null` |
| `shares_count` | `integer` | YES | `null` |
| `saves_count` | `integer` | YES | `null` |
| `views_count` | `integer` | YES | `null` |
| `engagement_rate` | `real` | YES | `null` |
| `created_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `engagement_snapshots_pkey` [primary]: `CREATE UNIQUE INDEX engagement_snapshots_pkey ON public.engagement_snapshots USING btree (id)`
- `idx_engagement_snapshots_post_id`: `CREATE INDEX idx_engagement_snapshots_post_id ON public.engagement_snapshots USING btree (post_id, snapshot_at DESC)`

Foreign keys:

- `engagement_snapshots_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`

### comment_sentiment

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('comment_sentiment_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `positive_ratio` | `real` | YES | `null` |
| `neutral_ratio` | `real` | YES | `null` |
| `negative_ratio` | `real` | YES | `null` |
| `sentiment_score` | `real` | YES | `null` |
| `sample_size` | `integer` | YES | `null` |
| `top_positive_themes` | `jsonb` | NO | `'[]'::jsonb` |
| `top_negative_themes` | `jsonb` | NO | `'[]'::jsonb` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `comment_sentiment_pkey` [primary]: `CREATE UNIQUE INDEX comment_sentiment_pkey ON public.comment_sentiment USING btree (id)`
- `idx_comment_sentiment_post_id` [unique]: `CREATE UNIQUE INDEX idx_comment_sentiment_post_id ON public.comment_sentiment USING btree (post_id)`

Foreign keys:

- `comment_sentiment_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`

### hook_patterns

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('hook_patterns_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `pattern_type` | `text` | YES | `null` |
| `hook_text` | `text` | YES | `null` |
| `hook_start_ms` | `integer` | YES | `null` |
| `hook_duration_ms` | `integer` | YES | `null` |
| `visual_device` | `text` | YES | `null` |
| `strength_score` | `real` | YES | `null` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `hook_patterns_pkey` [primary]: `CREATE UNIQUE INDEX hook_patterns_pkey ON public.hook_patterns USING btree (id)`
- `idx_hook_patterns_post_id`: `CREATE INDEX idx_hook_patterns_post_id ON public.hook_patterns USING btree (post_id, hook_start_ms, id)`

Foreign keys:

- `hook_patterns_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`

### geo_arbitrage

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('geo_arbitrage_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `region_code` | `text` | YES | `null` |
| `region_name` | `text` | YES | `null` |
| `language_code` | `text` | YES | `null` |
| `engagement_lift` | `real` | YES | `null` |
| `cpm_efficiency` | `real` | YES | `null` |
| `demand_index` | `real` | YES | `null` |
| `audience_fit` | `real` | YES | `null` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `geo_arbitrage_pkey` [primary]: `CREATE UNIQUE INDEX geo_arbitrage_pkey ON public.geo_arbitrage USING btree (id)`
- `idx_geo_arbitrage_post_id`: `CREATE INDEX idx_geo_arbitrage_post_id ON public.geo_arbitrage USING btree (post_id, region_code)`

Foreign keys:

- `geo_arbitrage_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`

### hashtag_velocity

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('hashtag_velocity_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `hashtag` | `text` | NO | `null` |
| `snapshot_at` | `timestamp with time zone` | NO | `now()` |
| `usage_count` | `integer` | YES | `null` |
| `views_count` | `integer` | YES | `null` |
| `rank_position` | `integer` | YES | `null` |
| `velocity_score` | `real` | YES | `null` |
| `created_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `hashtag_velocity_pkey` [primary]: `CREATE UNIQUE INDEX hashtag_velocity_pkey ON public.hashtag_velocity USING btree (id)`
- `idx_hashtag_velocity_post_id`: `CREATE INDEX idx_hashtag_velocity_post_id ON public.hashtag_velocity USING btree (post_id, snapshot_at DESC, hashtag)`

Foreign keys:

- `hashtag_velocity_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`

### algo_timing

- Exists: **YES**
- Indexes present: **YES** (2)
- FK to `fb_organic_posts(id)`: **YES**

Columns:

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('algo_timing_id_seq'::regclass)` |
| `post_id` | `bigint` | NO | `null` |
| `published_at_local` | `timestamp with time zone` | YES | `null` |
| `timezone` | `text` | YES | `null` |
| `day_of_week` | `integer` | YES | `null` |
| `local_hour` | `integer` | YES | `null` |
| `timing_bucket` | `text` | YES | `null` |
| `early_velocity_score` | `real` | YES | `null` |
| `saturation_score` | `real` | YES | `null` |
| `recommendation` | `text` | YES | `null` |
| `created_at` | `timestamp with time zone` | NO | `now()` |
| `updated_at` | `timestamp with time zone` | NO | `now()` |

Indexes:

- `algo_timing_pkey` [primary]: `CREATE UNIQUE INDEX algo_timing_pkey ON public.algo_timing USING btree (id)`
- `idx_algo_timing_post_id` [unique]: `CREATE UNIQUE INDEX idx_algo_timing_post_id ON public.algo_timing USING btree (post_id)`

Foreign keys:

- `algo_timing_post_id_fkey`: `FOREIGN KEY (post_id) REFERENCES fb_organic_posts(id) ON DELETE CASCADE`
