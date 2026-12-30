// Tests the learning steps of an options form: what is being typed stays while the same steps arrive again, and other
// steps replace it.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { StepsRow } from '../StepsRow';

function setup() {
  const onChange = vi.fn();
  const row = (value: number[]) => (
    <StepsRow label="Pasos" value={value} fallback={[1, 10]} onChange={onChange} />
  );
  const { rerender } = render(row([1, 10]));
  const box = screen.getByRole('textbox', { name: 'Pasos' });
  return { onChange, box, arrive: (value: number[]) => rerender(row(value)) };
}

it('the same steps read again do not undo what is being typed', async () => {
  const { onChange, box, arrive } = setup();
  await userEvent.clear(box);
  arrive([1, 10]);
  await userEvent.type(box, '1m 7m{Enter}');
  expect(onChange).toHaveBeenCalledExactlyOnceWith([1, 7]);
});

it('other steps, as those of another preset, take the place of what was typed', async () => {
  const { box, arrive } = setup();
  await userEvent.type(box, ' 1h');
  arrive([2, 20]);
  expect(box).toHaveValue('2m 20m');
});
