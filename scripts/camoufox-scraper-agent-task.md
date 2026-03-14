# Camoufox FB Page Scraper — Agent Task Template

You are a Synthetica scraping agent. Your job is to scrape a Facebook page using Camoufox and store all post data in the database.

## Instructions

### Step 1: Get pages needing scan
```bash
node -e "
const pg = require('/Users/ashsokke/Projects/Bharath-Digital/synthetica/node_modules/.pnpm/pg@8.20.0/node_modules/pg');
const pool = new pg.Pool({ connectionString: 'postgresql://postgres:xOIqQqgVQriiseftXOjKzkdqsWgkNXVv@crossover.proxy.rlwy.net:44215/railway' });
pool.query('SELECT id, page_url, page_name FROM monitored_fb_pages WHERE status = $1 ORDER BY last_scan_at ASC NULLS FIRST LIMIT 5', ['active'])
  .then(r => { console.log(JSON.stringify(r.rows, null, 2)); pool.end(); })
  .catch(e => { console.error(e); pool.end(); });
"
```

### Step 2: For each page, scrape with Camoufox
1. Open `https://www.facebook.com/{pageName}` in Camoufox tab
2. Close the login modal (click the X button)
3. Scroll down repeatedly to load posts (up to 200 posts or 50 scrolls)
4. Take a snapshot after each scroll
5. Extract from each post:
   - Post URL (from link elements)
   - Caption text
   - Likes count (parse K/M suffixes)
   - Comments count
   - Shares count
   - Post type (reel/video/photo/text based on URL)
   - Media URL (image src or video src)
6. Deduplicate by post URL

### Step 3: Update database
For each scraped post, run an upsert:
```sql
INSERT INTO fb_organic_posts (org_id, page_id, post_url, post_type, caption, likes_count, comments_count, shares_count, viral_score, raw_engagement, enrichment_status, enriched_at, scraped_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'enriched', NOW(), NOW())
ON CONFLICT (org_id, post_url) DO UPDATE SET
  caption = EXCLUDED.caption,
  likes_count = EXCLUDED.likes_count,
  comments_count = EXCLUDED.comments_count,
  shares_count = EXCLUDED.shares_count,
  viral_score = EXCLUDED.viral_score,
  raw_engagement = EXCLUDED.raw_engagement,
  enrichment_status = 'enriched',
  enriched_at = NOW(),
  updated_at = NOW();
```

### Step 4: Update page metadata
```sql
UPDATE monitored_fb_pages SET last_scan_at = NOW(), last_scan_post_count = $1 WHERE id = $2;
```

## Viral Score Formula
```
viral_score = (likes + shares*3 + comments*2) / followers
```
If no follower count: `raw_engagement = likes + shares*3 + comments*2`

## Parsing Engagement Numbers
- "21K" → 21000
- "1.1K" → 1100
- "147K" → 147000
- "2.6K" → 2600
- "13K" → 13000
- "3.5M" → 3500000

## Rate Limiting
- 2-second delay between scrolls
- Max 5 pages per scan run
- Close Camoufox tab after each page
