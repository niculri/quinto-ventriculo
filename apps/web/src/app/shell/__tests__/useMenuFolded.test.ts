// Tests whether the site's menu is folded: remembered between visits, and still working where the browser keeps nothing.
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { storageKeys } from '../../../shared/lib/storage';
import { useMenuFolded } from '../useMenuFolded';

afterEach(() => vi.restoreAllMocks());

describe('the menu folded or open', () => {
  it('starts as it was left, and remembers each change', () => {
    localStorage.setItem(storageKeys.menuFolded, '1');
    const { result } = renderHook(() => useMenuFolded());
    expect(result.current[0]).toBe(true);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(false);
    expect(localStorage.getItem(storageKeys.menuFolded)).toBeNull();
    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
    expect(localStorage.getItem(storageKeys.menuFolded)).toBe('1');
  });

  it('starts open where the browser does not let it read what was left', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useMenuFolded());
    expect(result.current[0]).toBe(false);
  });

  it('still folds for this visit where the browser does not let it save', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useMenuFolded());
    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
  });
});
