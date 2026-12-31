// The keys of a question on screen (`model/keys.ts`) plus F for fullscreen, on the window, while no popup is open.
import { useEffect } from 'react';
import type { Round } from '@qv/quiz';
import type { OpenImage } from '../../../shared/ui/ImageViewer';
import { keyAction } from '../model/keys';
import type { QuizKeyAction } from '../model/keys';
import type { QuestionEntry } from '../model/entries';
import type { RoundActions } from '../model/roundActions';

export function useQuizShortcuts(o: {
  zoom: OpenImage | null;
  confirming: string | null;
  reporting: QuestionEntry | null;
  screen: Round['screen'];
  round: Round | null;
  current: QuestionEntry | null | undefined;
  revealed: boolean;
  reveal: () => void;
  actions: RoundActions;
  onToggleFullscreen: () => void;
}) {
  const {
    zoom,
    confirming,
    reporting,
    screen,
    round,
    current,
    revealed,
    reveal,
    actions,
    onToggleFullscreen,
  } = o;
  useEffect(() => {
    const run = (a: QuizKeyAction) => {
      if (a.kind === 'skip') actions.skip();
      else if (a.kind === 'next') actions.next();
      else if (a.kind === 'reveal') reveal();
      else if (a.kind === 'answer') actions.answer(a.original);
      else if (a.kind === 'selfAssess') actions.selfAssess(a.knewIt);
      else if (a.kind === 'toggle') actions.toggleCriterion(a.criterion);
      else if (a.kind === 'confirm') actions.answerEssay();
    };
    const onKey = (e: KeyboardEvent) => {
      if (zoom || confirming || reporting || screen !== 'question' || !round || !current) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // A switch (a criterion of an essay) is not a field: the keys go on working with one focused.
      const field = 'textarea, select, input:not([type="checkbox"])';
      if (e.target instanceof HTMLElement && e.target.closest(field)) return;
      if (e.key.toLowerCase() === 'f') {
        if (!e.repeat) onToggleFullscreen();
        e.preventDefault();
        return;
      }
      const a = keyAction(
        { key: e.key, onButton: e.target instanceof HTMLButtonElement },
        { round, question: current.question, revealed, skippable: actions.skippable },
      );
      if (!a) return;
      run(a);
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    actions,
    confirming,
    current,
    onToggleFullscreen,
    reporting,
    reveal,
    revealed,
    round,
    screen,
    zoom,
  ]);
}
