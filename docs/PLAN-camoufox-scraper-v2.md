# Organic Viral Scraper v2 — Camoufox-First Architecture

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        DASHBOARD (CF Pages)                      │
│  Add Page → Bulk URLs → Screenshots → Page Detail (200 posts)   │
│  Grid view with video/image previews from R2 CDN                │
└────────────────────────┬────────────────────────────────────────┘
                         │ API calls
┌────────────────────────▼────────────────────────────────────────┐
│                    CF WORKER (API + DB only)                     │
│  • CRUD for pages, posts, scans                                 │
│  • Serves data from Railway Postgres via Hyperdrive              │
│  • Serves media URLs from R2                                     │
│  • Screenshot AI ingestion (GPT-4o-mini vision)                  │
│  • NO scraping. Zero fetch() to Facebook.                        │
│  • On page add / scan trigger → writes "pending_scan" to DB     │
└────────────────────────┬────────────────────────────────────────┘
                         │ DB polling (every 5 min)
┌────────────────────────▼────────────────────────────────────────┐
│              LOCAL SCRAPER (OpenClaw + Camoufox)                  │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │ Camoufox #1  │  │ Camoufox #2  │  │ Camoufox #3  │           │
│  │ (Page A)     │  │ (Page B)     │  │ (Page C)     │           │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘           │
│         │                  │                  │                   │
│         ▼                  ▼                  ▼                   │
│  ┌─────────────────────────────────────────────────┐             │
│  │              MEDIA PIPELINE                      │             │
│  │  • Download video (yt-dlp for FB videos)         │             │
│  │  • Generate thumbnail (ffmpeg first frame)       │             │
│  │  • Upload to R2 (synthetica-assets bucket)       │             │
│  │  • Store R2 keys in DB                           │             │
│  └──────────────────────┬──────────────────────────┘             │
│                         │                                        │
│                         ▼                                        │
│                   Railway Postgres                                │
│                   (via direct TCP)                                │
└──────────────────────────────────────────────────────────────────┘
```

## Phase 1: Strip CF Worker Scraping + Build Camoufox Scanner

### 1A. Strip scraping from CF Worker
**Files:** `packages/api/src/routes/organic-viral.ts`, `packages/api/src/services/organic-viral/scan-job.ts`

- Remove `scrapeIndividualPost()` calls from `runPostIngestion()` — just store stubs
- Remove `scrapePagePosts()` calls from `handleOnDemandScan()` 
- `POST /posts/ingest` → stores URLs as stubs, marks scan job as `pending_enrichment`
- `POST /pages` → stores page, creates scan job with status `pending_scan`
- `POST /scan` → creates scan job with status `pending_scan`
- Add `GET /scan-jobs/pending` → returns jobs needing Camoufox (polled by local scraper)
- Add `PATCH /scan-jobs/:id` → local scraper updates job status/progress
- Add `POST /posts/:id/media` → upload media URLs after R2 storage

### 1B. Camoufox Page Scanner Script
**File:** `scripts/scrape-page.mjs`

Per-page scan flow:
1. Open FB page in Camoufox (`https://www.facebook.com/BodyScienceAI`)
2. Close login modal
3. Scroll down repeatedly (up to 200 posts or 50 scrolls)
4. For each post visible:
   - Extract: caption, post URL, post type (reel/photo/video/text/link)
   - Extract: likes, comments, shares (parse K/M abbreviations)
   - Extract: thumbnail URL from `og:image` or visible `<img>` 
   - Extract: video URL from `<video>` element or data attributes
   - Extract: posted date (relative → absolute)
5. Deduplicate by post URL
6. Write all posts to DB via `enrich-posts.mjs --update`

**Parallelism:** Spawn up to 3 Camoufox tabs simultaneously for different pages.

### 1C. Enrichment Cron (OpenClaw)
**Config:** `~/.openclaw/cron/jobs.json`

- Runs every 5 minutes
- Checks DB for `pending_scan` or `pending_enrichment` jobs
- Spawns Camoufox scraper sub-agent per page (max 3 parallel)
- Updates job status: `pending_scan` → `scanning` → `complete`

## Phase 2: Media Pipeline (R2 Storage)

### 2A. Video Download
**Tool:** `yt-dlp` (works with Facebook video URLs)

```bash
yt-dlp --no-check-certificate -f "best[height<=720]" \
  -o "/tmp/synthetica-media/%(id)s.%(ext)s" \
  "https://www.facebook.com/reel/1412531767206466"
```

- Max resolution: 720p (balance quality vs storage)
- Max file size: 50MB per video
- Fallback: if yt-dlp fails, store thumbnail only

### 2B. Thumbnail Generation
```bash
ffmpeg -i video.mp4 -vframes 1 -q:v 2 -vf "scale=480:-1" thumbnail.jpg
```

- For images: download directly, resize to 480px wide
- For videos: extract first frame as thumbnail
- Store both original + thumbnail

### 2C. R2 Upload Structure
```
synthetica-assets/
  organic-viral/
    {org_id}/
      {page_id}/
        {post_id}/
          thumbnail.jpg      (480px, <100KB)
          video.mp4           (720p, <50MB)
          original.jpg        (for photo posts)
```

### 2D. DB Schema Addition
```sql
ALTER TABLE fb_organic_posts ADD COLUMN media_type TEXT;        -- 'video' | 'image' | 'link'
ALTER TABLE fb_organic_posts ADD COLUMN media_url TEXT;         -- original FB media URL
ALTER TABLE fb_organic_posts ADD COLUMN r2_video_key TEXT;      -- R2 key for downloaded video
ALTER TABLE fb_organic_posts ADD COLUMN r2_original_key TEXT;   -- R2 key for original image
ALTER TABLE fb_organic_posts ADD COLUMN media_width INTEGER;
ALTER TABLE fb_organic_posts ADD COLUMN media_height INTEGER;
ALTER TABLE fb_organic_posts ADD COLUMN video_duration_sec INTEGER;
```

### 2E. R2 CDN URL
Serve media via CF Worker:
```
GET /api/v1/organic-viral/media/{org_id}/{page_id}/{post_id}/thumbnail.jpg
GET /api/v1/organic-viral/media/{org_id}/{page_id}/{post_id}/video.mp4
```

Or use R2 custom domain (faster): `https://media.synthetica.bharath-digital.com/organic-viral/...`

## Phase 3: Dashboard Page Detail View

### 3A. Page Detail Route
**Route:** `/dashboard/organic-viral/pages/[pageId]`

- Header: Page name, follower count, total posts, last scan date, "Scan Now" button
- Stats row: Total likes, avg engagement, viral rate
- Grid view (default): 4-column card grid
  - Each card: thumbnail/video preview, caption (truncated), engagement stats
  - Click to expand → full post detail with video player
- List view (toggle): table format like current "All Posts" tab
- Sort by: viral score, likes, comments, shares, date posted
- Filter by: post type (reel/photo/video), date range, min viral score

### 3B. Post Card Component
```
┌────────────────────────┐
│  ┌──────────────────┐  │
│  │   VIDEO/IMAGE    │  │
│  │   PREVIEW        │  │
│  │   ▶ (play icon)  │  │
│  └──────────────────┘  │
│  Caption text here...  │
│  👍 147K  💬 1.1K      │
│  🔄 13K   🔥 Score: 42 │
│  📅 2 days ago          │
└────────────────────────┘
```

### 3C. Video Player Modal
- Click post → modal with:
  - Video player (from R2 or original FB URL)
  - Full caption
  - All engagement metrics
  - Link to original FB post
  - "Download" button (R2 video)
  - "Use in Creative" button (future: feed into Synthetica creative engine)

## Phase 4: Parallel Scraping Architecture

### Multi-Tab Camoufox
When scanning multiple pages:
```
OpenClaw Orchestrator
├── Sub-agent 1: scrape-page.mjs --page "BodyScienceAI" (Camoufox tab 1)
├── Sub-agent 2: scrape-page.mjs --page "GracieLangRaw" (Camoufox tab 2)
└── Sub-agent 3: scrape-page.mjs --page "TheDetoxMama" (Camoufox tab 3)
```

- Max 5 parallel tabs (faster completion = less time on Facebook = lower block risk)
- Each tab handles one page completely before moving to next
- Progress updates via beacon system
- Rate limiting: 2-second delay between post extractions within a page

### Scan Queue
```sql
-- D1 table for scan queue
CREATE TABLE scan_queue (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  scan_type TEXT DEFAULT 'full',  -- 'full' | 'incremental'
  status TEXT DEFAULT 'pending',  -- 'pending' | 'scanning' | 'downloading_media' | 'complete' | 'failed'
  priority INTEGER DEFAULT 5,    -- 1=highest, 10=lowest
  posts_found INTEGER DEFAULT 0,
  media_downloaded INTEGER DEFAULT 0,
  started_at DATETIME,
  completed_at DATETIME,
  error TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

## Estimated Build Time
| Phase | Scope | Time |
|-------|-------|------|
| 1A | Strip CF Worker scraping | 30 min |
| 1B | Camoufox page scanner | 2-3 hours |
| 1C | Enrichment cron | 30 min |
| 2A-C | Media pipeline (yt-dlp + ffmpeg + R2) | 2-3 hours |
| 2D-E | DB schema + media serving | 1 hour |
| 3A-C | Dashboard page detail + video player | 3-4 hours |
| 4 | Parallel scraping | 1-2 hours |
| **Total** | | **~10-14 hours** |

## Dependencies
- `yt-dlp` — Facebook video download (already available via brew)
- `ffmpeg` — thumbnail generation (already available)
- Camoufox — anti-detection browser (OpenClaw extension, running)
- R2 bucket `synthetica-assets` — already exists and bound
- Railway Postgres — already connected via Hyperdrive

## Storage Estimates
- 200 posts × 10 pages = 2,000 posts
- Thumbnails: ~100KB each = ~200MB
- Videos (720p, avg 30s): ~5MB each = ~10GB
- R2 free tier: 10GB storage, 10M reads/month — may need paid tier for videos
- **Option:** Store thumbnails always, videos on-demand (download when user clicks play)
