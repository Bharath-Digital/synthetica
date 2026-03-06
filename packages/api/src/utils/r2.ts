import type { R2Bucket } from '@cloudflare/workers-types';

/**
 * Upload a file to R2 storage
 */
export async function uploadToR2(
  bucket: R2Bucket,
  key: string,
  body: ArrayBuffer | ReadableStream | string,
  contentType: string
): Promise<void> {
  await bucket.put(key, body, {
    httpMetadata: {
      contentType,
    },
  });
}

/**
 * Generate a signed URL for temporary access to an R2 object
 * Note: R2 doesn't have built-in signed URLs like S3.
 * For production, use CF Access or a custom signing mechanism.
 * This is a placeholder that returns the public URL pattern.
 */
export async function generateSignedUrl(
  bucket: R2Bucket,
  key: string,
  expiresInSeconds: number
): Promise<string> {
  // In production, implement proper signing using:
  // 1. Cloudflare Access policies
  // 2. Worker-based URL signing with HMAC
  // 3. Cloudflare Images/Stream for media assets

  // For now, return a placeholder URL pattern
  // The actual implementation would involve creating a signed token
  const expiry = Date.now() + expiresInSeconds * 1000;
  const token = btoa(`${key}:${expiry}`);

  // This URL pattern assumes a Worker route handles signature verification
  return `https://assets.synthetica.bharathdigital.com/${key}?token=${token}&expires=${expiry}`;
}

/**
 * Get an object from R2
 */
export async function getFromR2(
  bucket: R2Bucket,
  key: string
): Promise<R2ObjectBody | null> {
  const object = await bucket.get(key);
  return object;
}

/**
 * Delete an object from R2
 */
export async function deleteFromR2(bucket: R2Bucket, key: string): Promise<void> {
  await bucket.delete(key);
}

/**
 * List objects in R2 with optional prefix
 */
export async function listR2Objects(
  bucket: R2Bucket,
  prefix?: string,
  limit: number = 100
): Promise<{ key: string; size: number; uploaded: Date }[]> {
  const listed = await bucket.list({
    prefix,
    limit,
  });

  return listed.objects.map((obj) => ({
    key: obj.key,
    size: obj.size,
    uploaded: obj.uploaded,
  }));
}

/**
 * Check if an object exists in R2
 */
export async function existsInR2(bucket: R2Bucket, key: string): Promise<boolean> {
  const head = await bucket.head(key);
  return head !== null;
}

/**
 * Get object metadata from R2
 */
export async function getR2Metadata(
  bucket: R2Bucket,
  key: string
): Promise<{
  size: number;
  contentType: string | undefined;
  uploaded: Date;
} | null> {
  const head = await bucket.head(key);

  if (!head) return null;

  return {
    size: head.size,
    contentType: head.httpMetadata?.contentType,
    uploaded: head.uploaded,
  };
}
