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
});
