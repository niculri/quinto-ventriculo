// Tests the rules of the questions that go together («conjunto»): where their questions are in the test's files, and
// that a set has one week and one kind once converted.
import type { ImportedQuiz, QuizQuestion } from '@qv/schema';
import { describe, expect, it } from 'vitest';
import { recordingProcessor } from '../../test/quizFixtures';
import { failOnSplitSets, setErrors } from '../sets';

const file = (name: string, sets: (string | undefined)[], section: string | null = null) => ({
  file: name,
  section,
  data: { preguntas: sets.map((conjunto) => ({ q: 'x', ...(conjunto ? { conjunto } : {}) })) },
});

describe('where the questions of a set are', () => {
  it('one after another in one file, two or more: no problem', () => {
    expect(setErrors([file('a.json', [undefined, 'p', 'p', undefined, 't', 't', 't'])])).toEqual(
      [],
    );
  });

  it('apart in their file, alone, or in two files of one section', () => {
    expect(
      setErrors([
        file('a.json', ['p', undefined, 'p', 'solo']),
        file('b.json', ['q', 'q']),
        file('c.json', ['q', 'q']),
      ]),
    ).toEqual([
      'a.json #3: las preguntas del conjunto «p» van seguidas',
      'a.json: el conjunto «solo» tiene una sola pregunta',
      'el conjunto «q» está en b.json y en c.json: sus preguntas van en un mismo archivo',
    ]);
  });

  it('each section names its own sets, and a file without a list of questions has none', () => {
    expect(
      setErrors([
        file('a/01.json', ['p', 'p'], 'a'),
        file('b/01.json', ['p', 'p'], 'b'),
        { file: 'c.json', section: 'c', data: null },
      ]),
    ).toEqual([]);
  });
});

const question = (id: string, over: Partial<{ set: string; unit: string }> = {}): QuizQuestion => ({
  id,
  kind: 'choice',
  prompt: 'x',
  options: ['a', 'b'],
  correct: 0,
  figures: [],
  figureBeside: false,
  fixedOrder: false,
  ...over,
});
const essay = (id: string, set: string): QuizQuestion => ({
  id,
  kind: 'essay',
  prompt: 'x',
  points: 1,
  answer: 'y',
  criteria: [{ id: 'c', text: 'z', points: 1 }],
  figures: [],
  figureBeside: false,
  set,
});
const sectionsOf = (...lists: QuizQuestion[][]): ImportedQuiz['sections'] =>
  lists.map((questions, i) => ({
    id: `s${String(i)}`,
    name: 'S',
    description: '',
    groupsTitle: 'G',
    questionCount: questions.length,
    hasChoices: true,
    groups: [{ id: 'g', name: 'G', questions }],
  }));
const state = {
  slug: 'prueba',
  folder: '/tmp',
  processImage: recordingProcessor().process,
  media: new Map(),
  warnings: [],
  images: new Map(),
  positional: [],
  changes: false,
};

describe('a converted set', () => {
  it('of one week and one kind, in any section: no problem', () => {
    const pair = [question('a', { set: 'p', unit: 's1' }), question('b', { set: 'p', unit: 's1' })];
    const other = [
      question('c', { set: 'p', unit: 's2' }),
      question('d', { set: 'p', unit: 's2' }),
    ];
    expect(() => {
      failOnSplitSets(state, sectionsOf([question('x'), ...pair], other));
    }).not.toThrow();
  });

  it('of two weeks, or with essays and other questions, stops the import', () => {
    const weeks = [question('a', { set: 'p', unit: 's1' }), question('b', { set: 'p' })];
    expect(() => {
      failOnSplitSets(state, sectionsOf(weeks));
    }).toThrow('prueba: las preguntas del conjunto «p» son de semanas distintas (s1 y sin semana)');
    expect(() => {
      failOnSplitSets(state, sectionsOf([question('a', { set: 'p' }), essay('b', 'p')]));
    }).toThrow(/son de desarrollo y de otro tipo/);
    expect(() => {
      failOnSplitSets(
        state,
        sectionsOf([question('a', { set: 'p' }), question('b', { set: 'p', unit: 's1' })]),
      );
    }).toThrow(/sin semana y s1/);
  });
});
