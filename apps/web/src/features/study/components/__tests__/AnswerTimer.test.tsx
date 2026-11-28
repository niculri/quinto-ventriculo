// The card's timer: it counts the seconds from when the card was shown up to the preset's maximum, stops when the
// answer is shown and starts again with the next card.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswerTimer } from '../AnswerTimer';

const START = Date.parse('2026-11-10T12:00:00-03:00');
const timer = () => screen.getByRole('timer', { name: 'Tiempo en esta tarjeta' });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => vi.useRealTimers());

describe('AnswerTimer', () => {
  it('counts up, stops at the answer and starts again with the next card', () => {
    const { rerender } = render(<AnswerTimer shownAt={START} capSecs={120} revealed={false} />);
    expect(timer()).toHaveTextContent('0:00');
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(timer()).toHaveTextContent('0:03');
    act(() => {
      vi.advanceTimersByTime(62_000);
    });
    expect(timer()).toHaveTextContent('1:05');

    rerender(<AnswerTimer shownAt={START} capSecs={120} revealed />);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(timer()).toHaveTextContent('1:05');

    rerender(<AnswerTimer shownAt={Date.now()} capSecs={120} revealed={false} />);
    expect(timer()).toHaveTextContent('0:00');
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(timer()).toHaveTextContent('0:02');
  });

  it('stops at the maximum answer time, in red', () => {
    render(<AnswerTimer shownAt={START} capSecs={60} revealed={false} />);
    act(() => {
      vi.advanceTimersByTime(59_000);
    });
    expect(timer()).toHaveTextContent('0:59');
    expect(timer()).not.toHaveClass('text-state-learn');
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(timer()).toHaveTextContent('1:00');
    expect(timer()).toHaveClass('text-state-learn');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is not live: a screen reader is not told each second', () => {
    render(<AnswerTimer shownAt={START} capSecs={120} revealed={false} />);
    expect(timer()).not.toHaveAttribute('aria-live');
  });
});
