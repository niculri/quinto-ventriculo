// Tests in-page fullscreen mode for Anki study screens: toggles FocusMode without calling browser fullscreen.
import { act, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FocusContext } from '../../../../shared/ui/focus';
import type { FocusMode } from '../../../../shared/ui/focus';
import { useStudyFullscreen } from '../useStudyFullscreen';

describe('useStudyFullscreen', () => {
  it('toggles in-page FocusMode between off and wide', () => {
    const setFocus = vi.fn<(mode: FocusMode) => void>();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(FocusContext, { value: setFocus }, children);
    const { result, unmount } = renderHook(() => useStudyFullscreen(), { wrapper });

    expect(result.current.fullscreen).toBe(false);
    expect(setFocus).toHaveBeenLastCalledWith('off');

    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(true);
    expect(setFocus).toHaveBeenLastCalledWith('wide');

    act(() => result.current.toggle());
    expect(result.current.fullscreen).toBe(false);
    expect(setFocus).toHaveBeenLastCalledWith('off');

    unmount();
  });
});
