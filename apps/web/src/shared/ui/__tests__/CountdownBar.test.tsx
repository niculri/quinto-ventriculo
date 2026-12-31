// Tests the bar of the time left: it empties and, at zero, says so once.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CountdownBar } from '../CountdownBar';

describe('CountdownBar', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('counts down the seconds and calls onTimeout once at zero', async () => {
    const onTimeout = vi.fn();
    render(<CountdownBar seconds={60} onTimeout={onTimeout} />);
    const bar = screen.getByRole('progressbar', { name: 'Tiempo que queda' });
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(bar).toHaveAttribute('aria-valuetext', '30 s');
    expect(onTimeout).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(31_000));
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('pauses while a popup is open and resumes from the remaining time', async () => {
    const onTimeout = vi.fn();
    const { rerender } = render(<CountdownBar seconds={20} paused={false} onTimeout={onTimeout} />);
    const bar = screen.getByRole('progressbar', { name: 'Tiempo que queda' });
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(bar).toHaveAttribute('aria-valuetext', '15 s');

    rerender(<CountdownBar seconds={20} paused onTimeout={onTimeout} />);
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(bar).toHaveAttribute('aria-valuetext', '15 s');
    expect(onTimeout).not.toHaveBeenCalled();

    rerender(<CountdownBar seconds={20} paused={false} onTimeout={onTimeout} />);
    await act(() => vi.advanceTimersByTimeAsync(14_000));
    expect(onTimeout).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});
