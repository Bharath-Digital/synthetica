import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const statMock = vi.hoisted(() => vi.fn());

vi.mock('node:fs/promises', async () => {
  const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');

  return {
    ...actual,
    stat: statMock,
  };
});

import { shouldUseMultipart, uploadLargeFileToR2 } from '../r2-multipart-upload.js';

const ORIGINAL_ENV = process.env;
const ONE_MB = 1024 * 1024;

describe('shouldUseMultipart', () => {
  beforeEach(() => {
    statMock.mockReset();
  });

  afterEach(() => {
    statMock.mockReset();
  });

  it('returns false when the file is 100MB or smaller', async () => {
    statMock.mockResolvedValue({
      size: 100 * ONE_MB,
    });

    await expect(shouldUseMultipart('/tmp/video.mp4')).resolves.toBe(false);
  });

  it('returns true when the file is larger than 100MB', async () => {
    statMock.mockResolvedValue({
      size: (100 * ONE_MB) + 1,
    });

    await expect(shouldUseMultipart('/tmp/video.mp4')).resolves.toBe(true);
  });
});

describe('uploadLargeFileToR2', () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;
    delete process.env.R2_BUCKET_NAME;
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it('throws when required R2 env vars are missing', async () => {
    await expect(
      uploadLargeFileToR2('/tmp/video.mp4', 'videos/video.mp4', 'video/mp4')
    ).rejects.toThrow('R2_ACCOUNT_ID env var is required');
  });
});
