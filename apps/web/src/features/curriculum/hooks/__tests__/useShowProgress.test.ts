// «Mi avance» starts on and is remembered off in this browser; with the storage blocked, on and only for this visit.
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { storageKeys } from '../../../../shared/lib/storage';
import { useShowProgress } from '../useShowProgress';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('«Mi avance»', () => {
  it('starts on, and turned off it stays off', () => {
    const { result } = renderHook(() => useShowProgress());
    expect(result.current[0]).toBe(true);
    act(() => result.current[1](false));
    expect(localStorage.getItem(storageKeys.curriculumProgressOff)).toBe('1');
    expect(renderHook(() => useShowProgress()).result.current[0]).toBe(false);
    act(() => result.current[1](true));
    expect(localStorage.getItem(storageKeys.curriculumProgressOff)).toBeNull();
  });

  it('with the storage blocked it starts on and still turns off for this visit', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    const { result } = renderHook(() => useShowProgress());
    expect(result.current[0]).toBe(true);
    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
  });
});
