// Tests the ring of the dashboard: each part's share beside it, and a ring with nothing in it.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Donut } from '../Donut';

const slices = [
  { key: 'phone', label: 'Teléfono', value: 75, color: 'red' },
  { key: 'computer', label: 'Computador', value: 25, color: 'blue' },
];

describe('Donut', () => {
  it('the total in the centre and each part with its share and its figure', () => {
    const { container } = render(<Donut label="Dispositivos" slices={slices} center="visitas" />);
    expect(screen.getByRole('img', { name: 'Dispositivos' })).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(screen.getByText('visitas')).toBeInTheDocument();
    const [phone, computer] = screen.getAllByRole('listitem');
    expect(phone).toHaveTextContent('Teléfono75 %75');
    expect(computer).toHaveTextContent('Computador25 %25');
    const arcs = [...container.querySelectorAll('circle')].slice(1);
    expect(arcs.map((a) => a.getAttribute('stroke-dasharray'))).toEqual(['75 25', '25 75']);
    expect(arcs.map((a) => a.getAttribute('stroke-dashoffset'))).toEqual(['0', '-75']);
  });

  it('with nothing counted every part reads 0 %, with no arc', () => {
    const { container } = render(
      <Donut
        label="Dispositivos"
        slices={slices.map((s) => ({ ...s, value: 0 }))}
        center="visitas"
      />,
    );
    const [phone] = screen.getAllByRole('listitem');
    expect(phone).toHaveTextContent('Teléfono0 %0');
    const arcs = [...container.querySelectorAll('circle')].slice(1);
    expect(arcs.map((a) => a.getAttribute('stroke-dasharray'))).toEqual(['0 100', '0 100']);
  });
});
