// A card of a final review's round and its two answers, which change no date.
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApi } from '../../../shared/hooks/useApi';
import { button } from '../../../shared/ui/styles';
import { useDarkMode } from '../../../shared/hooks/useDarkMode';
import { answerRound, dropCurrent, revealCard } from '@qv/study';
import type { Round } from '@qv/study';
import { prefetchCards } from '../api/prefetchCards';
import { useReviewShortcuts } from '../hooks/useReviewShortcuts';
import type { CardRef } from '../../progress/api/repository';
import { AnswerRow } from './AnswerRow';
import { ANSWER_BUTTON, RATINGS } from './ratings';
import { StudyCard } from './StudyCard';
import { reviewScreenStrings } from './strings/ReviewScreen.strings';

export function ReviewScreen({
  round,
  current,
  onChange,
  onAnswer,
}: {
  round: Round;
  current: CardRef;
  onChange: (next: Round) => void;
  onAnswer: (deckId: string) => void;
}) {
  const night = useDarkMode();
  const api = useApi();
  const client = useQueryClient();
  const { revealed } = round;

  useEffect(() => {
    prefetchCards(client, api, round.queue.slice(1, 4));
  }, [api, client, round.queue]);

  useReviewShortcuts(round, current, onChange, onAnswer);

  const again = RATINGS.find((r) => r.rating === 1)!;
  const good = RATINGS.find((r) => r.rating === 3)!;
  const answer = (which: 'again' | 'good', info: typeof again) => (
    <button
      type="button"
      onClick={(e) => {
        onAnswer(current.deckId);
        onChange(answerRound(round, which));
        e.currentTarget.blur();
      }}
      className={`${ANSWER_BUTTON} h-[3.25rem] px-1 py-1.5`}
      title={
        which === 'again'
          ? reviewScreenStrings.againTitle(info.label)
          : reviewScreenStrings.goodTitle(info.label)
      }
    >
      <span className={`font-semibold ${info.className}`}>{info.label}</span>
    </button>
  );
  return (
    <>
      <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-border">
        <StudyCard
          entry={current}
          revealed={revealed}
          night={night}
          onMissing={() => onChange(dropCurrent(round))}
        />
      </div>
      <div className="py-2" aria-label={reviewScreenStrings.answer} role="group">
        {revealed ? (
          <AnswerRow columns="grid-cols-2">
            {answer('again', again)}
            {answer('good', good)}
          </AnswerRow>
        ) : (
          <div className="mx-auto flex max-w-2xl">
            <button
              type="button"
              onClick={(e) => {
                onChange(revealCard(round));
                e.currentTarget.blur();
              }}
              className={`${button.base} ${button.primary} h-[3.25rem] w-full py-2 text-base`}
              title={reviewScreenStrings.showAnswerTitle}
            >
              {reviewScreenStrings.showAnswer}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
