// Tests useFullscreen: in-page FocusMode transitions and deactivation without using the browser's Fullscreen API.
import { act, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FocusContext } from '../focus';
import type { FocusMode } from '../focus';
import { useFullscreen } from '../useFullscreen';

describe('useFullscreen', () => {
  it('toggles in-page FocusMode, resets when deactivated, and never calls the browser Fullscreen API', () => {
    const setFocus = vi.fn<(mode: FocusMode) => void>();
    const req = vi.fn();
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: req,
    });

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(FocusContext, { value: setFocus }, children);
    const { result, rerender, unmount } = renderHook(
      ({ active, baseFocus }: { active: boolean; baseFocus: boolean }) =>
        useFullscreen({ active, baseFocus }),
      { initialProps: { active: true, baseFocus: true }, wrapper },
    );

    expect(setFocus).toHaveBeenLastCalledWith('focus');
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(true);
    expect(setFocus).toHaveBeenLastCalledWith('wide');
    expect(req).not.toHaveBeenCalled();

    // Deactivating exits fullscreen and drops FocusMode back to off.
    rerender({ active: false, baseFocus: true });
    expect(result.current.fullscreen).toBe(false);
    expect(setFocus).toHaveBeenLastCalledWith('off');

    // Toggling while inactive does nothing.
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(false);

    // Re-activating starts outside fullscreen again.
    rerender({ active: true, baseFocus: true });
    expect(result.current.fullscreen).toBe(false);
    expect(setFocus).toHaveBeenLastCalledWith('focus');

    // Toggle on and off again, then unmount.
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(false);
    unmount();
    expect(setFocus).toHaveBeenLastCalledWith('off');
  });

  it('defaults to active without baseFocus', () => {
    const setFocus = vi.fn<(mode: FocusMode) => void>();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(FocusContext, { value: setFocus }, children);
    const { result } = renderHook(() => useFullscreen(), { wrapper });

    expect(result.current.fullscreen).toBe(false);
    expect(setFocus).toHaveBeenLastCalledWith('off');
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(true);
    expect(setFocus).toHaveBeenLastCalledWith('wide');
  });
});
