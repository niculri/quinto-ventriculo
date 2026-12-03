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

  it('an essay: its points of its worth and the share, right from 60 %, with a comma for decimals', () => {
    const essay: QuizQuestion = {
      id: 'e',
      kind: 'essay',
      prompt: 'p',
      points: 1.5,
      answer: 'a',
      criteria: [{ id: 'a', text: 'x', points: 1.5 }],
      figures: [],
      figureBeside: false,
    };
    expect(verdictOf(essay, { correct: true, score: 1.1 }, [])).toEqual({
      good: true,
      text: 'Sacaste 1,1 de 1,5 (73 %)',
    });
    expect(verdictOf(essay, { correct: false, score: 0.35 }, [])).toEqual({
      good: false,
      text: 'Sacaste 0,35 de 1,5 (23 %)',
    });
    expect(verdictOf(essay, { correct: false }, [])!.text).toBe('Sacaste 0 de 1,5 (0 %)');
  });
});
