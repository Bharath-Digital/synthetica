#!/bin/bash
# Generate thumbnails from R2 videos and upload back to R2
set -euo pipefail

ORG_ID="05d9d7b1-b4d4-4b5a-a084-a0480568b7a6"
DB_URL="postgresql://postgres:xOIqQqgVQriiseftXOjKzkdqsWgkNXVv@crossover.proxy.rlwy.net:44215/railway"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TEMP_DIR="/tmp/synthetica-thumbs"
API_BASE="https://synthetica-api.ashwinsokke.workers.dev"
mkdir -p "$TEMP_DIR"

echo "=== Generating Thumbnails ==="

# Get all posts with r2_video_key but no thumbnail
POSTS=$(cd /tmp && node -e "
const { Client } = require('pg');
const client = new Client({ connectionString: '$DB_URL', ssl: false });
(async () => {
  await client.connect();
  const r = await client.query(\"SELECT id, page_id, r2_video_key FROM fb_organic_posts WHERE r2_video_key IS NOT NULL AND thumbnail_url IS NULL ORDER BY id\");
  r.rows.forEach(row => console.log(row.id + '|' + row.page_id + '|' + row.r2_video_key));
  await client.end();
})();
" 2>&1)

TOTAL=$(echo "$POSTS" | grep -c '|' || true)
echo "Found $TOTAL posts needing thumbnails"
SUCCESS=0

while IFS='|' read -r POST_ID PAGE_ID R2_KEY; do
  [ -z "$POST_ID" ] && continue
  
  THUMB_R2_KEY="organic-viral/${ORG_ID}/${PAGE_ID}/${POST_ID}/thumb.jpg"
  VIDEO_FILE="${TEMP_DIR}/${POST_ID}.mp4"
  THUMB_FILE="${TEMP_DIR}/${POST_ID}_thumb.jpg"
  
  echo ""
  echo "--- Post $POST_ID ---"
  
  # Download video from R2 via API (public media route)
  MEDIA_PATH=$(echo "$R2_KEY" | sed 's|^organic-viral/||')
  curl -s -o "$VIDEO_FILE" "${API_BASE}/api/v1/organic-viral/media/${MEDIA_PATH}"
  
  if [ ! -f "$VIDEO_FILE" ] || [ ! -s "$VIDEO_FILE" ]; then
    echo "  ❌ Failed to download video"
    continue
  fi
  
  # Generate thumbnail at 1 second mark
  if ffmpeg -y -i "$VIDEO_FILE" -ss 00:00:01 -vframes 1 -q:v 2 -vf "scale=640:-1" "$THUMB_FILE" 2>/dev/null; then
    THUMB_SIZE=$(du -h "$THUMB_FILE" | cut -f1)
    echo "  Thumbnail: $THUMB_SIZE"
    
    # Upload to R2
    if cd "$REPO_DIR" && npx wrangler r2 object put "synthetica-assets/${THUMB_R2_KEY}" --file "$THUMB_FILE" --content-type "image/jpeg" --remote 2>&1 | tail -1; then
      echo "  ✅ Uploaded thumb to R2"
      
      # Build the thumbnail URL (served via media route)
      THUMB_URL="/api/v1/organic-viral/media/${ORG_ID}/${PAGE_ID}/${POST_ID}/thumb.jpg"
      
      # Update DB
      cd /tmp && node -e "
const { Client } = require('pg');
const client = new Client({ connectionString: '$DB_URL', ssl: false });
(async () => {
  await client.connect();
  await client.query('UPDATE fb_organic_posts SET thumbnail_url = \$1, r2_thumbnail_key = \$2 WHERE id = \$3', ['$THUMB_URL', '$THUMB_R2_KEY', $POST_ID]);
  await client.end();
})();
" 2>&1
      echo "  ✅ DB updated (thumb URL: $THUMB_URL)"
      SUCCESS=$((SUCCESS + 1))
    fi
  else
    echo "  ❌ ffmpeg thumbnail failed"
  fi
  
  rm -f "$VIDEO_FILE" "$THUMB_FILE"
  
done <<< "$POSTS"

echo ""
echo "=== DONE: $SUCCESS / $TOTAL thumbnails generated ==="
