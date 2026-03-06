import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse, AssetUploadResponse } from '@synthetica/shared';
import { generateId } from '@synthetica/shared';
import { uploadToR2, generateSignedUrl } from '../utils/r2.js';

const app = new Hono<HonoEnv>();

// Allowed file types
const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'application/pdf',
];

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

// POST /api/v1/assets/upload - Upload asset to R2
app.post('/upload', async (c) => {
  const user = c.get('user');

  const contentType = c.req.header('Content-Type');

  // Handle multipart form data
  if (contentType?.includes('multipart/form-data')) {
    try {
      const formData = await c.req.formData();
      const file = formData.get('file');

      if (!file || typeof file === 'string') {
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'No file provided',
        }, 400);
      }

      const uploadFile = file as unknown as { type: string; size: number; name: string; arrayBuffer(): Promise<ArrayBuffer> };

      // Validate file type
      if (!ALLOWED_TYPES.includes(uploadFile.type)) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: `Invalid file type. Allowed: ${ALLOWED_TYPES.join(', ')}`,
        }, 400);
      }

      // Validate file size
      if (uploadFile.size > MAX_FILE_SIZE) {
        return c.json<ApiResponse<never>>({
          success: false,
          error: `File too large. Maximum size: ${MAX_FILE_SIZE / 1024 / 1024}MB`,
        }, 400);
      }

      const assetId = generateId();
      const extension = uploadFile.name.split('.').pop() || 'bin';
      const key = `${user.orgId}/${assetId}.${extension}`;

      // Upload to R2
      const arrayBuffer = await uploadFile.arrayBuffer();
      await uploadToR2(c.env.SYNTHETICA_ASSETS, key, arrayBuffer, uploadFile.type);

      // Generate signed URL (valid for 1 hour)
      const signedUrl = await generateSignedUrl(c.env.SYNTHETICA_ASSETS, key, 3600);

      const response: AssetUploadResponse = {
        id: assetId,
        url: `https://assets.synthetica.bharathdigital.com/${key}`,
        signedUrl,
        expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      };

      return c.json<ApiResponse<AssetUploadResponse>>({
        success: true,
        data: response,
      }, 201);
    } catch (error) {
      console.error('Error uploading asset:', error);
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Failed to upload asset',
      }, 500);
    }
  }

  // Handle direct binary upload with Content-Type header
  const fileType = c.req.header('X-File-Type');
  const fileName = c.req.header('X-File-Name');

  if (!fileType || !ALLOWED_TYPES.includes(fileType)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: `Invalid or missing X-File-Type header. Allowed: ${ALLOWED_TYPES.join(', ')}`,
    }, 400);
  }

  try {
    const body = await c.req.arrayBuffer();

    if (body.byteLength > MAX_FILE_SIZE) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: `File too large. Maximum size: ${MAX_FILE_SIZE / 1024 / 1024}MB`,
      }, 400);
    }

    const assetId = generateId();
    const extension = fileName?.split('.').pop() || fileType.split('/')[1] || 'bin';
    const key = `${user.orgId}/${assetId}.${extension}`;

    await uploadToR2(c.env.SYNTHETICA_ASSETS, key, body, fileType);

    const signedUrl = await generateSignedUrl(c.env.SYNTHETICA_ASSETS, key, 3600);

    const response: AssetUploadResponse = {
      id: assetId,
      url: `https://assets.synthetica.bharathdigital.com/${key}`,
      signedUrl,
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    };

    return c.json<ApiResponse<AssetUploadResponse>>({
      success: true,
      data: response,
    }, 201);
  } catch (error) {
    console.error('Error uploading asset:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to upload asset',
    }, 500);
  }
});

export default app;
