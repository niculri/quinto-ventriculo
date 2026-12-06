// Tests of an essay question in the skill's format: its rubric's rules, worded as the skill's validation, and how it is
// published.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ASSESSMENT, recordingProcessor } from '../../test/quizFixtures';
import { convertQuiz } from '../convert';
import { validateTest } from '../schema';

const RUBRIC = [
  { id: 'a-tipo', parte: 'a', c: 'Dice que es **poblacional**', pts: 0.1 },
  { id: 'a-fund', parte: 'a', c: 'Lo fundamenta', pts: 0.3 },
  { id: 'b-1', c: 'Propone una acción', pts: 0.35 },
];
const ESSAY = { q: 'Clasifica la medida.', pts: 0.75, pauta: RUBRIC, r: 'Una respuesta modelo.' };

const errorsOf = (question: Record<string, unknown>) =>
  validateTest(
    { titulo: 'T' },
    [{ data: { preguntas: [question] }, id: '01', file: 'preguntas/01.json', section: null }],
    '/tmp/test',
  ).errors;

describe('the rules of an essay', () => {
  it('a question with a rubric that adds up to its points has no errors', () => {
    expect(errorsOf(ESSAY)).toEqual([]);
  });

  it('says how much the criteria add up to when they do not match the question', () => {
    expect(errorsOf({ ...ESSAY, pts: 1 })).toEqual([
      'preguntas/01.json #1: los «pts» de la «pauta» suman 0.75 y la pregunta vale 1',
    ]);
  });

  it('a repeated id, a bad id, a long part, a criterion without text or points, and unknown fields', () => {
    const pauta = [
      { id: 'a', c: 'x', pts: 0.5 },
      { id: 'a', c: 'y', pts: 0.25 },
      { id: 'A b', parte: 'demasiado', c: ' ', pts: 0, raro: 1 },
      'texto',
    ];
    expect(errorsOf({ ...ESSAY, pauta })).toEqual([
      'preguntas/01.json #1: criterio 2 de la «pauta»: «id» repetido: a',
      'preguntas/01.json #1: criterio 3 de la «pauta»: campos desconocidos raro',
      'preguntas/01.json #1: criterio 3 de la «pauta»: «id» inválido (minúsculas, números y «-», hasta 32)',
      'preguntas/01.json #1: criterio 3 de la «pauta»: «parte» debe ser un texto corto (hasta 8 caracteres)',
      'preguntas/01.json #1: criterio 3 de la «pauta»: falta el texto del criterio («c»)',
      'preguntas/01.json #1: criterio 3 de la «pauta»: «pts» debe ser un número mayor que 0, con dos decimales como mucho',
      'preguntas/01.json #1: criterio 4 de la «pauta» no es un objeto',
    ]);
  });

  it('no alternatives, a key or their explanations; its points and its model answer are needed', () => {
    expect(errorsOf({ ...ESSAY, o: ['x', 'y'], ok: 'A', expo: ['a', 'b'], pts: 0.755 })).toEqual([
      'preguntas/01.json #1: una pregunta de desarrollo («pauta») no lleva «o»',
      'preguntas/01.json #1: una pregunta de desarrollo («pauta») no lleva «ok»',
      'preguntas/01.json #1: una pregunta de desarrollo («pauta») no lleva «expo»',
      'preguntas/01.json #1: falta el puntaje de la pregunta («pts»): un número mayor que 0, con dos decimales como mucho',
    ]);
    expect(errorsOf({ ...ESSAY, r: undefined })).toEqual([
      'preguntas/01.json #1: sin alternativas («o») hace falta la respuesta («r»)',
    ]);
  });

  it('from 1 to 20 criteria, and points only with a rubric', () => {
    const many = Array.from({ length: 21 }, (_, i) => ({ id: `c${i}`, c: 'x', pts: 1 }));
    for (const pauta of [[], many, 'x']) {
      expect(errorsOf({ ...ESSAY, pts: 21, pauta })).toEqual([
        'preguntas/01.json #1: «pauta» debe ser una lista de 1 a 20 criterios',
      ]);
    }
    expect(errorsOf({ q: 'x', r: 'y', pts: 1 })).toEqual([
      'preguntas/01.json #1: «pts» sin «pauta»: el puntaje es de una pregunta de desarrollo',
    ]);
  });
});

describe('an essay as it is published', () => {
  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'qv-essay-'));
    const t = join(root, 'Test - Desarrollo');
    await mkdir(join(t, 'preguntas'), { recursive: true });
    await writeFile(join(t, 'test.json'), JSON.stringify({ titulo: 'Desarrollo' }));
    await writeFile(
      join(t, 'preguntas', '01.json'),
      JSON.stringify({
        preguntas: [
          {
            id: 'd1',
            ...ESSAY,
            exp: 'Idea clave',
            pauta: [RUBRIC[0], { ...RUBRIC[1], parte: ' a ' }, RUBRIC[2]],
          },
        ],
      }),
    );
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  it('its worth, the criteria with their part and HTML text, the model answer, and the description of its section', async () => {
    const { quiz } = await convertQuiz(
      { slug: 'desarrollo', position: 1, folder: 'Test - Desarrollo' },
      ASSESSMENT,
      root,
      recordingProcessor().process,
    );
    const section = quiz.sections[0]!;
    expect(section.groups[0]!.questions[0]).toMatchObject({
      id: 'd1',
      kind: 'essay',
      points: 0.75,
      answer: 'Una respuesta modelo.',
      explanation: 'Idea clave',
      criteria: [
        { id: 'a-tipo', part: 'a', text: 'Dice que es <b>poblacional</b>', points: 0.1 },
        { id: 'a-fund', part: 'a', text: 'Lo fundamenta', points: 0.3 },
        { id: 'b-1', text: 'Propone una acción', points: 0.35 },
      ],
    });
    expect(section.hasChoices).toBe(false);
    expect(section.description).toBe(
      'Las <b>1 preguntas</b> de desarrollo. Escribe o piensa tu respuesta, pide la pauta, marca los ' +
        'criterios que cumpliste y ves tu puntaje. Cuenta como buena desde el 60 % del puntaje.',
    );
  });

  it('a section with essays and alternatives says what each kind does, as the skill’s page', async () => {
    const t = join(root, 'Test - Mixto');
    await mkdir(join(t, 'preguntas'), { recursive: true });
    await writeFile(join(t, 'test.json'), JSON.stringify({ titulo: 'Mixto' }));
    await writeFile(
      join(t, 'preguntas', '01.json'),
      JSON.stringify({
        preguntas: [
          { id: 'd1', ...ESSAY },
          { id: 'c1', q: '¿Cuál?', o: ['Una', 'Otra'], ok: 'A' },
        ],
      }),
    );
    const { quiz } = await convertQuiz(
      { slug: 'mixto', position: 1, folder: 'Test - Mixto' },
      ASSESSMENT,
      root,
      recordingProcessor().process,
    );
    expect(quiz.sections[0]!.description).toBe(
      'Las <b>2 preguntas</b>, con su texto textual. En las de alternativas te dice al instante si está ' +
        'bien o mal; en las de desarrollo pides la pauta, marcas los criterios que cumpliste y ves tu ' +
        'puntaje (buena desde el 60 %). Al terminar muestra cuántas buenas y cuántas malas.',
    );
  });
});
