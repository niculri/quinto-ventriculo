// The focus on a question: «Siguiente» once answered; with the focus lost («Siguiente» disabled again), the new
// question's text; and on «Mostrar respuesta» or «Ver pauta», the answer they show, so a screen reader reads it.
import { useEffect, useRef } from 'react';
import type { Round } from '@qv/quiz';

/** Focus for screen readers on text that is not a control: the question's or the answer's. */
function focusText(text: HTMLElement | null | undefined) {
  if (!text) return;
  text.tabIndex = -1;
  text.focus({ preventScroll: true });
}

export function useQuestionFocus(round: Round, done: boolean, revealed: boolean) {
  const nextRef = useRef<HTMLButtonElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (done) nextRef.current?.focus({ preventScroll: true });
  }, [done, round.index]);
  const queued = round.queue[round.index];
  useEffect(() => {
    if (done) return;
    const active = document.activeElement;
    const lost = !active || active === document.body || (active as HTMLButtonElement).disabled;
    if (!lost) return;
    focusText(sectionRef.current?.querySelector<HTMLElement>('.enun, .preg'));
  }, [done, round.index, queued]);

  // Only when the answer is asked for here: not on coming back to a question that had it shown, nor on reloading.
  const position = `${round.id}/${round.index}`;
  const shownRef = useRef({ position, revealed });
  useEffect(() => {
    const before = shownRef.current;
    shownRef.current = { position, revealed };
    if (revealed && !before.revealed && before.position === position) {
      focusText(sectionRef.current?.querySelector<HTMLElement>('.resp'));
    }
  }, [position, revealed]);

  return { nextRef, sectionRef };
}
