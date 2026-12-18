// Tests the weekly cohorts of the dashboard: the share of each cohort that came back, a week still to come left empty.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RetentionGrid } from '../RetentionGrid';

const headers = { cohort: 'Semana', students: 'Alumnos', week: (k: number) => `S+${String(k)}` };

describe('RetentionGrid', () => {
  it('each cohort with its students and the share that came back, darker past the half', () => {
    const { container } = render(
      <RetentionGrid
        label="Retención"
        weeks={3}
        headers={headers}
        cohorts={[
          { key: 'a', name: '2 nov', students: 10, back: [6, 2] },
          { key: 'b', name: '9 nov', students: 4, back: [1] },
        ]}
      />,
    );
    expect(screen.getByRole('table', { name: 'Retención' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Semana',
      'Alumnos',
      'S+1',
      'S+2',
      'S+3',
    ]);
    const rows = screen.getAllByRole('row').slice(1);
    expect([...rows[0]!.querySelectorAll('td')].map((c) => c.textContent)).toEqual([
      '10',
      '60 %',
      '20 %',
      '',
    ]);
    expect([...rows[1]!.querySelectorAll('td')].map((c) => c.textContent)).toEqual([
      '4',
      '25 %',
      '',
      '',
    ]);
    const cells = [...container.querySelectorAll<HTMLElement>('td[style]')];
    expect(cells[0]!.style.color).toContain('--on-brand');
    expect(cells[1]!.style.color).toContain('--ink');
  });

  it('a cohort with no students has empty cells, not a division by zero', () => {
    render(
      <RetentionGrid
        label="Retención"
        weeks={2}
        headers={headers}
        cohorts={[{ key: 'a', name: '2 nov', students: 0, back: [0, 0] }]}
      />,
    );
    const row = screen.getAllByRole('row')[1]!;
    expect([...row.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['0', '', '']);
  });
});
