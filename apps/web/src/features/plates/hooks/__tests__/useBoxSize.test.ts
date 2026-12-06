// Tests that useBoxSize gives an element's inner size, follows it while it changes and stops watching when gone.
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBoxSize } from '../useBoxSize';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useBoxSize', () => {
  it('without an element there is no size', () => {
    expect(renderHook(() => useBoxSize({ current: null })).result.current).toBeNull();
  });

  it('reads the element, follows its changes and stops watching it when it goes', () => {
    const watching: { changed: () => void; disconnect: () => void }[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        disconnect = vi.fn();
        constructor(changed: () => void) {
          watching.push({ changed, disconnect: this.disconnect });
        }
        observe() {}
      },
    );
    const el = document.createElement('div');
    let width = 300;
    vi.spyOn(el, 'clientWidth', 'get').mockImplementation(() => width);
    vi.spyOn(el, 'clientHeight', 'get').mockReturnValue(200);
    const ref = { current: el };
    const { result, unmount } = renderHook(() => useBoxSize(ref));
    expect(result.current).toEqual({ width: 300, height: 200 });
    width = 500;
    act(() => watching[0]!.changed());
    expect(result.current).toEqual({ width: 500, height: 200 });
    unmount();
    expect(watching[0]!.disconnect).toHaveBeenCalledOnce();
  });
});
