// Tests how the site's menu shows: folded as chosen, always folded on a narrow screen, with its tree opened over the page.
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSideMenu } from '../useSideMenu';

function screenWidth(narrow: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: narrow,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('the site’s menu', () => {
  it('on a wide screen follows the choice, and its button toggles it', () => {
    screenWidth(false);
    const toggle = vi.fn();
    const { result } = renderHook(() => useSideMenu(false, toggle));
    expect(result.current.folded).toBe(false);
    act(() => result.current.onToggle());
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(result.current.showTree).toBe(false);
  });

  it('on a narrow screen it is folded whatever was chosen, and its button opens the tree instead', () => {
    screenWidth(true);
    const toggle = vi.fn();
    const { result } = renderHook(() => useSideMenu(false, toggle));
    expect(result.current.folded).toBe(true);
    act(() => result.current.onToggle());
    expect(toggle).not.toHaveBeenCalled();
    expect(result.current.showTree).toBe(true);
  });

  it('shows the tree only while folded, and Escape closes it, other keys not', () => {
    screenWidth(false);
    const { result, rerender } = renderHook(({ chosen }) => useSideMenu(chosen, () => {}), {
      initialProps: { chosen: false },
    });
    act(() => result.current.setTreeOpen(true));
    expect(result.current.showTree).toBe(false);

    rerender({ chosen: true });
    expect(result.current.showTree).toBe(true);
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    });
    expect(result.current.showTree).toBe(true);
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(result.current.showTree).toBe(false);
  });
});
