import { describe, expect, expectTypeOf, it } from 'vitest';
import type { FBOrganicPost as SharedFBOrganicPost } from '@synthetica/shared';
import {
  mapFBOrganicPost,
  r2KeyToMediaUrl as neonR2KeyToMediaUrl,
  type FBOrganicPost as NeonFBOrganicPost,
} from '../../db/neon.js';
import { getContentType } from '../../routes/media.js';
import {
  mapFBOrganicPostRow,
  r2KeyToMediaUrl as routeR2KeyToMediaUrl,
} from '../../routes/organic-viral.js';

function createPostRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 1,
    org_id: 'org_123',
    page_id: 'page_456',
    fb_post_id: 'fb-post-1',
    post_url: 'https://facebook.com/page/posts/1',
    post_type: 'video',
    caption: 'Video caption',
    likes_count: 120,
    comments_count: 30,
    shares_count: 14,
    viral_score: 92.5,
    raw_engagement: 164,
    video_duration_sec: 27,
    thumbnail_url: 'https://cdn.example.com/thumb.jpg',
    r2_thumbnail_key: 'organic-viral/org_123/page_456/post_789/thumb.jpg',
    media_type: 'video',
    media_url: 'https://cdn.example.com/video.mp4',
    r2_video_key: 'organic-viral/org_123/page_456/post_789/video.mp4',
    r2_original_key: 'organic-viral/org_123/page_456/post_789/original.mp4',
    media_width: 1080,
    media_height: 1920,
    enrichment_status: 'enriched',
    enriched_at: '2026-03-14T15:30:00.000Z',
    posted_at: '2026-03-13T15:30:00.000Z',
    scraped_at: '2026-03-14T15:45:00.000Z',
    scan_id: 'scan-1',
    created_at: '2026-03-14T15:50:00.000Z',
    updated_at: '2026-03-14T15:55:00.000Z',
    ...overrides,
  };
}

describe('video pipeline', () => {
  describe('mapFBOrganicPostRow', () => {
    it('returns all video fields and computes r2VideoUrl from r2VideoKey', () => {
      const mapped = mapFBOrganicPostRow(createPostRow());

      expect(mapped).toMatchObject({
        mediaType: 'video',
        mediaUrl: 'https://cdn.example.com/video.mp4',
        r2VideoKey: 'organic-viral/org_123/page_456/post_789/video.mp4',
        r2VideoUrl: '/api/v1/organic-viral/media/org_123/page_456/post_789/video.mp4',
        r2OriginalKey: 'organic-viral/org_123/page_456/post_789/original.mp4',
        mediaWidth: 1080,
        mediaHeight: 1920,
        enrichmentStatus: 'enriched',
        enrichedAt: '2026-03-14T15:30:00.000Z',
      });
    });

    it('returns nulls for missing video fields and defaults enrichmentStatus to pending', () => {
      const mapped = mapFBOrganicPostRow(createPostRow({
        media_type: undefined,
        media_url: undefined,
        r2_video_key: undefined,
        r2_original_key: undefined,
        media_width: undefined,
        media_height: undefined,
        enrichment_status: undefined,
        enriched_at: undefined,
      }));

      expect(mapped).toMatchObject({
        mediaType: null,
        mediaUrl: null,
        r2VideoKey: null,
        r2VideoUrl: null,
        r2OriginalKey: null,
        mediaWidth: null,
        mediaHeight: null,
        enrichmentStatus: 'pending',
        enrichedAt: null,
      });
    });
  });

  describe('mapFBOrganicPost', () => {
    it('matches the route mapper for video fields and derived video url', () => {
      const row = createPostRow();

      expect(mapFBOrganicPost(row)).toEqual(mapFBOrganicPostRow(row));
    });
  });

  describe('r2KeyToMediaUrl', () => {
    it.each([
      ['organic-viral/org1/page1/post1/video.mp4', '/api/v1/organic-viral/media/org1/page1/post1/video.mp4'],
      ['organic-viral/org-123/page-456/post-789/clip.webm', '/api/v1/organic-viral/media/org-123/page-456/post-789/clip.webm'],
      [null, null],
      ['', null],
      ['   ', null],
      ['organic-viral/', null],
      ['organic-viral/org1/page1/post1/', null],
      ['org1/page1/post1/video.mp4', null],
    ])('maps %p to %p', (key, expected) => {
      expect(routeR2KeyToMediaUrl(key)).toBe(expected);
      expect(neonR2KeyToMediaUrl(key)).toBe(expected);
    });
  });

  describe('getContentType', () => {
    it.each([
      ['video.mp4', 'video/mp4'],
      ['video.webm', 'video/webm'],
      ['image.jpg', 'image/jpeg'],
      ['image.jpeg', 'image/jpeg'],
      ['image.png', 'image/png'],
      ['image.gif', 'image/gif'],
      ['image.webp', 'image/webp'],
      ['TRAILER.MP4', 'video/mp4'],
      ['asset.unknown', 'application/octet-stream'],
    ])('detects %s as %s', (filename, expected) => {
      expect(getContentType(filename)).toBe(expected);
    });
  });

  describe('FBOrganicPost type from neon.ts', () => {
    it('includes the required video pipeline fields at compile time', () => {
      const post = {
        id: 1,
        orgId: 'org_123',
        pageId: 'page_456',
        fbPostId: 'fb-post-1',
        postUrl: 'https://facebook.com/page/posts/1',
        postType: 'video',
        caption: 'Video caption',
        likesCount: 120,
        commentsCount: 30,
        sharesCount: 14,
        viralScore: 92.5,
        rawEngagement: 164,
        videoDurationSec: 27,
        thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
        r2ThumbnailKey: 'organic-viral/org_123/page_456/post_789/thumb.jpg',
        mediaType: 'video',
        mediaUrl: 'https://cdn.example.com/video.mp4',
        r2VideoKey: 'organic-viral/org_123/page_456/post_789/video.mp4',
        r2OriginalKey: 'organic-viral/org_123/page_456/post_789/original.mp4',
        mediaWidth: 1080,
        mediaHeight: 1920,
        enrichmentStatus: 'pending',
        enrichedAt: null,
        postedAt: '2026-03-13T15:30:00.000Z',
        scrapedAt: '2026-03-14T15:45:00.000Z',
        scanId: 'scan-1',
        createdAt: '2026-03-14T15:50:00.000Z',
        updatedAt: '2026-03-14T15:55:00.000Z',
      } satisfies NeonFBOrganicPost;

      expect(post.mediaType).toBe('video');
      expectTypeOf(post).toEqualTypeOf<NeonFBOrganicPost>();
      expectTypeOf<NeonFBOrganicPost>().toEqualTypeOf<SharedFBOrganicPost>();
    });
  });
});
