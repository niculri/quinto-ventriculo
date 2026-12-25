// The media store on S3.
import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  NotFound,
} from '@aws-sdk/client-s3';
import type { S3Client } from '@aws-sdk/client-s3';
import type { HealthCheck } from '../../ports/health';
import type { MediaStore } from '../../ports/media';

const isMissing = (e: unknown) => e instanceof NoSuchKey || e instanceof NotFound;

export function s3Store(s3: S3Client, bucket: string): MediaStore {
  return {
    async get(key) {
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return {
          body: r.Body!.transformToWebStream(),
          contentType: r.ContentType ?? 'application/octet-stream',
          ...(r.ETag ? { etag: r.ETag } : {}),
        };
      } catch (e) {
        if (isMissing(e)) return null;
        throw e;
      }
    },
    async has(key) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return true;
      } catch (e) {
        if (isMissing(e)) return false;
        throw e;
      }
    },
    async list({ folder, startAfter, cursor }) {
      const r = await s3.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: folder,
          Delimiter: '/',
          ...(cursor
            ? { ContinuationToken: cursor }
            : startAfter
              ? { StartAfter: startAfter }
              : {}),
        }),
      );
      return {
        keys: (r.Contents ?? []).flatMap((o) => (o.Key ? [o.Key] : [])),
        cursor: r.NextContinuationToken ?? null,
      };
    },
  };
}

/** Any answer about a file that does not exist: the bucket is there and lets us in. */
export const s3Check =
  (store: MediaStore): HealthCheck =>
  async () => {
    await store.has!('health/probe');
  };
