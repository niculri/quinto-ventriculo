// Tests the number field: its name, typing and committing, the − and + buttons inside the range, and while disabled.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { NumberField } from '../NumberField';

function Field({
  start = '5',
  disabled = false,
  onCommit = () => {},
  onStep = () => {},
}: {
  start?: string;
  disabled?: boolean;
  onCommit?: (text: string) => void;
  onStep?: (next: number) => void;
}) {
  const [text, setText] = useState(start);
  return (
    <NumberField
      label="Nuevas por día"
      value={text}
      min={0}
      max={10}
      disabled={disabled}
      onChange={setText}
      onCommit={() => onCommit(text)}
      onStep={(next) => {
        setText(String(next));
        onStep(next);
      }}
    />
  );
}

describe('the number field', () => {
  it('is a named spin button whose buttons say what they do', () => {
    render(<Field />);
    expect(screen.getByRole('spinbutton', { name: 'Nuevas por día' })).toHaveValue(5);
    expect(screen.getByRole('button', { name: 'Restar 1 (Nuevas por día)' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Sumar 1 (Nuevas por día)' })).toBeEnabled();
  });

  it('names its buttons without the field’s name when it has none', () => {
    render(
      <NumberField
        value="3"
        min={0}
        max={9}
        onChange={() => {}}
        onCommit={() => {}}
        onStep={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: 'Restar 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sumar 1' })).toBeInTheDocument();
  });

  it('commits what is typed on Enter and when it is left', async () => {
    const onCommit = vi.fn();
    render(<Field onCommit={onCommit} />);
    const input = screen.getByRole('spinbutton');
    await userEvent.clear(input);
    await userEvent.type(input, '7{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('7');
    await userEvent.tab();
    expect(onCommit).toHaveBeenCalledTimes(2);
  });

  it('steps by one, never past its ends, where the button turns off', async () => {
    const onStep = vi.fn();
    render(<Field start="9" onStep={onStep} />);
    const more = screen.getByRole('button', { name: /^Sumar/ });
    await userEvent.click(more);
    expect(onStep).toHaveBeenLastCalledWith(10);
    expect(more).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /^Restar/ }));
    expect(onStep).toHaveBeenLastCalledWith(9);
  });

  it('starts from the low end while what is typed is not a number', async () => {
    const onStep = vi.fn();
    render(<Field start="" onStep={onStep} />);
    expect(screen.getByRole('button', { name: /^Restar/ })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /^Sumar/ }));
    expect(onStep).toHaveBeenLastCalledWith(1);
  });

  it('does nothing while disabled', () => {
    render(<Field disabled />);
    expect(screen.getByRole('spinbutton')).toBeDisabled();
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled();
  });
});
