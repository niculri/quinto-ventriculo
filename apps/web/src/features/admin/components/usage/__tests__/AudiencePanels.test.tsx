// Tests the dashboard's panels on who comes and when: the devices, how many days they came, the hours of the week and
// the weekly cohorts.
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { activityOf } from '../../../../../test/fixtures/usageReport';
import { DevicesPanel, FrequencyPanel, HoursPanel, RetentionPanel } from '../AudiencePanels';

describe('DevicesPanel', () => {
  it('each device with its share of the page views', () => {
    render(
      <DevicesPanel
        activity={activityOf({
          devices: [
            { device: 'phone', students: 3, pageViews: 60 },
            { device: 'computer', students: 1, pageViews: 20 },
            { device: 'tablet', students: 1, pageViews: 20 },
          ],
        })}
      />,
    );
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['Teléfono60 %60', 'Computador20 %20', 'Tableta20 %20']);
  });
});

describe('FrequencyPanel', () => {
  it('the students are grouped by how many days they came, in the order of the groups, one day as «1 día»', () => {
    render(
      <FrequencyPanel
        activity={activityOf({
          frequency: [
            { days: 1, students: 1 },
            { days: 2, students: 2 },
            { days: 3, students: 3 },
            { days: 30, students: 4 },
          ],
        })}
      />,
    );
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '1 día1alumno',
      '2 a 3 días5alumnos',
      '4 a 7 días0alumnos',
      '8 a 14 días0alumnos',
      '15 a 30 días4alumnos',
    ]);
  });
});

describe('HoursPanel', () => {
  it('each cell says its weekday and hour, with the figure in singular or plural', () => {
    const hours = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
    hours[0]![21] = 1;
    hours[6]![3] = 12;
    render(<HoursPanel activity={activityOf({ hours })} />);
    expect(screen.getByText('lunes a las 21:00: 1 visita')).toBeInTheDocument();
    expect(screen.getByText('domingo a las 3:00: 12 visitas')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(8);
  });
});

describe('RetentionPanel', () => {
  it('each weekly cohort with the share that came back', () => {
    render(
      <RetentionPanel
        activity={activityOf({
          retention: [{ week: '2026-11-02', students: 10, weeks: [6, 4] }],
        })}
      />,
    );
    const grid = screen.getByRole('table', { name: 'Retención semanal por cohorte' });
    expect(within(grid).getByText('60 %')).toBeInTheDocument();
    expect(within(grid).getByText('40 %')).toBeInTheDocument();
  });

  it('with no cohorts yet it says so', () => {
    render(<RetentionPanel activity={activityOf()} />);
    expect(screen.getByText('Todavía no hay cohortes.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
