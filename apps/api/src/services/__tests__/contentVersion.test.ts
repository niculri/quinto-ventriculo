// Tests for the content version as the routes read it: kept for its time, read by each request, forgotten at once,
// and forgotten only when publishing or undoing changed what students read.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveDependencies } from '../../dependencies';
import type { AppOptions } from '../../dependencies';
import { contentVersionReader, forgettingReleases } from '../contentVersion';
import { NO_RELEASES } from '../../ports/releases';
import type { ReleaseRepository } from '../../ports/releases';
import { MediaSigner } from '../mediaSigner';

const base = {
  verifier: { verify: () => Promise.resolve(null) },
  repository: {} as AppOptions['repository'],
  media: { get: () => Promise.resolve(null) },
  signer: new MediaSigner('s'.repeat(32)),
};

const reader = (options: Partial<AppOptions>) =>
  contentVersionReader(resolveDependencies({ ...base, ...options }));

afterEach(() => vi.useRealTimers());

describe('contentVersionReader', () => {
  it('without a source it is null, and nothing is asked', async () => {
    expect(await reader({}).read()).toBeNull();
  });

  it('keeps what it read for its time, and asks again after it', async () => {
    vi.useFakeTimers();
    const current = vi.fn().mockResolvedValueOnce('a').mockResolvedValueOnce('b');
    const r = reader({ contentVersion: { current }, contentVersionTtl: 1000 });
    expect(await r.read()).toBe('a');
    vi.advanceTimersByTime(999);
    expect(await r.read()).toBe('a');
    vi.advanceTimersByTime(2);
    expect(await r.read()).toBe('b');
    expect(current).toHaveBeenCalledTimes(2);
  });

  it('a slow read is kept for its time counted from when it started, not from when it answered', async () => {
    vi.useFakeTimers();
    let answer: (v: string) => void = () => undefined;
    const current = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
      .mockResolvedValue('nueva');
    const r = reader({ contentVersion: { current }, contentVersionTtl: 1000 });
    const slow = r.read();
    vi.advanceTimersByTime(800);
    answer('vieja');
    expect(await slow).toBe('vieja');
    vi.advanceTimersByTime(199);
    expect(await r.read()).toBe('vieja');
    vi.advanceTimersByTime(2);
    expect(await r.read()).toBe('nueva');
  });

  it('a request does not wait for the read of another, which may never answer', async () => {
    const current = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockResolvedValue('a');
    const r = reader({ contentVersion: { current } });
    void r.read();
    expect(await r.read()).toBe('a');
    expect(current).toHaveBeenCalledTimes(2);
  });

  it('a read that started before forgetting does not keep what it brings', async () => {
    let answer: (v: string) => void = () => undefined;
    const current = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
      .mockResolvedValue('nueva');
    const r = reader({ contentVersion: { current } });
    const before = r.read();
    r.forget();
    const after = r.read();
    answer('vieja');
    expect(await before).toBe('vieja');
    expect(await after).toBe('nueva');
    expect(await r.read()).toBe('nueva');
    expect(current).toHaveBeenCalledTimes(2);
  });

  it('a failure is null and is not kept', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const current = vi.fn().mockRejectedValueOnce(new Error('caída')).mockResolvedValueOnce('a');
    const r = reader({ contentVersion: { current } });
    expect(await r.read()).toBeNull();
    expect(await r.read()).toBe('a');
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});

describe('forgettingReleases', () => {
  const RESULT = { id: 3, revertedAt: '2026-12-01T15:10:00Z', changes: {} };
  const TASK = {
    releaseId: 3,
    kind: 'revert' as const,
    title: 'Atlas',
    undoing: false,
    startedAt: '2026-12-01T15:00:00Z',
    startedBy: 'ana@ug.uchile.cl',
    total: 2,
    done: 0,
    tables: [],
    stage: 'batches' as const,
  };

  it('an undo that only starts its batches forgets nothing; one done, or its finish, does', async () => {
    const forget = vi.fn();
    const revert = vi
      .fn<ReleaseRepository['revert']>()
      .mockResolvedValueOnce({ ok: true, result: { id: 3, task: TASK } })
      .mockResolvedValueOnce({ ok: true, result: RESULT })
      .mockResolvedValueOnce({ ok: false, reason: 'not_last', detail: null });
    const releases = forgettingReleases(
      {
        ...NO_RELEASES,
        revert,
        revertFinish: async () => ({ ok: true, result: RESULT }),
      },
      { read: async () => null, forget },
    );
    await releases.revert(3, 'ana@ug.uchile.cl');
    expect(forget).not.toHaveBeenCalled();
    await releases.revert(3, 'ana@ug.uchile.cl');
    expect(forget).toHaveBeenCalledOnce();
    await releases.revert(3, 'ana@ug.uchile.cl');
    expect(forget).toHaveBeenCalledOnce();
    await releases.revertFinish(3, 'ana@ug.uchile.cl');
    expect(forget).toHaveBeenCalledTimes(2);
  });
});
