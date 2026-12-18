// Tests the grid of the dashboard: the darker the cell the more it has, empty ones stay plain, and every cell says its
// figure to a screen reader.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Heatmap } from '../Heatmap';

const describeCell = (row: number, column: number, value: number) =>
  `f${String(row)} c${String(column)}: ${String(value)}`;

describe('Heatmap', () => {
  it('a cell tells its figure, the biggest one is the darkest and 0 is plain', () => {
    const { container } = render(
      <Heatmap
        label="Visitas"
        rows={['Lun', 'Mar']}
        columns={['0', '1', '2', '3']}
        values={[
          [0, 5, 10, 0],
          [2, 0, 0, 0],
        ]}
        describe={describeCell}
      />,
    );
    expect(screen.getByRole('table', { name: 'Visitas' })).toBeInTheDocument();
    const cells = [...container.querySelectorAll('tbody td')] as HTMLElement[];
    expect(cells).toHaveLength(8);
    expect(cells[2]).toHaveAttribute('title', 'f0 c2: 10');
    expect(cells[2]!.style.background).toContain('100%');
    expect(cells[1]!.style.background).toContain('58%');
    expect(cells[0]!.style.background).toContain('--surface-2');
    expect(screen.getByText('f1 c0: 2')).toHaveClass('sr-only');
  });

  it('only every few columns is written; the others are for a screen reader', () => {
    render(
      <Heatmap
        label="Visitas"
        rows={['Lun']}
        columns={['0', '1', '2', '3']}
        values={[[0, 0, 0, 0]]}
        describe={describeCell}
        columnEvery={2}
      />,
    );
    expect(screen.getByRole('columnheader', { name: '1' }).firstElementChild).toHaveClass(
      'sr-only',
    );
    expect(screen.getByRole('columnheader', { name: '2' }).firstElementChild).toBeNull();
  });

  it('a cell the values do not reach counts as 0, and nothing at all still draws the grid', () => {
    render(
      <Heatmap
        label="Visitas"
        rows={['Lun', 'Mar']}
        columns={['0', '1']}
        values={[[4]]}
        describe={describeCell}
      />,
    );
    expect(screen.getByText('f0 c1: 0')).toBeInTheDocument();
    expect(screen.getByText('f1 c0: 0')).toBeInTheDocument();
  });
});
