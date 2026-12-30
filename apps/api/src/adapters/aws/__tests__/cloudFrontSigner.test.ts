// Verifies CloudFront Key Group signed URLs (canned and custom prefix policies) with an ephemeral RSA key pair.
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cloudFrontMediaSigner } from '../cloudFrontSigner';

const cfToBase64 = (s: string) => s.replaceAll('-', '+').replaceAll('_', '=').replaceAll('~', '/');

describe('cloudFrontMediaSigner', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const origin = 'https://www.ejemplo.cl';
  const keyPairId = 'K2TESTKEYPAIR';
  const nowSec = 1_800_000_000;

  it('signs a single image URL with a canned policy verifiable by the public key', async () => {
    const signer = cloudFrontMediaSigner({
      origin,
      keyPairId,
      privateKey: btoa(privateKey),
    });
    const signed = await signer.url('notes/a.webp', nowSec);
    const parsed = new URL(signed, origin);
    expect(parsed.pathname).toBe('/api/media/notes/a.webp');
    expect(parsed.searchParams.get('Key-Pair-Id')).toBe(keyPairId);
    const expires = Number(parsed.searchParams.get('Expires'));
    expect(expires).toBeGreaterThan(nowSec);
    const sig = parsed.searchParams.get('Signature')!;
    const policy = JSON.stringify({
      Statement: [
        {
          Resource: `${origin}/api/media/notes/a.webp`,
          Condition: { DateLessThan: { 'AWS:EpochTime': expires } },
        },
      ],
    });
    const ok = createVerify('RSA-SHA1').update(policy).verify(publicKey, cfToBase64(sig), 'base64');
    expect(ok).toBe(true);
  });

  it('signs a thumbnail prefix with a custom policy verifiable by the public key', async () => {
    const signer = cloudFrontMediaSigner({ origin, keyPairId, privateKey });
    const { expires, query } = await signer.prefixQuery('cards/thumb/', nowSec);
    const params = new URLSearchParams(query);
    expect(params.get('Key-Pair-Id')).toBe(keyPairId);
    const policy = atob(cfToBase64(params.get('Policy')!));
    expect(policy).toBe(
      JSON.stringify({
        Statement: [
          {
            Resource: `${origin}/api/media/cards/thumb/*`,
            Condition: { DateLessThan: { 'AWS:EpochTime': expires } },
          },
        ],
      }),
    );
    const sig = params.get('Signature')!;
    const ok = createVerify('RSA-SHA1').update(policy).verify(publicKey, cfToBase64(sig), 'base64');
    expect(ok).toBe(true);
  });

  it('rejects prefixes that are not allowed', async () => {
    const signer = cloudFrontMediaSigner({ origin, keyPairId, privateKey });
    await expect(signer.prefixQuery('notes/', nowSec)).rejects.toThrow('Prefijo sin firma');
  });

  it('signs HTML and JSON media references and delegates verification to CloudFront', async () => {
    const signer = cloudFrontMediaSigner({ origin, keyPairId, privateKey });
    expect(await signer.isValid('notes/a.webp', nowSec + 3600, 'sig', nowSec)).toBe(false);
    expect(
      await signer.isValidPrefix(
        'cards/thumb/a.webp',
        'cards/thumb/',
        nowSec + 3600,
        'sig',
        nowSec,
      ),
    ).toBe(false);
    const html = await signer.signHtml('<img data-media="notes/a.webp">', nowSec);
    expect(html).toContain('src="/api/media/notes/a.webp?Expires=');
    expect(html).toContain(`Key-Pair-Id=${keyPairId}`);
    const json = await signer.signJsonMedia('{"media":"notes/a.webp"}', nowSec);
    expect(json).toContain('"src":"/api/media/notes/a.webp?Expires=');
  });
});
