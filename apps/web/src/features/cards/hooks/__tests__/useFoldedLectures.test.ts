// Tests which lectures of the cards page are folded: one at a time, or all at once and back.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Lecture } from '../../model/groups';
import { useFoldedLectures } from '../useFoldedLectures';

const lecture = (id: string): Lecture => ({ id, groups: [], notes: 1 });
const LECTURES = [lecture('a'), lecture('b')];

describe('useFoldedLectures', () => {
  it('starts with every lecture open', () => {
    const { result } = renderHook(() => useFoldedLectures(LECTURES));
    expect([...result.current.folded]).toEqual([]);
    expect(result.current.allFolded).toBe(false);
  });

  it('folds a lecture and opens it again', () => {
    const { result } = renderHook(() => useFoldedLectures(LECTURES));
    act(() => {
      result.current.fold('a');
    });
    expect([...result.current.folded]).toEqual(['a']);
    expect(result.current.allFolded).toBe(false);
    act(() => {
      result.current.fold('a');
    });
    expect([...result.current.folded]).toEqual([]);
  });

  it('folds all of them, and when all are folded opens all of them', () => {
    const { result } = renderHook(() => useFoldedLectures(LECTURES));
    act(() => {
      result.current.fold('a');
      result.current.foldAll();
    });
    expect([...result.current.folded].sort()).toEqual(['a', 'b']);
    expect(result.current.allFolded).toBe(true);
    act(() => {
      result.current.foldAll();
    });
    expect([...result.current.folded]).toEqual([]);
  });

  it('without lectures nothing is all folded', () => {
    const { result } = renderHook(() => useFoldedLectures([]));
    expect(result.current.allFolded).toBe(false);
  });
});
