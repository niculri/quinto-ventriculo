// Tests of what each key does on a question of a test.
import { answerChoice, answerEssay, canSkip, skip, startRound } from '@qv/quiz';
import type { QuestionInfo } from '@qv/quiz';
import type { QuizQuestion } from '@qv/schema';
import { describe, expect, it } from 'vitest';
import { keyAction as keyActionOf } from '../keys';
import type { QuestionState } from '../keys';

const choice: QuizQuestion = {
  id: 'a',
  kind: 'choice',
  prompt: '¿Cuál?',
  options: ['Una', 'Otra', 'Ninguna'],
  correct: 0,
  figures: [],
  figureBeside: false,
  fixedOrder: false,
};
const short: QuizQuestion = {
  id: 'b',
  kind: 'short',
  prompt: '¿Y esta?',
  answer: 'Así',
  figures: [],
  figureBeside: false,
};
const infos: QuestionInfo[] = [{ id: 'a', options: 3, correct: 0, fixedOrder: false }, { id: 'b' }];
const round = () => startRound(infos, { shuffle: false, shuffleOptions: false });
const key = (k: string, onButton = false) => ({ key: k, onButton });
/** «Saltar» as the screen offers it in a test without sets. */
const keyAction = (press: ReturnType<typeof key>, state: Omit<QuestionState, 'skippable'>) =>
  keyActionOf(press, { skippable: canSkip(state.round), ...state });

describe('the keys of a question', () => {
  it('numbers answer in the order on screen, only up to the alternatives', () => {
    const r = { ...round(), orders: [[2, 0, 1]] };
    const state = { round: r, question: choice, revealed: false };
    expect(keyAction(key('1'), state)).toEqual({ kind: 'answer', original: 2 });
    expect(keyAction(key('3'), state)).toEqual({ kind: 'answer', original: 1 });
    expect(keyAction(key('4'), state)).toBeNull();
    expect(keyAction(key('7'), state)).toBeNull();
    expect(keyAction(key(' '), state)).toBeNull();
  });

  it('S skips while it can; Enter goes on once answered, and on any button belongs to that button', () => {
    const r = round();
    const state = { round: r, question: choice, revealed: false };
    expect(keyAction(key('s'), state)).toEqual({ kind: 'skip' });
    expect(keyAction(key('S'), state)).toEqual({ kind: 'skip' });
    expect(keyAction(key('Enter'), state)).toEqual({ kind: 'none' });
    expect(keyAction(key('Enter', true), state)).toBeNull();
    const answered = answerChoice(r, infos[0]!, 0);
    const done = { round: answered, question: choice, revealed: false };
    expect(keyAction(key('Enter'), done)).toEqual({ kind: 'next' });
    expect(keyAction(key('Enter', true), done)).toBeNull();
    expect(keyAction(key('2'), done)).toBeNull();
    expect(keyAction(key('s'), done)).toBeNull();
  });

  it('S does nothing when «Saltar» is not offered (halfway through a set)', () => {
    const state = { round: round(), question: choice, revealed: false, skippable: false };
    expect(keyActionOf(key('s'), state)).toBeNull();
  });

  it('a short answer: Space or Enter show it, then 1 or 2 say whether it was known', () => {
    const r = skip(round());
    const hidden = { round: r, question: short, revealed: false };
    expect(keyAction(key(' '), hidden)).toEqual({ kind: 'reveal' });
    expect(keyAction(key('Enter'), hidden)).toEqual({ kind: 'reveal' });
    expect(keyAction(key('1'), hidden)).toBeNull();
    const shown = { ...hidden, revealed: true };
    expect(keyAction(key(' '), shown)).toBeNull();
    expect(keyAction(key('Enter'), shown)).toEqual({ kind: 'none' });
    expect(keyAction(key('1'), shown)).toEqual({ kind: 'selfAssess', knewIt: true });
    expect(keyAction(key('2'), shown)).toEqual({ kind: 'selfAssess', knewIt: false });
    expect(keyAction(key('3'), shown)).toBeNull();
  });

  it('an essay: Space or Enter show the rubric, 1–9 mark its criteria as shown, Enter confirms, then goes on', () => {
    const essay: QuizQuestion = {
      id: 'e',
      kind: 'essay',
      prompt: 'Explica.',
      points: 1,
      answer: 'Así.',
      figures: [],
      figureBeside: false,
      criteria: [
        { id: 'a1', part: 'a', text: 'x', points: 0.25 },
        { id: 'b1', part: 'b', text: 'y', points: 0.25 },
        { id: 'a2', part: 'a', text: 'z', points: 0.5 },
      ],
    };
    const info: QuestionInfo = { id: 'e', essay: { points: 1, criteria: [] } };
    const r = startRound([info], { shuffle: false, shuffleOptions: false });
    const hidden = { round: r, question: essay, revealed: false };
    expect(keyAction(key(' '), hidden)).toEqual({ kind: 'reveal' });
    expect(keyAction(key('Enter'), hidden)).toEqual({ kind: 'reveal' });
    expect(keyAction(key('1'), hidden)).toBeNull();
    const shown = { ...hidden, revealed: true };
    expect(keyAction(key(' '), shown)).toBeNull();
    // Part a goes together: its second criterion is the second on screen.
    expect(keyAction(key('2'), shown)).toEqual({ kind: 'toggle', criterion: 'a2' });
    expect(keyAction(key('3'), shown)).toEqual({ kind: 'toggle', criterion: 'b1' });
    expect(keyAction(key('4'), shown)).toBeNull();
    expect(keyAction(key('Enter'), shown)).toEqual({ kind: 'confirm' });
    expect(keyAction(key('Enter', true), shown)).toBeNull();
    const done = { ...shown, round: answerEssay(r, info, []) };
    expect(keyAction(key('Enter'), done)).toEqual({ kind: 'next' });
    expect(keyAction(key('1'), done)).toBeNull();
  });
});
