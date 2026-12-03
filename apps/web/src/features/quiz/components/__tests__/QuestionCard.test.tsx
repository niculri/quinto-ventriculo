// Tests a question with a time and a week: the bar runs out, the question then says why it has no answer, and its
// week goes among its tags.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startRound, timeOut } from '@qv/quiz';
import { WEEKS_DETAIL, WEEKS_SECTION } from '../../../../test/fixtures/quizWeeks';
import { questionIndex } from '../../model/entries';
import { QuestionCard } from '../QuestionCard';

const ESSAY_ACTIONS = { onWrite: vi.fn(), onToggle: vi.fn(), onConfirm: vi.fn() };
const entries = questionIndex(WEEKS_DETAIL);
const entry = entries.get('a3')!;
const round = startRound([entry.info], {
  shuffle: false,
  shuffleOptions: false,
  seconds: 60,
  id: 'r',
});

function show(r: typeof round, onTimeout = vi.fn()) {
  render(
    <QuestionCard
      round={r}
      entry={entry}
      sectionIndex={0}
      units={WEEKS_SECTION.units}
      revealed={false}
      onReveal={() => undefined}
      onAnswer={() => undefined}
      onSelfAssess={() => undefined}
      onNext={() => undefined}
      onSkip={() => undefined}
      onTimeout={onTimeout}
      onZoom={() => undefined}
      essay={ESSAY_ACTIONS}
    />,
  );
  return onTimeout;
}

describe('a question with a time', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs out its time, and its week is one of its tags', async () => {
    const onTimeout = show(round);
    expect(screen.getByText('S10 · Hombro')).toHaveClass('tag');
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('once the time ran out: without an answer, the right one marked, and no bar', () => {
    show(timeOut(round, entry.info));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Sin responder: se acabó el tiempo. La correcta es la A',
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('button', { name: /Sí/ })).toHaveClass('buena');
    expect(screen.getByRole('button', { name: /No/ })).toHaveClass('tenue');
  });
});
