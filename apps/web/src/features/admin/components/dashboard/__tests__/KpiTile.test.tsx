// Tests a key figure of the dashboard: its value, how it changed (good or bad depending on what is better) and the
// placeholder while it comes.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { KpiFigures } from '../../../model/dashboard';
import { KpiTile } from '../KpiTile';

const kpi = (over: Partial<KpiFigures> = {}): KpiFigures => ({
  key: 'dau',
  label: 'Activos',
  value: '12',
  change: 25,
  against: 'vs. la semana pasada',
  trend: [1, 2, 3],
  ...over,
});

const change = () => screen.getByText(/%$/);

describe('KpiTile', () => {
  it('a rise is good and shows its sign and what it is against', () => {
    render(<KpiTile label="Activos hoy" kpi={kpi()} />);
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(change()).toHaveTextContent('+25 %');
    expect(change()).toHaveClass('text-ok');
    expect(screen.getByText('vs. la semana pasada')).toBeInTheDocument();
  });

  it('a fall is bad, unless less is better', () => {
    const { unmount } = render(<KpiTile label="Activos hoy" kpi={kpi({ change: -40 })} />);
    expect(change()).toHaveClass('text-danger');
    unmount();
    render(<KpiTile label="Errores" kpi={kpi({ change: -40, lowerIsBetter: true })} />);
    expect(change()).toHaveClass('text-ok');
  });

  it('a rise in what should go down is bad', () => {
    render(<KpiTile label="Errores" kpi={kpi({ change: 10, lowerIsBetter: true })} />);
    expect(change()).toHaveClass('text-danger');
  });

  it('a change that rounds to nothing is flat and neutral', () => {
    render(<KpiTile label="Activos hoy" kpi={kpi({ change: 0.2 })} />);
    expect(change()).toHaveClass('text-muted');
    expect(change()).toHaveTextContent('0 %');
  });

  it('without a change only what it is against shows', () => {
    render(
      <KpiTile label="Activos hoy" kpi={kpi({ change: null, against: 'sin periodo anterior' })} />,
    );
    expect(screen.getByText('sin periodo anterior')).toBeInTheDocument();
    expect(screen.queryByText(/%$/)).toBeNull();
  });

  it('while the figures come, the name stays and the rest is placeholders', () => {
    const { container } = render(<KpiTile label="Activos hoy" kpi={null} />);
    expect(screen.getByText('Activos hoy')).toBeInTheDocument();
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(2);
  });
});
