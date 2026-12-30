// The HTML inside an answer of any shape, with the address of each of its images signed.
import type { MediaUrlSigner } from './mediaSigner';

export async function signImages<T>(value: T, signer: MediaUrlSigner, nowSec: number): Promise<T> {
  if (typeof value === 'string') {
    return value.includes('data-media=') ? ((await signer.signHtml(value, nowSec)) as T) : value;
  }
  if (Array.isArray(value)) {
    return (await Promise.all(value.map((v) => signImages<unknown>(v, signer, nowSec)))) as T;
  }
  if (value === null || typeof value !== 'object') return value;
  const { media } = value as { media?: unknown };
  const src = typeof media === 'string' ? { src: await signer.url(media, nowSec) } : {};
  const signed = Object.entries(value).map(
    async ([key, v]) => [key, await signImages<unknown>(v, signer, nowSec)] as const,
  );
  return { ...Object.fromEntries(await Promise.all(signed)), ...src } as T;
}
