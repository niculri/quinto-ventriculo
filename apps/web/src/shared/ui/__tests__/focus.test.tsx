// Tests focus mode: a screen turns it on (or the wide one) while it is shown and off when it goes; with no frame, nothing
// breaks.
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FocusContext, useFocusMode } from '../focus';

describe('focus mode', () => {
  it('follows the screen, and is off once the screen goes', () => {
    const setFocus = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <FocusContext value={setFocus}>{children}</FocusContext>
    );
    const { rerender, unmount } = renderHook(({ on }) => useFocusMode(on), {
      wrapper,
      initialProps: { on: true },
    });
    expect(setFocus).toHaveBeenLastCalledWith('focus');
    rerender({ on: false });
    expect(setFocus).toHaveBeenLastCalledWith('off');
    unmount();
    expect(setFocus).toHaveBeenLastCalledWith('off');
  });

  it('a wide screen asks for the wide mode', () => {
    const setFocus = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <FocusContext value={setFocus}>{children}</FocusContext>
    );
    renderHook(() => useFocusMode(true, true), { wrapper });
    expect(setFocus).toHaveBeenLastCalledWith('wide');
  });

  it('without a frame that hides the menu, is turned on harmlessly', () => {
    expect(() => renderHook(() => useFocusMode(true)).unmount()).not.toThrow();
  });
});
