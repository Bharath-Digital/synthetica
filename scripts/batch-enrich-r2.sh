#!/bin/bash
# Batch download FB videos via yt-dlp and upload to R2 via wrangler
# Usage: ./scripts/batch-enrich-r2.sh

set -euo pipefail

ORG_ID="05d9d7b1-b4d4-4b5a-a084-a0480568b7a6"
DB_URL="postgresql://postgres:xOIqQqgVQriiseftXOjKzkdqsWgkNXVv@crossover.proxy.rlwy.net:44215/railway"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TEMP_DIR="/tmp/synthetica-enrich"
mkdir -p "$TEMP_DIR"

echo "=== Batch Enrich: FB → yt-dlp → R2 ==="

# Get posts needing enrichment
POSTS=$(cd /tmp && node -e "
const { Client } = require('pg');
const client = new Client({ connectionString: '$DB_URL', ssl: false });
(async () => {
  await client.connect();
  const r = await client.query(\"SELECT id, page_id, media_url, post_url FROM fb_organic_posts WHERE r2_video_key IS NULL AND enrichment_status = 'pending' AND media_url IS NOT NULL AND media_url != '' AND media_url LIKE '%/reel/%' ORDER BY id\");
  r.rows.forEach(row => {
    const url = row.media_url || row.post_url;
    // Skip URLs with no reel ID
    const parts = url.split('/reel/');
    if (parts.length > 1 && parts[1].replace(/[^0-9]/g, '').length > 5) {
      console.log(row.id + '|' + row.page_id + '|' + url);
    }
  });
  await client.end();
})();
" 2>&1)

TOTAL=$(echo "$POSTS" | grep -c '|' || true)
echo "Found $TOTAL posts with valid FB reel URLs"

SUCCESS=0
FAIL=0

while IFS='|' read -r POST_ID PAGE_ID FB_URL; do
  [ -z "$POST_ID" ] && continue
  
  R2_KEY="organic-viral/${ORG_ID}/${PAGE_ID}/${POST_ID}/video.mp4"
  VIDEO_FILE="${TEMP_DIR}/${POST_ID}.mp4"
  
  echo ""
  echo "--- Post $POST_ID (page: $PAGE_ID) ---"
  echo "  FB: $FB_URL"
  echo "  R2: $R2_KEY"
  
  # Download
  if yt-dlp --no-check-certificates -o "$VIDEO_FILE" --format "best[ext=mp4]/best" "$FB_URL" --no-progress 2>&1 | tail -2; then
    if [ -f "$VIDEO_FILE" ]; then
      SIZE=$(du -h "$VIDEO_FILE" | cut -f1)
      echo "  Downloaded: $SIZE"
      
      # Upload to R2
      if cd "$REPO_DIR" && npx wrangler r2 object put "synthetica-assets/${R2_KEY}" --file "$VIDEO_FILE" --content-type "video/mp4" --remote 2>&1 | tail -1; then
        echo "  ✅ Uploaded to R2"
        
        # Update DB
        cd /tmp && node -e "
const { Client } = require('pg');
const client = new Client({ connectionString: '$DB_URL', ssl: false });
(async () => {
  await client.connect();
  await client.query('UPDATE fb_organic_posts SET r2_video_key = \$1, enrichment_status = \$2, enriched_at = NOW() WHERE id = \$3', ['$R2_KEY', 'enriched', $POST_ID]);
  await client.end();
})();
" 2>&1
        echo "  ✅ DB updated"
        SUCCESS=$((SUCCESS + 1))
      else
        echo "  ❌ R2 upload failed"
        FAIL=$((FAIL + 1))
      fi
      
      rm -f "$VIDEO_FILE"
    else
      echo "  ❌ Download produced no file"
      FAIL=$((FAIL + 1))
    fi
  else
    echo "  ❌ yt-dlp failed"
    # Mark as unavailable
    cd /tmp && node -e "
const { Client } = require('pg');
const client = new Client({ connectionString: '$DB_URL', ssl: false });
(async () => {
  await client.connect();
  await client.query('UPDATE fb_organic_posts SET enrichment_status = \$1 WHERE id = \$2', ['unavailable', $POST_ID]);
  await client.end();
})();
" 2>&1
    FAIL=$((FAIL + 1))
  fi
  
done <<< "$POSTS"

echo ""
echo "=== BATCH COMPLETE ==="
echo "Success: $SUCCESS / $TOTAL"
echo "Failed:  $FAIL / $TOTAL"
