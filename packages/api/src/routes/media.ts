import { Hono } from 'hono';
import type { ApiResponse } from '@synthetica/shared';
import type { HonoEnv } from '../types.js';

const app = new Hono<HonoEnv>();

const CONTENT_TYPES: Record<string, string> = {
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
};

function getContentType(filename: string): string {
  const normalized = filename.toLowerCase();

  for (const [extension, contentType] of Object.entries(CONTENT_TYPES)) {
    if (normalized.endsWith(extension)) {
      return contentType;
    }
  }

  return 'application/octet-stream';
}

// GET /api/v1/organic-viral/media/:orgId/:pageId/:postId/:filename - Serve stored media from R2
app.get('/media/:orgId/:pageId/:postId/:filename', async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  const pageId = c.req.param('pageId');
  const postId = c.req.param('postId');
  const filename = c.req.param('filename');

  if (orgId !== user.orgId) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Forbidden',
    }, 403);
  }

  const key = `organic-viral/${orgId}/${pageId}/${postId}/${filename}`;

  try {
    const obj = await c.env.SYNTHETICA_ASSETS.get(key);

    if (!obj) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Not found',
      }, 404);
    }

    const headers = new Headers();
    headers.set('Content-Type', getContentType(filename));
    headers.set('Cache-Control', 'public, max-age=86400');

    if (obj.httpEtag) {
      headers.set('ETag', obj.httpEtag);
    }

    if (obj.size !== undefined) {
      headers.set('Content-Length', String(obj.size));
    }

    return new Response(obj.body, { headers });
  } catch (error) {
    console.error('Error serving organic viral media:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to serve media',
    }, 500);
  }
});

export default app;
