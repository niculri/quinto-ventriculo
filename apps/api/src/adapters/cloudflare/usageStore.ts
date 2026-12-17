// The Cloudflare part of «Uso» kept in R2, one object the cron rewrites: never signed, so no student can ask for it.
import type { UsageCloudflareStore } from '../../ports/usage';

const USAGE_CLOUDFLARE_KEY = '_internal/usage/cloudflare.json';

export function r2UsageCloudflareStore(bucket: R2Bucket): UsageCloudflareStore {
  return {
    async get() {
      const obj = await bucket.get(USAGE_CLOUDFLARE_KEY);
      return obj ? obj.json() : null;
    },
    async put(figures) {
      await bucket.put(USAGE_CLOUDFLARE_KEY, JSON.stringify(figures), {
        httpMetadata: { contentType: 'application/json' },
      });
    },
  };
}
