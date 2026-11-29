// Tests a filter of a round: each value with its numbers and second line, and its switch turning it on or off.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FilterList } from '../FilterList';

const OPTIONS = [
  { value: 'x', label: <b>Equis</b>, name: 'Equis', hint: 'La primera', count: 2, total: 5 },
  { value: 'y', label: 'Ye', name: 'Ye', count: 0, total: 3 },
];

describe('FilterList', () => {
  it('shows each value with what it adds and all it has, and turns it on or off', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <FilterList
        title="Letras"
        options={OPTIONS}
        chosen={['x']}
        countLabel={(n, total) => `${n} de ${total}`}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('group', { name: 'Letras' })).toBeInTheDocument();
    expect(screen.getByText('La primera')).toBeInTheDocument();
    expect(screen.getByText('2 de 5')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Equis' })).toBeChecked();
    await user.click(screen.getByRole('switch', { name: 'Ye' }));
    expect(onChange).toHaveBeenLastCalledWith(['x', 'y']);
    await user.click(screen.getByRole('switch', { name: 'Equis' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('with countUnder, the number also under the label, for a phone', () => {
    render(
      <FilterList
        title="Letras"
        options={OPTIONS}
        chosen={['x']}
        countLabel={(n, total) => `${n} de ${total}`}
        onChange={() => undefined}
        countUnder
      />,
    );
    const [under, beside] = screen.getAllByText('2 de 5');
    expect(under).toHaveClass('sm:hidden');
    expect(beside).toHaveClass('hidden', 'sm:block');
  });
});
