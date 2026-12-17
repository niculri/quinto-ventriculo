// The wide curriculum asks the frame for the wide mode and, leaving it, scrolls the page back to where it was.
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FocusContext } from '../../../../shared/ui/focus';
import { useWideMap } from '../useWideMap';

describe('useWideMap', () => {
  it('turns the wide mode on and off, and goes back to the scroll it had', () => {
    const setFocus = vi.fn();
    const scroll = vi.spyOn(window, 'scrollTo');
    const wrapper = ({ children }: { children: ReactNode }) => (
      <FocusContext value={setFocus}>{children}</FocusContext>
    );
    const { result } = renderHook(() => useWideMap(), { wrapper });
    expect(scroll).not.toHaveBeenCalled();
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 340 });
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    expect(setFocus).toHaveBeenLastCalledWith('wide');
    act(() => result.current[1](false));
    expect(setFocus).toHaveBeenLastCalledWith('off');
    expect(scroll).toHaveBeenCalledWith({ top: 340 });
    scroll.mockRestore();
  });
});
