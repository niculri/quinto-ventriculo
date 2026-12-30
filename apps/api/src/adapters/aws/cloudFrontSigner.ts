// Signs `/api/media/*` URLs with CloudFront Key Groups (RSA-SHA1), so no signing secret lives in CloudFront.
import { createPrivateKey, createSign } from 'node:crypto';
import { apiPaths } from '@qv/schema/http';
import {
  SIGNED_PREFIXES,
  mediaExpirySecond,
  signHtmlUrls,
  signJsonMediaUrls,
} from '../../services/mediaSigner';
import type { MediaUrlSigner } from '../../services/mediaSigner';

export interface CloudFrontSigningConfig {
  /** Public origin of the distribution (e.g. `https://www.quintoventriculo.cl`). */
  origin: string;
  /** CloudFront Public Key ID (starts with `K...`). */
  keyPairId: string;
  /** RSA private key in PEM format or base64-encoded PEM (single line for env files). */
  privateKey: string;
}

/** CloudFront replaces `+`, `=`, `/` with `-`, `_`, `~` in signed URL query parameters. */
const cfBase64 = (base64: string): string =>
  base64.replaceAll('+', '-').replaceAll('=', '_').replaceAll('/', '~');

const encodeUtf8Base64 = (text: string): string => {
  let binary = '';
  for (const b of new TextEncoder().encode(text)) binary += String.fromCharCode(b);
  return btoa(binary);
};

const decodePem = (raw: string): string => (raw.includes('-----BEGIN') ? raw : atob(raw.trim()));

const policyJson = (resource: string, expires: number): string =>
  JSON.stringify({
    Statement: [{ Resource: resource, Condition: { DateLessThan: { 'AWS:EpochTime': expires } } }],
  });

export function cloudFrontMediaSigner(config: CloudFrontSigningConfig): MediaUrlSigner {
  const baseOrigin = config.origin.replace(/\/$/, '');
  const key = createPrivateKey(decodePem(config.privateKey));
  const signPolicy = (policy: string) =>
    cfBase64(createSign('RSA-SHA1').update(policy).sign(key, 'base64'));

  const signer: MediaUrlSigner = {
    // CloudFront verifies RSA signatures at the edge before requests reach S3.
    isValid: () => Promise.resolve(false),
    isValidPrefix: () => Promise.resolve(false),

    prefixQuery(prefix: string, nowSec: number) {
      if (!SIGNED_PREFIXES.includes(prefix)) {
        return Promise.reject(new Error(`Prefijo sin firma: ${prefix}`));
      }
      const expires = mediaExpirySecond(nowSec);
      const policy = policyJson(`${baseOrigin}${apiPaths.media(prefix)}*`, expires);
      const encoded = cfBase64(encodeUtf8Base64(policy));
      const sig = signPolicy(policy);
      return Promise.resolve({
        expires,
        query: `Policy=${encoded}&Signature=${sig}&Key-Pair-Id=${encodeURIComponent(config.keyPairId)}`,
      });
    },

    url(mediaKey: string, nowSec: number) {
      const expires = mediaExpirySecond(nowSec);
      const path = apiPaths.media(mediaKey);
      const policy = policyJson(`${baseOrigin}${path}`, expires);
      const sig = signPolicy(policy);
      return Promise.resolve(
        `${path}?Expires=${String(expires)}&Signature=${sig}&Key-Pair-Id=${encodeURIComponent(config.keyPairId)}`,
      );
    },

    signHtml: (html, nowSec) => signHtmlUrls(html, (mediaKey) => signer.url(mediaKey, nowSec)),
    signJsonMedia: (json, nowSec) =>
      signJsonMediaUrls(json, (mediaKey) => signer.url(mediaKey, nowSec)),
  };
  return signer;
}
