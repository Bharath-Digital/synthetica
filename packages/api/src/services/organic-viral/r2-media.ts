import type { HonoEnv } from '../../types.js';

type EnvBindings = HonoEnv['Bindings'];

type R2PutBody = ArrayBuffer | ArrayBufferView | ReadableStream | string;
type MediaKind = 'video' | 'thumbnail' | 'other';

export interface OrganicViralMediaPath {
  orgId: string;
  pageId: string;
  postId: string;
  filename: string;
}

export interface UploadedOrganicViralMedia extends OrganicViralMediaPath {
  key: string;
  url: string;
  contentType: string;
}

export interface OrganicViralMediaObject extends OrganicViralMediaPath {
  key: string;
  url: string;
  contentType: string;
  size: number;
  uploadedAt: string;
  kind: MediaKind;
}

const CONTENT_TYPES: Record<string, string> = {
  avi: 'video/x-msvideo',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  mov: 'video/quicktime',
  mp4: 'video/mp4',
  png: 'image/png',
  svg: 'image/svg+xml',
  webm: 'video/webm',
  webp: 'image/webp',
};

function normalizeFilename(filename: string): string {
  return filename.split('/').pop()?.trim() || 'file';
}

function getFileExtension(filename: string): string | null {
  const normalized = normalizeFilename(filename);
  const lastDotIndex = normalized.lastIndexOf('.');

  if (lastDotIndex === -1 || lastDotIndex === normalized.length - 1) {
    return null;
  }

  return normalized.slice(lastDotIndex + 1).toLowerCase();
}

function inferContentType(filename: string): string {
  const extension = getFileExtension(filename);

  if (!extension) {
    return 'application/octet-stream';
  }

  return CONTENT_TYPES[extension] ?? 'application/octet-stream';
}

function inferMediaKind(filename: string): MediaKind {
  const extension = getFileExtension(filename);

  if (extension === 'mp4' || extension === 'mov' || extension === 'webm' || extension === 'avi') {
    return 'video';
  }

  if (extension === 'gif' || extension === 'jpeg' || extension === 'jpg' || extension === 'png' || extension === 'svg' || extension === 'webp') {
    return 'thumbnail';
  }

  return 'other';
}

export function buildMediaKey(path: OrganicViralMediaPath): string {
  return `organic-viral/${path.orgId}/${path.pageId}/${path.postId}/${normalizeFilename(path.filename)}`;
}

export function getMediaUrl(path: OrganicViralMediaPath): string {
  const filename = encodeURIComponent(normalizeFilename(path.filename));
  return `/api/v1/organic-viral/media/${encodeURIComponent(path.orgId)}/${encodeURIComponent(path.pageId)}/${encodeURIComponent(path.postId)}/${filename}`;
}

async function uploadMediaToR2(
  env: EnvBindings,
  path: OrganicViralMediaPath,
  body: R2PutBody
): Promise<UploadedOrganicViralMedia> {
  const filename = normalizeFilename(path.filename);
  const key = buildMediaKey({ ...path, filename });
  const contentType = inferContentType(filename);

  await env.SYNTHETICA_ASSETS.put(key, body, {
    httpMetadata: {
      contentType,
    },
  });

  return {
    ...path,
    filename,
    key,
    url: getMediaUrl({ ...path, filename }),
    contentType,
  };
}

export async function uploadVideoToR2(
  env: EnvBindings,
  path: OrganicViralMediaPath,
  body: R2PutBody
): Promise<UploadedOrganicViralMedia> {
  return uploadMediaToR2(env, path, body);
}

export async function uploadThumbnailToR2(
  env: EnvBindings,
  path: OrganicViralMediaPath,
  body: R2PutBody
): Promise<UploadedOrganicViralMedia> {
  return uploadMediaToR2(env, path, body);
}

export async function deleteMediaFromR2(
  env: EnvBindings,
  path: OrganicViralMediaPath
): Promise<void> {
  await env.SYNTHETICA_ASSETS.delete(buildMediaKey(path));
}

export async function listPostMedia(
  env: EnvBindings,
  post: Omit<OrganicViralMediaPath, 'filename'>
): Promise<OrganicViralMediaObject[]> {
  const prefix = `organic-viral/${post.orgId}/${post.pageId}/${post.postId}/`;
  const media: OrganicViralMediaObject[] = [];
  let cursor: string | undefined;

  do {
    const response = await env.SYNTHETICA_ASSETS.list({
      prefix,
      cursor,
      limit: 1000,
    });

    for (const object of response.objects) {
      const filename = object.key.slice(prefix.length);

      media.push({
        ...post,
        filename,
        key: object.key,
        url: getMediaUrl({ ...post, filename }),
        contentType: object.httpMetadata?.contentType ?? inferContentType(filename),
        size: object.size,
        uploadedAt: object.uploaded.toISOString(),
        kind: inferMediaKind(filename),
      });
    }

    cursor = response.truncated ? response.cursor : undefined;
  } while (cursor);

  media.sort((left, right) => left.filename.localeCompare(right.filename));

  return media;
}
