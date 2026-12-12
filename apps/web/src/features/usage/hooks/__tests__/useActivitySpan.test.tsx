// Tests the span of a page: nothing without a recorder or without an id, nothing for the time the tab was hidden, and
// each part once.
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ActivityRecorderContext } from '../../api/context';
import type { ActivityRecorder, PageWatcher } from '../../api/ActivityRecorder';
import { useActivitySpan } from '../useActivitySpan';

function fakeRecorder(visible: boolean) {
  let t = 0;
  const watchers: PageWatcher[] = [];
  const push = vi.fn();
  const recorder = {
    now: () => t,
    visible: () => visible,
    push,
    watch: (w: PageWatcher) => {
      watchers.push(w);
      return () => watchers.splice(watchers.indexOf(w), 1);
    },
  } as unknown as ActivityRecorder;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ActivityRecorderContext value={recorder}>{children}</ActivityRecorderContext>
  );
  return {
    wrapper,
    push,
    advance: (ms: number) => (t += ms),
    hide: () => watchers.forEach((w) => w.hidden()),
    show: () => watchers.forEach((w) => w.shown()),
  };
}

const part = (id: string, seconds: number, visit: string) =>
  ({ kind: 'note_read', note: id, seconds, visit }) as const;

describe('useActivitySpan', () => {
  it('without a recorder, or with no id, does nothing', () => {
    const part = vi.fn();
    renderHook(() => useActivitySpan('a', part)).unmount();
    const r = fakeRecorder(true);
    renderHook(() => useActivitySpan(null, part), { wrapper: r.wrapper }).unmount();
    expect(part).not.toHaveBeenCalled();
    expect(r.push).not.toHaveBeenCalled();
  });

  it('a tab hidden from the start counts from when it shows; hiding twice sends one part', () => {
    const r = fakeRecorder(false);
    const span = renderHook(() => useActivitySpan('a', part), { wrapper: r.wrapper });
    r.advance(60_000);
    r.hide();
    r.show();
    r.advance(4_400);
    r.hide();
    r.hide();
    span.unmount();
    expect(r.push.mock.calls).toEqual([[expect.objectContaining({ note: 'a', seconds: 4 })]]);
  });

  it('a part that is not worth keeping is not sent, and seconds stop at a day', () => {
    const r = fakeRecorder(true);
    const span = renderHook(
      () => useActivitySpan('a', (id, s, v) => (s > 10 ? part(id, s, v) : null)),
      { wrapper: r.wrapper },
    );
    r.advance(5_000);
    r.hide();
    r.show();
    r.advance(200_000_000);
    span.unmount();
    expect(r.push.mock.calls).toEqual([[expect.objectContaining({ seconds: 86_400 })]]);
  });
});
