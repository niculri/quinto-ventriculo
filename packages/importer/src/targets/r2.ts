// The image store: R2, which speaks S3, or S3 itself with the credentials of this machine.
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { CloudConfig } from './cloudConfig';

export interface MediaStore {
  has(key: string): Promise<boolean>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
}

type RemovableStore = MediaStore & {
  delete(key: string): Promise<void>;
  deletePrefix(prefix: string): Promise<number>;
};

export const r2Media = (config: CloudConfig): RemovableStore =>
  mediaIn(
    new S3Client({
      region: 'auto',
      endpoint: `https://${config.r2AccountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.r2AccessKeyId, secretAccessKey: config.r2SecretAccessKey },
    }),
    config.r2Bucket,
  );

export const s3Media = (region: string, bucket: string): MediaStore =>
  mediaIn(new S3Client({ region }), bucket);

function mediaIn(s3: S3Client, bucket: string): RemovableStore {
  return {
    async has(key) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return true;
      } catch (e) {
        if ((e as { name?: string }).name === 'NotFound') return false;
        throw e;
      }
    },
    async put(key, body, contentType) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          // The key is the image's hash, so it can be cached forever.
          CacheControl: 'private, max-age=31536000, immutable',
        }),
      );
    },
    async delete(key) {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
    async deletePrefix(prefix) {
      let deleted = 0;
      for (let token: string | undefined; ; ) {
        const page = await s3.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            ...(token ? { ContinuationToken: token } : {}),
          }),
        );
        for (const o of page.Contents ?? []) {
          if (!o.Key) continue;
          await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: o.Key }));
          deleted++;
        }
        if (!page.IsTruncated || !page.NextContinuationToken) return deleted;
        token = page.NextContinuationToken;
      }
    },
  };
}
