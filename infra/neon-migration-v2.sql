ALTER TABLE fb_organic_posts ADD COLUMN IF NOT EXISTS media_type TEXT;
ALTER TABLE fb_organic_posts ADD COLUMN IF NOT EXISTS media_url TEXT;
ALTER TABLE fb_organic_posts ADD COLUMN IF NOT EXISTS r2_video_key TEXT;
ALTER TABLE fb_organic_posts ADD COLUMN IF NOT EXISTS r2_original_key TEXT;
ALTER TABLE fb_organic_posts ADD COLUMN IF NOT EXISTS media_width INTEGER;
ALTER TABLE fb_organic_posts ADD COLUMN IF NOT EXISTS media_height INTEGER;
ALTER TABLE fb_organic_posts ADD COLUMN IF NOT EXISTS enrichment_status TEXT DEFAULT 'pending';
ALTER TABLE fb_organic_posts ADD COLUMN IF NOT EXISTS enriched_at TIMESTAMPTZ;
