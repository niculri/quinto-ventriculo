// Tests fullscreen mode for study screens: FocusMode toggle, browser Fullscreen API sync and cleanup.
import { act, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusContext } from '../../../../shared/ui/focus';
import type { FocusMode } from '../../../../shared/ui/focus';
import { useStudyFullscreen } from '../useStudyFullscreen';

describe('useStudyFullscreen', () => {
  const originalRequest = Object.getOwnPropertyDescriptor(
    document.documentElement,
    'requestFullscreen',
  );
  const originalExit = Object.getOwnPropertyDescriptor(document, 'exitFullscreen');
  const originalElement = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');

  afterEach(() => {
    if (originalRequest) {
      Object.defineProperty(document.documentElement, 'requestFullscreen', originalRequest);
    } else {
      Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
    }
    if (originalExit) {
      Object.defineProperty(document, 'exitFullscreen', originalExit);
    } else {
      Reflect.deleteProperty(document, 'exitFullscreen');
    }
    if (originalElement) {
      Object.defineProperty(document, 'fullscreenElement', originalElement);
    } else {
      Reflect.deleteProperty(document, 'fullscreenElement');
    }
  });

  it('toggles FocusMode and browser fullscreen, exits on fullscreenchange and on unmount', () => {
    const setFocus = vi.fn<(mode: FocusMode) => void>();
    let fsEl: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fsEl,
    });
    const req = vi.fn(() => {
      fsEl = document.documentElement;
      return Promise.reject(new Error('denied'));
    });
    const exit = vi.fn(() => {
      fsEl = null;
      return Promise.reject(new Error('denied'));
    });
    document.documentElement.requestFullscreen = req;
    document.exitFullscreen = exit;

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(FocusContext, { value: setFocus }, children);
    const { result, unmount } = renderHook(() => useStudyFullscreen(), { wrapper });

    expect(result.current.fullscreen).toBe(false);
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(true);
    expect(req).toHaveBeenCalledOnce();
    expect(setFocus).toHaveBeenCalledWith('wide');

    // Pressing Esc exits browser fullscreen and syncs state back to false.
    fsEl = null;
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(result.current.fullscreen).toBe(false);

    // Re-enter and exit via toggle.
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(false);
    expect(exit).toHaveBeenCalledOnce();

    // Unmounting while fullscreen exits browser fullscreen too.
    act(() => result.current.toggle());
    unmount();
    expect(exit).toHaveBeenCalledTimes(2);
  });

  it('works when the browser lacks requestFullscreen / exitFullscreen or is already fullscreen', () => {
    let fsEl: Element | null = document.documentElement;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fsEl,
    });
    // @ts-expect-error simulating browsers without the Fullscreen API (e.g. iOS Safari)
    document.documentElement.requestFullscreen = undefined;
    // @ts-expect-error simulating browsers without the Fullscreen API
    document.exitFullscreen = undefined;

    const { result, unmount } = renderHook(() => useStudyFullscreen());
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(true);
    // fullscreenchange while still in fullscreen keeps it true.
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(result.current.fullscreen).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(false);
    fsEl = null;
    unmount();
  });
});
