import { createReadStream } from 'node:fs';
import * as fsPromises from 'node:fs/promises';

import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';

const MB = 1024 * 1024;
const PART_SIZE_BYTES = 50 * MB;
const MULTIPART_THRESHOLD_BYTES = 100 * MB;
const DEFAULT_BUCKET_NAME = 'synthetica-assets';

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} env var is required`);
  }

  return value;
}

function getR2BucketName(): string {
  return process.env.R2_BUCKET_NAME?.trim() || DEFAULT_BUCKET_NAME;
}

function createR2Client(): S3Client {
  const accountId = getRequiredEnv('R2_ACCOUNT_ID');
  const accessKeyId = getRequiredEnv('R2_ACCESS_KEY_ID');
  const secretAccessKey = getRequiredEnv('R2_SECRET_ACCESS_KEY');

  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

async function* readChunks(
  filePath: string,
  chunkSizeBytes: number
): AsyncGenerator<Buffer, void, undefined> {
  const stream = createReadStream(filePath);
  let bufferedChunks: Buffer[] = [];
  let bufferedBytes = 0;

  for await (const chunk of stream) {
    const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bufferedChunks.push(bufferChunk);
    bufferedBytes += bufferChunk.length;

    while (bufferedBytes >= chunkSizeBytes) {
      const partChunks: Buffer[] = [];
      let partBytes = 0;

      while (partBytes < chunkSizeBytes) {
        const nextChunk = bufferedChunks[0];
        if (!nextChunk) {
          break;
        }

        const remainingBytes = chunkSizeBytes - partBytes;
        if (nextChunk.length <= remainingBytes) {
          partChunks.push(nextChunk);
          partBytes += nextChunk.length;
          bufferedChunks.shift();
          continue;
        }

        partChunks.push(nextChunk.subarray(0, remainingBytes));
        bufferedChunks[0] = nextChunk.subarray(remainingBytes);
        partBytes += remainingBytes;
      }

      bufferedBytes -= partBytes;
      yield Buffer.concat(partChunks, partBytes);
    }
  }

  if (bufferedBytes > 0) {
    yield Buffer.concat(bufferedChunks, bufferedBytes);
  }
}

function formatMegabytes(bytes: number): string {
  return (bytes / MB).toFixed(2);
}

export async function shouldUseMultipart(filePath: string): Promise<boolean> {
  const { size } = await fsPromises.stat(filePath);
  return size > MULTIPART_THRESHOLD_BYTES;
}

export async function uploadLargeFileToR2(
  filePath: string,
  r2Key: string,
  contentType: string
): Promise<{ key: string; size: number }> {
  const client = createR2Client();
  const bucketName = getR2BucketName();
  const { size } = await fsPromises.stat(filePath);
  const totalParts = Math.ceil(size / PART_SIZE_BYTES);

  const createResponse = await client.send(
    new CreateMultipartUploadCommand({
      Bucket: bucketName,
      Key: r2Key,
      ContentType: contentType,
    })
  );

  const uploadId = createResponse.UploadId;
  if (!uploadId) {
    throw new Error(`Failed to start multipart upload for ${r2Key}`);
  }

  const completedParts: Array<{ ETag: string; PartNumber: number }> = [];
  let partNumber = 1;

  try {
    for await (const partBody of readChunks(filePath, PART_SIZE_BYTES)) {
      console.log(
        `[R2 multipart] Uploading part ${partNumber}/${totalParts} (${formatMegabytes(partBody.length)} MB)...`
      );

      const uploadResponse = await client.send(
        new UploadPartCommand({
          Bucket: bucketName,
          Key: r2Key,
          UploadId: uploadId,
          PartNumber: partNumber,
          Body: partBody,
        })
      );

      if (!uploadResponse.ETag) {
        throw new Error(`Missing ETag for uploaded part ${partNumber}`);
      }

      completedParts.push({
        ETag: uploadResponse.ETag,
        PartNumber: partNumber,
      });

      partNumber += 1;
    }

    await client.send(
      new CompleteMultipartUploadCommand({
        Bucket: bucketName,
        Key: r2Key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: completedParts,
        },
      })
    );

    return {
      key: r2Key,
      size,
    };
  } catch (error) {
    await client
      .send(
        new AbortMultipartUploadCommand({
          Bucket: bucketName,
          Key: r2Key,
          UploadId: uploadId,
        })
      )
      .catch((abortError) => {
        console.error('[R2 multipart] Failed to abort multipart upload:', abortError);
      });

    throw error;
  }
}
