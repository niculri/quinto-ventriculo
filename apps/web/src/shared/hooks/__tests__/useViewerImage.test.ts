// Tests the image of the full-screen viewer: an expired link is signed again once, anything else leaves the notice, and
// «Reintentar» asks again for the same link or for a new one.
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { secondsNow } from '../../lib/signedMedia';
import type { RenewMedia } from '../../lib/signedMedia';
import { useViewerImage } from '../useViewerImage';

const PATH = '/api/media/cards/aaaa.webp';
const url = (e: number) => `${PATH}?e=${e}&s=s${e}`;
const past = () => url(secondsNow() - 60);
const future = () => url(secondsNow() + 3600);

const view = (src: string, renew: RenewMedia | null) =>
  renderHook(({ s }) => useViewerImage(s, renew), { initialProps: { s: src } });

describe('useViewerImage', () => {
  it('an expired link that fails is signed again in place, without a notice', async () => {
    const fresh = future();
    const renew = vi.fn<RenewMedia>(() => Promise.resolve(() => fresh));
    const { result } = view(past(), renew);
    act(() => result.current.onError());
    await waitFor(() => expect(result.current.src).toBe(fresh));
    expect(result.current.state).toBe('shown');
    expect(renew).toHaveBeenCalledWith(PATH, expect.any(Number));
  });

  it('a link that has not expired, no renewal, or one that brings nothing: the notice', async () => {
    const broken = view(future(), vi.fn<RenewMedia>());
    act(() => broken.result.current.onError());
    expect(broken.result.current.state).toBe('failed');

    const alone = view(past(), null);
    act(() => alone.result.current.onError());
    expect(alone.result.current.state).toBe('failed');

    const empty = view(
      past(),
      vi.fn<RenewMedia>(() => Promise.reject(new Error('offline'))),
    );
    act(() => empty.result.current.onError());
    await waitFor(() => expect(empty.result.current.state).toBe('failed'));
  });

  it('the same expired link is not renewed twice by itself, but «Reintentar» asks again', async () => {
    const renew = vi.fn<RenewMedia>(() => Promise.resolve(() => null));
    const { result } = view(past(), renew);
    act(() => result.current.onError());
    await waitFor(() => expect(result.current.state).toBe('failed'));
    act(() => result.current.onError());
    expect(renew).toHaveBeenCalledOnce();
    act(() => result.current.retry());
    expect(result.current.state).toBe('retrying');
    await waitFor(() => expect(result.current.state).toBe('failed'));
    expect(renew).toHaveBeenCalledTimes(2);
  });

  it('«Reintentar» on a link still valid tries a new image with it, and its load clears the notice', () => {
    const src = future();
    const { result } = view(src, null);
    act(() => result.current.onError());
    act(() => result.current.retry());
    expect([result.current.src, result.current.attempt, result.current.state]).toEqual([
      src,
      1,
      'retrying',
    ]);
    act(() => result.current.onLoad());
    expect(result.current.state).toBe('shown');
  });

  it('another image starts over', () => {
    const { result, rerender } = view(future(), null);
    act(() => result.current.onError());
    rerender({ s: '/otra.png' });
    expect([result.current.src, result.current.state]).toEqual(['/otra.png', 'shown']);
  });
});
