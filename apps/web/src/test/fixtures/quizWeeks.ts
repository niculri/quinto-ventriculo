// An invented test section whose questions have a week: two groups, three weeks, eight short choice questions.
import type { QuizQuestion, QuizSectionDetail, QuizSectionSummary } from '@qv/schema';

const question = (id: string, unit: string): QuizQuestion => ({
  id,
  kind: 'choice',
  prompt: `¿Pregunta ${id}?`,
  options: ['Sí', 'No'],
  correct: 0,
  unit,
  figures: [],
  figureBeside: false,
  fixedOrder: false,
});

export const WEEKS_DETAIL: QuizSectionDetail = {
  quizId: 'test-de-semanas',
  sectionId: 'certamenes',
  groups: [
    {
      id: 'c25',
      name: 'Certamen <b>2025</b>',
      topic: 'Pauta inventada',
      questions: [
        question('a1', 's09'),
        question('a2', 's09'),
        question('a3', 's10'),
        question('a4', 's11'),
      ],
    },
    {
      id: 'c24',
      name: 'Certamen 2024',
      questions: [
        question('b1', 's09'),
        question('b2', 's10'),
        question('b3', 's10'),
        question('b4', 's11'),
      ],
    },
  ],
};

export const WEEKS_SECTION: QuizSectionSummary = {
  id: 'certamenes',
  name: 'Certámenes',
  description: '',
  groupsTitle: 'Qué certámenes',
  units: [
    { id: 's09', title: 'S9 · Cuello' },
    { id: 's10', title: 'S10 · Hombro' },
    { id: 's11', title: 'S11 · Codo' },
  ],
  questionCount: 8,
  hasChoices: true,
  groups: [
    { id: 'c25', name: 'Certamen <b>2025</b>', topic: 'Pauta inventada', questionCount: 4 },
    { id: 'c24', name: 'Certamen 2024', questionCount: 4 },
  ],
};
