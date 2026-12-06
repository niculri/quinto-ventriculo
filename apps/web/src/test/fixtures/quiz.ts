// The test quiz: two sections (original and new questions) with their groups and questions.
import type { QuizDetail, QuizSectionDetail } from '@qv/schema';
import { CATALOG } from './catalog';

const colors = (c: string) =>
  Object.fromEntries(['ac', 'ac-b', 'ac2', 'ac2-b', 'on-ac', 'g1', 'g2', 'g3'].map((k) => [k, c]));

export const QUIZ: QuizDetail = {
  ...CATALOG.semesters[1]!.courses[0]!.assessments[0]!.quizzes[0]!,
  kicker: 'Certamen 2 · Biología celular',
  heading: 'Practica para el <b>Certamen 2</b>',
  footer: 'Pie del test',
  theme: { light: colors('#1F6F75'), dark: colors('#6CC3C8') } as QuizDetail['theme'],
  sections: [
    {
      id: 'pautas',
      name: 'Pautas de años pasados',
      label: 'Pauta original',
      description: 'Las 3 preguntas de alternativas.',
      notice: 'Aviso de las pautas',
      groupsTitle: 'Qué temas practicar',
      questionCount: 3,
      hasChoices: true,
      groups: [
        { id: '01', name: 'Transcripción', topic: 'Clases 8 y 9', questionCount: 2 },
        { id: '02', name: 'Núcleo', questionCount: 1 },
      ],
    },
    {
      id: 'nuevas',
      name: 'Preguntas nuevas',
      label: 'Pregunta nueva',
      description: 'Una pregunta nueva.',
      groupsTitle: 'Qué clases practicar',
      listing: {
        title: 'Materia que no salía',
        items: ['Tema suelto', { title: 'Clase 8', items: ['Hebra molde'] }],
      },
      questionCount: 1,
      hasChoices: false,
      groups: [{ id: '01', name: 'Clase 8', questionCount: 1 }],
    },
  ],
};

export const QUIZ_SECTIONS: Record<string, QuizSectionDetail> = {
  pautas: {
    quizId: QUIZ.id,
    sectionId: 'pautas',
    groups: [
      {
        id: '01',
        name: 'Transcripción',
        topic: 'Clases 8 y 9',
        questions: [
          {
            id: 'D-p01-03',
            kind: 'choice',
            context: 'Un gel de RT-PCR.',
            prompt: '¿Qué muestra el gel?',
            options: ['Splicing alternativo', 'Nada', 'Otra cosa'],
            correct: 0,
            optionExplanations: [
              '<b>Verdadera.</b> Dos tamaños.',
              '<b>Falsa.</b> Hay bandas.',
              '<b>Falsa.</b> No.',
            ],
            explanation: 'La idea clave.',
            origin: 'Certamen 2021',
            figures: [
              {
                kind: 'svg',
                svg: '<svg viewBox="0 0 10 10" role="img" aria-label="Gel"><rect width="10" height="10" fill="var(--ink)"/></svg>',
                caption: 'Imagen recreada a partir de la original.',
              },
            ],
            figureBeside: true,
            fixedOrder: false,
          },
          {
            id: 'D-p02-04',
            kind: 'choice',
            prompt: '¿Dónde se une TBP?',
            options: ['A la caja TATA', 'Al ribosoma'],
            correct: 0,
            table: {
              rows: [
                [
                  { html: 'Hormona', header: true },
                  { html: '1 min', header: false, highlight: true },
                ],
              ],
            },
            figures: [],
            figureBeside: false,
            fixedOrder: false,
          },
        ],
      },
      {
        id: '02',
        name: 'Núcleo',
        questions: [
          {
            id: 'A-p04-36',
            kind: 'choice',
            prompt: '¿Qué es la lámina?',
            options: ['Filamentos intermedios', 'Microtúbulos'],
            correct: 0,
            figures: [
              {
                kind: 'image',
                media: 'tests/x.webp',
                src: '/api/media/tests/x.webp',
                width: 40,
                height: 20,
                alt: 'Micrografía',
              },
            ],
            figureBeside: false,
            fixedOrder: false,
          },
        ],
      },
    ],
  },
  nuevas: {
    quizId: QUIZ.id,
    sectionId: 'nuevas',
    groups: [
      {
        id: '01',
        name: 'Clase 8',
        questions: [
          {
            id: 'N01-01',
            kind: 'short',
            prompt: '¿Qué hebra se copia?',
            answer: 'La molde',
            figures: [],
            figureBeside: false,
          },
        ],
      },
    ],
  },
};

/** A tab with one question with alternatives and two essays (one by parts), to try them alone or mixed. */
export const ESSAY_SECTION: QuizDetail['sections'][number] = {
  id: 'desarrollo',
  name: 'Desarrollo',
  description: 'Una de alternativas y dos de desarrollo.',
  groupsTitle: 'Qué temas practicar',
  questionCount: 3,
  hasChoices: true,
  groups: [
    { id: '01', name: 'Membranas', questionCount: 2 },
    { id: '02', name: 'Energía', questionCount: 1 },
  ],
};

export const ESSAY_DETAIL: QuizSectionDetail = {
  quizId: QUIZ.id,
  sectionId: 'desarrollo',
  groups: [
    {
      id: '01',
      name: 'Membranas',
      questions: [
        {
          id: 'E-01',
          kind: 'essay',
          prompt: 'Explica qué hace una bomba de iones y propón cómo medir su efecto.',
          points: 1.5,
          answer: 'Usa energía para mover iones contra su gradiente…',
          explanation: 'Idea clave: transporte activo.',
          criteria: [
            { id: 'a-def', part: 'a', text: 'Dice que gasta <b>energía</b>', points: 0.1 },
            { id: 'a-grad', part: 'a', text: 'Dice que va contra el gradiente', points: 0.3 },
            { id: 'b-1', part: 'b', text: 'Propone una medición', points: 0.35 },
            { id: 'b-2', part: 'b', text: 'Propone un control', points: 0.35 },
            { id: 'b-3', part: 'b', text: 'Explica qué esperaría', points: 0.4 },
          ],
          figures: [],
          figureBeside: false,
        },
        {
          id: 'C-01',
          kind: 'choice',
          prompt: '¿Qué atraviesa mejor una bicapa?',
          options: ['Un gas pequeño', 'Un ion'],
          correct: 0,
          figures: [],
          figureBeside: false,
          fixedOrder: false,
        },
      ],
    },
    {
      id: '02',
      name: 'Energía',
      questions: [
        {
          id: 'E-02',
          kind: 'essay',
          prompt: 'Explica para qué sirve el ATP.',
          points: 1,
          answer: 'Guarda energía en sus enlaces…',
          criteria: [
            { id: 'uso', text: 'Dice para qué se usa', points: 0.5 },
            { id: 'enlace', text: 'Dice dónde guarda la energía', points: 0.5 },
          ],
          figures: [],
          figureBeside: false,
        },
      ],
    },
  ],
};
