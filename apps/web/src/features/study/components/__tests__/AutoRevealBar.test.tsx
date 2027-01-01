// Tests for the optional D9 auto-reveal countdown hook, popover, and bar in Anki/gymkana study.
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutoReveal } from '../../hooks/useAutoReveal';
import { AutoRevealBar } from '../AutoRevealBar';
import { AutoRevealPopover } from '../AutoRevealPopover';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useAutoReveal', () => {
  it('defaults to 0, persists valid options, removes storage on 0, and ignores invalid or failing storage', () => {
    const { result } = renderHook(() => useAutoReveal());
    expect(result.current.seconds).toBe(0);

    act(() => result.current.setSeconds(15));
    expect(result.current.seconds).toBe(15);
    expect(localStorage.getItem('qv:auto-reveal-seconds')).toBe('15');

    const { result: reloaded } = renderHook(() => useAutoReveal());
    expect(reloaded.current.seconds).toBe(15);

    act(() => reloaded.current.setSeconds(0));
    expect(localStorage.getItem('qv:auto-reveal-seconds')).toBeNull();

    localStorage.setItem('qv:auto-reveal-seconds', '999');
    expect(renderHook(() => useAutoReveal()).result.current.seconds).toBe(0);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result: blocked } = renderHook(() => useAutoReveal());
    expect(blocked.current.seconds).toBe(0);
    expect(() => act(() => blocked.current.setSeconds(20))).not.toThrow();
  });
});

describe('AutoRevealPopover', () => {
  it('opens, selects a duration, shows active badge, and closes on Escape or outside click', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<AutoRevealPopover seconds={0} onChange={onChange} />);

    const btn = screen.getByRole('button', { name: 'Temporizador automático' });
    await userEvent.click(btn);
    expect(screen.getByRole('dialog', { name: 'Mostrar respuesta sola' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '15 s' }));
    expect(onChange).toHaveBeenCalledWith(15);
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(<AutoRevealPopover seconds={15} onChange={onChange} />);
    const activeBtn = screen.getByRole('button', { name: 'Temporizador automático: 15 s' });
    await userEvent.click(activeBtn);
    await userEvent.keyboard('a');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();

    await userEvent.click(activeBtn);
    await userEvent.pointer({ keys: '[MouseLeft]', target: document.body });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('AutoRevealBar', () => {
  it('counts down, pauses when paused, and calls onExpire when time reaches zero', () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    const { rerender } = render(<AutoRevealBar seconds={5} paused={false} onExpire={onExpire} />);

    expect(screen.getByRole('timer', { name: 'Respuesta automática en 5 s' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByRole('timer', { name: 'Respuesta automática en 3 s' })).toBeInTheDocument();
    expect(onExpire).not.toHaveBeenCalled();

    rerender(<AutoRevealBar seconds={5} paused onExpire={onExpire} />);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onExpire).not.toHaveBeenCalled();

    rerender(<AutoRevealBar seconds={5} paused={false} onExpire={onExpire} />);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});
