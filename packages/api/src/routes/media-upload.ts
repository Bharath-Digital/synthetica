/**
 * Media Upload Routes — receive media files and store in R2
 */
import { neon } from '@neondatabase/serverless';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { HonoEnv } from '../types';

const app = new Hono<HonoEnv>();

async function handleMediaUpload(c: Context<HonoEnv>) {
  const user = c.get('user');
  const orgId = user.orgId;
  const postId = c.req.param('postId');

  try {
    const formData = await c.req.formData();
    const videoFile = formData.get('video') as File | null;
    const thumbFile = formData.get('thumbnail') as File | null;

    const bucket = c.env.SYNTHETICA_ASSETS;
    const results: Record<string, string> = {};

    if (videoFile) {
      const key = `organic-viral/${orgId}/${postId}/video.mp4`;
      await bucket.put(key, await videoFile.arrayBuffer(), {
        httpMetadata: { contentType: videoFile.type || 'video/mp4' },
      });
      results.r2VideoKey = key;
    }

    if (thumbFile) {
      const key = `organic-viral/${orgId}/${postId}/thumbnail.jpg`;
      await bucket.put(key, await thumbFile.arrayBuffer(), {
        httpMetadata: { contentType: thumbFile.type || 'image/jpeg' },
      });
      results.r2OriginalKey = key;
    }

    if (results.r2VideoKey || results.r2OriginalKey) {
      const dbUrl = c.env.HYPERDRIVE?.connectionString || c.env.NEON_DATABASE_URL;
      if (!dbUrl) {
        throw new Error('Missing Neon database URL');
      }

      const sql = neon(dbUrl);

      if (results.r2VideoKey) {
        const mediaType = 'video';
        const updatedRows = results.r2OriginalKey
          ? await sql`
              UPDATE fb_organic_posts
              SET
                enrichment_status = 'enriched',
                enriched_at = NOW(),
                r2_video_key = ${results.r2VideoKey},
                r2_original_key = ${results.r2OriginalKey},
                media_type = ${mediaType},
                updated_at = NOW()
              WHERE id = ${postId} AND org_id = ${orgId}
              RETURNING id
            `
          : await sql`
              UPDATE fb_organic_posts
              SET
                enrichment_status = 'enriched',
                enriched_at = NOW(),
                r2_video_key = ${results.r2VideoKey},
                media_type = ${mediaType},
                updated_at = NOW()
              WHERE id = ${postId} AND org_id = ${orgId}
              RETURNING id
            `;

        if (!updatedRows.length) {
          return c.json({ success: false, error: 'Post not found' }, 404);
        }
      } else if (results.r2OriginalKey) {
        const updatedRows = await sql`
          UPDATE fb_organic_posts
          SET
            r2_original_key = ${results.r2OriginalKey},
            updated_at = NOW()
          WHERE id = ${postId} AND org_id = ${orgId}
          RETURNING id
        `;

        if (!updatedRows.length) {
          return c.json({ success: false, error: 'Post not found' }, 404);
        }
      }
    }

    return c.json({ success: true, data: { postId, ...results } });
  } catch (error) {
    console.error('Media upload error:', error);
    return c.json({ success: false, error: 'Upload failed' }, 500);
  }
}

// POST /media-upload/:pageId/:postId — upload video + thumbnail for a post
app.post('/:pageId/:postId', handleMediaUpload);

// POST /media-upload/:postId — backward-compatible upload route
app.post('/:postId', handleMediaUpload);

// POST /media-upload/batch — bulk upload references
app.post('/batch', async (c) => {
  const user = c.get('user');

  try {
    const body = await c.req.json<Array<{ postId: string; videoUrl?: string; thumbnailUrl?: string }>>();
    if (!Array.isArray(body) || body.length > 50) {
      return c.json({ success: false, error: 'Array required, max 50 items' }, 400);
    }

    const results = body.map(item => ({
      postId: item.postId,
      videoUrl: item.videoUrl || null,
      thumbnailUrl: item.thumbnailUrl || null,
      queued: true,
    }));

    return c.json({ success: true, data: { processed: results.length, items: results } });
  } catch (error) {
    console.error('Batch upload error:', error);
    return c.json({ success: false, error: 'Batch upload failed' }, 500);
  }
});

export default app;
