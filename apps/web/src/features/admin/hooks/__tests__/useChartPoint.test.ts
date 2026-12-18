// Tests the chart's point under the pointer: a hover while the chart has no points finds its point when they arrive,
// and the keys walk the points.
import type { KeyboardEvent, PointerEvent } from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useChartPoint } from '../useChartPoint';

const at = (fraction: number) =>
  ({
    clientX: fraction * 200,
    currentTarget: { getBoundingClientRect: () => ({ left: 0, width: 200 }) },
  }) as unknown as PointerEvent<HTMLDivElement>;

const key = (k: string) =>
  ({ key: k, preventDefault: () => undefined }) as unknown as KeyboardEvent;

describe('useChartPoint', () => {
  it('a hover on a chart still without points shows the point under it once they arrive', () => {
    const { result, rerender } = renderHook(({ n }) => useChartPoint(n, false), {
      initialProps: { n: 0 },
    });
    act(() => {
      result.current.pick(at(0.5));
    });
    expect(result.current.at).toBeNull();
    rerender({ n: 31 });
    expect(result.current.at).toBe(15);
  });

  it('the arrows move one point from where the tip is, inside the chart', () => {
    const { result } = renderHook(() => useChartPoint(10, true));
    act(() => {
      result.current.onKeyDown(key('ArrowLeft'));
    });
    expect(result.current.at).toBe(8);
    act(() => {
      result.current.onKeyDown(key('ArrowRight'));
      result.current.onKeyDown(key('ArrowRight'));
    });
    expect(result.current.at).toBe(9);
  });

  it('other keys, or a chart without points, leave the tip where it is and the key to the browser', () => {
    const { result } = renderHook(() => useChartPoint(10, true));
    let prevented = 0;
    const other = {
      key: 'Enter',
      preventDefault: () => (prevented += 1),
    } as unknown as KeyboardEvent;
    act(() => {
      result.current.onKeyDown(other);
    });
    expect(result.current.at).toBeNull();
    const empty = renderHook(() => useChartPoint(0, true));
    const arrow = {
      key: 'ArrowRight',
      preventDefault: () => (prevented += 1),
    } as unknown as KeyboardEvent;
    act(() => {
      empty.result.current.onKeyDown(arrow);
    });
    expect(empty.result.current.at).toBeNull();
    expect(prevented).toBe(0);
  });

  it('the first arrow on a line chart lands on the last point, and the left arrow walks back from there', () => {
    const { result } = renderHook(() => useChartPoint(5, false));
    act(() => {
      result.current.onKeyDown(key('ArrowLeft'));
    });
    expect(result.current.at).toBe(3);
    act(() => {
      result.current.onKeyDown(key('ArrowLeft'));
    });
    expect(result.current.at).toBe(2);
  });

  it('where a point sits: centred in its slot for bars, spread edge to edge for lines, in the middle when alone', () => {
    expect(renderHook(() => useChartPoint(4, true)).result.current.xOf(1)).toBe(37.5);
    expect(renderHook(() => useChartPoint(5, false)).result.current.xOf(1)).toBe(25);
    expect(renderHook(() => useChartPoint(1, false)).result.current.xOf(0)).toBe(50);
  });

  it('a bar chart finds the slot under the pointer', () => {
    const { result } = renderHook(() => useChartPoint(4, true));
    act(() => {
      result.current.pick(at(0.6));
    });
    expect(result.current.at).toBe(2);
  });

  it('the mouse leaving clears the tip, a lifted finger keeps it until clear', () => {
    const { result } = renderHook(() => useChartPoint(10, false));
    const leaving = (pointerType: string) =>
      ({ pointerType }) as unknown as PointerEvent<HTMLDivElement>;
    act(() => {
      result.current.pick(at(1));
    });
    expect(result.current.at).toBe(9);
    act(() => {
      result.current.leave(leaving('touch'));
    });
    expect(result.current.at).toBe(9);
    act(() => {
      result.current.leave(leaving('mouse'));
    });
    expect(result.current.at).toBeNull();
    act(() => {
      result.current.pick(at(0));
    });
    act(() => {
      result.current.clear();
    });
    expect(result.current.at).toBeNull();
  });
});
