// Tests the dashboard's trend chart: lines, stacked columns or both, its legend and axis, and the box with the figures
// of the point under the pointer or the keys.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrendChart } from '../TrendChart';
import type { Series } from '../TrendChart';

const LABELS = ['lunes 1', 'martes 2', 'miércoles 3', 'jueves 4'];
const AXIS = ['1', '2', '3', '4'];

const chart = (series: Series[], over: Partial<Parameters<typeof TrendChart>[0]> = {}) => (
  <TrendChart
    label="Cifras"
    labels={LABELS}
    axisLabels={AXIS}
    tickEvery={2}
    series={series}
    {...over}
  />
);

const plot = () => screen.getByRole('img', { name: 'Cifras' });
const tip = () => document.querySelector('.pointer-events-none');
/** A pointer at this share of the plot's width (jsdom has no layout: the width is read as 1). */
const point = (share: number) => fireEvent.pointerMove(plot(), { clientX: share });

const A: Series = { key: 'a', label: 'Activos', color: 'red', values: [1, 2, 3, 4] };
const B: Series = { key: 'b', label: 'Nuevos', color: 'blue', values: [4, 3, 2, 1] };

describe('TrendChart', () => {
  it('lines: one polyline per series, and a legend with a square for each', () => {
    const { container } = render(chart([A, B]));
    expect(container.querySelectorAll('polyline')).toHaveLength(2);
    expect(container.querySelectorAll('rect')).toHaveLength(0);
    expect(screen.getByText('Activos')).toBeInTheDocument();
    expect(container.querySelector('li span.rounded-sm')).not.toBeNull();
    expect(container.querySelector('li span.h-0\\.5')).toBeNull();
  });

  it('a line with a single point sits in the middle', () => {
    const { container } = render(
      <TrendChart
        label="Cifras"
        labels={['hoy']}
        axisLabels={['hoy']}
        tickEvery={1}
        series={[{ ...A, values: [5] }]}
      />,
    );
    expect(container.querySelector('polyline')?.getAttribute('points')).toMatch(/^500,/);
  });

  it('bars: the series stack, one column each per point, and a value missing counts as 0', () => {
    const { container } = render(chart([A, { ...B, values: [4, 3] }], { kind: 'bars' }));
    expect(container.querySelectorAll('polyline')).toHaveLength(0);
    const rects = [...container.querySelectorAll('rect')];
    expect(rects).toHaveLength(8);
    const heights = rects.map((r) => Number(r.getAttribute('height')));
    expect([heights[5], heights[7]]).toEqual([0, 0]);
    expect(heights.filter((h) => h > 0)).toHaveLength(6);
    // The second series of a point starts where the first ends.
    const [first, second] = [rects[0]!, rects[1]!].map((r) => Number(r.getAttribute('y')));
    expect(second).toBeLessThan(first!);
  });

  it('a stacked column starts at the top of the ones under it, and a series that ends early adds nothing', () => {
    const { container } = render(chart([{ ...A, values: [2] }, B], { kind: 'bars' }));
    const rects = [...container.querySelectorAll('rect')];
    const y = (i: number) => Number(rects[i]!.getAttribute('y'));
    const height = (i: number) => Number(rects[i]!.getAttribute('height'));
    // Point 0 stacks A (2) under B (4); point 1 has only B, which sits on the floor.
    expect(y(1) + height(1)).toBeCloseTo(y(0));
    expect(height(2)).toBe(0);
    expect(y(3) + height(3)).toBeCloseTo(200);
  });

  it('combo: the series marked as bars are columns and the rest go over them as lines', () => {
    const { container } = render(
      chart(
        [
          { ...A, mark: 'bar' },
          { ...B, mark: 'line' },
        ],
        { kind: 'combo' },
      ),
    );
    expect(container.querySelectorAll('rect')).toHaveLength(4);
    expect(container.querySelectorAll('polyline')).toHaveLength(1);
    expect(container.querySelector('rect')?.getAttribute('opacity')).toBe('0.85');
    expect(container.querySelector('li span.h-0\\.5')).not.toBeNull();
  });

  it('the bottom axis writes a label every tickEvery points counted from the last, edges kept inside', () => {
    const { container } = render(chart([A], { tickEvery: 3 }));
    const marks = [...container.querySelectorAll('span.whitespace-nowrap.absolute')];
    expect(marks.map((m) => m.textContent)).toEqual(['1', '4']);
    expect(marks[0]?.className).not.toContain('translate');
    expect(marks[1]?.className).toContain('-translate-x-full');
    const inner = render(chart([A], { tickEvery: 1 })).container;
    const all = [...inner.querySelectorAll('span.whitespace-nowrap.absolute')];
    expect(all.map((m) => m.className.includes('-translate-x-1/2'))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('no tip until the pointer is over the plot; then the day with every figure, on the left side near the start', () => {
    render(chart([A, B]));
    expect(tip()).toBeNull();
    point(0);
    expect(tip()).toHaveTextContent('lunes 1');
    expect(tip()).toHaveTextContent('Activos1');
    expect(tip()).toHaveTextContent('Nuevos4');
    expect(tip()?.getAttribute('style')).toContain('left: calc(0% + 10px)');
  });

  it('near the end the tip flips to the right edge, and leaving the plot with the mouse hides it', () => {
    render(chart([A, B]));
    point(1);
    expect(tip()).toHaveTextContent('jueves 4');
    expect(tip()?.getAttribute('style')).toContain('right: calc(0% + 10px)');
    fireEvent.pointerLeave(plot(), { pointerType: 'mouse' });
    expect(tip()).toBeNull();
  });

  it('a series shorter than the labels shows 0 for the points it lacks', () => {
    render(chart([{ ...A, values: [7] }]));
    point(1);
    expect(tip()).toHaveTextContent('Activos0');
  });

  it('a point without a figure breaks its line and shows a dash, and a lone one is a dot', () => {
    const { container } = render(chart([{ ...A, values: [1, null, 3, 4] }]));
    const lines = [...container.querySelectorAll('polyline')].map((l) => l.getAttribute('points'));
    expect(lines).toHaveLength(2);
    const [first, second] = lines[0]!.split(' ');
    expect(first).toBe(second);
    point(0.34);
    expect(tip()).toHaveTextContent('Activos—');
  });

  it('the axis and the tip write the figures with their unit', () => {
    render(chart([A], { format: (v) => `${String(v)} ms` }));
    expect(screen.getAllByText('0 ms').length).toBeGreaterThan(0);
    point(0);
    expect(tip()).toHaveTextContent('Activos1 ms');
  });

  it('with bars the tip goes with the middle of the bar, where the guide line is', () => {
    render(
      <TrendChart
        label="Cifras"
        kind="bars"
        labels={['lunes 1', 'martes 2']}
        axisLabels={['1', '2']}
        tickEvery={1}
        series={[{ ...A, values: [5, 6] }]}
      />,
    );
    point(0.1);
    expect(tip()?.getAttribute('style')).toContain('left: calc(25% + 10px)');
  });

  it('a single point puts its tip in the middle', () => {
    render(
      <TrendChart
        label="Cifras"
        labels={['hoy']}
        axisLabels={['hoy']}
        tickEvery={1}
        series={[{ ...A, values: [5] }]}
      />,
    );
    point(0.5);
    expect(tip()?.getAttribute('style')).toContain('left: calc(50% + 10px)');
  });

  it('the arrows walk the points and blur hides the tip', () => {
    render(chart([A]));
    fireEvent.keyDown(plot(), { key: 'ArrowLeft' });
    expect(tip()).toHaveTextContent('miércoles 3');
    fireEvent.blur(plot());
    expect(tip()).toBeNull();
  });
});
