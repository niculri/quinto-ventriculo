// An invented test section with questions that go together: a pair that shares one figure and a trio across two
// weeks, among questions that go alone.
import type { QuizQuestion, QuizSectionDetail } from '@qv/schema';

const FIGURE = { kind: 'svg' as const, svg: '<svg viewBox="0 0 10 10"></svg>' };

type Over = Pick<Partial<QuizQuestion>, 'set' | 'figures' | 'figureBeside'>;

const question = (id: string, unit: string, over: Over = {}): QuizQuestion => ({
  id,
  kind: 'choice',
  prompt: `¿Pregunta ${id}?`,
  options: ['Sí', 'No'],
  correct: 0,
  unit,
  figures: [],
  figureBeside: false,
  fixedOrder: false,
  ...over,
});

export const SETS_DETAIL: QuizSectionDetail = {
  quizId: 'test-de-conjuntos',
  sectionId: 'certamenes',
  groups: [
    {
      id: 'g1',
      name: 'Grupo 1',
      questions: [
        question('x1', 's01'),
        question('p1', 's01', { set: 'par', figures: [FIGURE], figureBeside: true }),
        question('p2', 's01', { set: 'par' }),
        question('x2', 's02'),
      ],
    },
    {
      id: 'g2',
      name: 'Grupo 2',
      questions: [
        question('t1', 's01', { set: 'trio' }),
        question('t2', 's02', { set: 'trio' }),
        question('t3', 's02', { set: 'trio' }),
        question('y1', 's02'),
      ],
    },
  ],
};
