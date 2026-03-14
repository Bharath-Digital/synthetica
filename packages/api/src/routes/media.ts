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

export interface ParsedRangeRequest {
  start: number;
  end: number;
  length: number;
}

export function getContentType(filename: string): string {
  const normalized = filename.toLowerCase();

  for (const [extension, contentType] of Object.entries(CONTENT_TYPES)) {
    if (normalized.endsWith(extension)) {
      return contentType;
    }
  }

  return 'application/octet-stream';
}

export function parseRangeHeader(rangeHeader: string, totalSize: number): ParsedRangeRequest | null {
  const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
  if (!match || totalSize < 1) {
    return null;
  }

  const start = Number.parseInt(match[1]!, 10);
  const end = match[2] ? Math.min(Number.parseInt(match[2], 10), totalSize - 1) : totalSize - 1;

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= totalSize) {
    return null;
  }

  return {
    start,
    end,
    length: end - start + 1,
  };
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
    const contentType = getContentType(filename);
    const isVideo = contentType.startsWith('video/');

    // Handle range requests (critical for video seeking/scrubbing)
    const rangeHeader = c.req.header('Range');
    if (rangeHeader && isVideo) {
      // First get the object metadata to know the full size
      const headObj = await c.env.SYNTHETICA_ASSETS.head(key);
      if (!headObj) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Not found',
        }, 404);
      }

      const totalSize = headObj.size;
      const parsedRange = parseRangeHeader(rangeHeader, totalSize);
      if (parsedRange) {
        const { start, end, length } = parsedRange;

        const rangeObj = await c.env.SYNTHETICA_ASSETS.get(key, {
          range: { offset: start, length },
        });

        if (!rangeObj) {
          return c.json<ApiResponse<never>>({
            success: false,
            error: 'Range not satisfiable',
          }, 416);
        }

        const headers = new Headers();
        headers.set('Content-Type', contentType);
        headers.set('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        headers.set('Content-Length', String(length));
        headers.set('Accept-Ranges', 'bytes');
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');

        return new Response(rangeObj.body, {
          status: 206,
          headers,
        });
      }
    }

    const obj = await c.env.SYNTHETICA_ASSETS.get(key);

    if (!obj) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Not found',
      }, 404);
    }

    const headers = new Headers();
    headers.set('Content-Type', contentType);
    headers.set('Cache-Control', isVideo ? 'public, max-age=31536000, immutable' : 'public, max-age=86400');
    headers.set('Accept-Ranges', 'bytes');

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
