// Tests what a question says once answered: right or wrong with the right letter, known or to review, and the time
// run out.
import { describe, expect, it } from 'vitest';
import type { QuizQuestion } from '@qv/schema';
import { verdictOf } from '../verdict';

const CHOICE: QuizQuestion = {
  id: 'c1',
  kind: 'choice',
  prompt: '¿Cuál?',
  options: ['Uno', 'Dos', 'Tres'],
  correct: 2,
  figures: [],
  figureBeside: false,
  fixedOrder: false,
};

const SHORT: QuizQuestion = {
  id: 's1',
  kind: 'short',
  prompt: '¿Qué?',
  answer: 'Esto',
  figures: [],
  figureBeside: false,
};

describe('verdictOf', () => {
  it('nothing before answering', () => {
    expect(verdictOf(CHOICE, null, [0, 1, 2])).toBeNull();
  });

  it('a question of alternatives: right, or wrong with the letter of the right one as shown', () => {
    expect(verdictOf(CHOICE, { correct: true }, [0, 1, 2])).toEqual({
      good: true,
      text: 'Correcta',
    });
    expect(verdictOf(CHOICE, { correct: false }, [2, 0, 1])).toEqual({
      good: false,
      text: 'Incorrecta. La correcta es la A',
    });
  });

  it('a short answer: known or to review', () => {
    expect(verdictOf(SHORT, { correct: true }, [])).toEqual({ good: true, text: 'La sabías' });
    expect(verdictOf(SHORT, { correct: false }, [])).toEqual({
      good: false,
      text: 'Para repasar',
    });
  });

  it('the time run out: wrong, with the right letter only when there are alternatives', () => {
    expect(verdictOf(CHOICE, { correct: false, timedOut: true }, [0, 2, 1])).toEqual({
      good: false,
      text: 'Sin responder: se acabó el tiempo. La correcta es la B',
    });
    expect(verdictOf(SHORT, { correct: false, timedOut: true }, [])).toEqual({
      good: false,
      text: 'Sin responder: se acabó el tiempo',
    });
  });
});
