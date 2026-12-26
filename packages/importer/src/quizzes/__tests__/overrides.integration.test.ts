// Tests what a test's manifest entry adds to its questions: their explanation and their unit, and what stops it.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ASSESSMENT, recordingProcessor } from '../../test/quizFixtures';
import { convertQuiz } from '../convert';
import type { QuizEntry } from '../entry';

let root: string;
const UNITS = [
  { id: 's09', title: 'S09 - Cuello' },
  { id: 's10', title: 'S10 - Hombro' },
  { id: 's11', title: 'S11 - Codo' },
];
const base = { slug: 'semanas', position: 1, folder: 'Test - Semanas' };
const all = {
  a1: { unit: 's10' },
  a2: { unit: 's09' },
  b1: { unit: 's10' },
  b2: { unit: 's10' },
};

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'qv-units-'));
  const t = join(root, 'Test - Semanas');
  await mkdir(join(t, 'a'), { recursive: true });
  await mkdir(join(t, 'b'), { recursive: true });
  await writeFile(
    join(t, 'test.json'),
    JSON.stringify({
      titulo: 'Semanas',
      secciones: [
        { id: 'pautas', nombre: 'Pautas', carpeta: 'a' },
        { id: 'nuevas', nombre: 'Nuevas', carpeta: 'b' },
      ],
    }),
  );
  const q = (id: string) => ({ id, q: `¿${id}?`, o: ['1', '2'], ok: 'A' });
  await writeFile(join(t, 'a', '01.json'), JSON.stringify({ preguntas: [q('a1'), q('a2')] }));
  await writeFile(join(t, 'b', '01.json'), JSON.stringify({ preguntas: [q('b1'), q('b2')] }));
});

afterAll(() => rm(root, { recursive: true, force: true }));

const convert = (extra: Partial<QuizEntry>) =>
  convertQuiz({ ...base, ...extra }, ASSESSMENT, root, recordingProcessor().process);

describe('the units of a test’s questions', () => {
  it('each question takes its unit; each section lists those of its questions, in the manifest’s order', async () => {
    const r = await convert({ units: UNITS.slice(0, 2), questions: all });
    const [pautas, nuevas] = r.quiz.sections;
    expect(pautas!.units).toEqual([UNITS[0], UNITS[1]]);
    expect(nuevas!.units).toEqual([UNITS[1]]);
    expect(pautas!.groups[0]!.questions.map((q) => q.unit)).toEqual(['s10', 's09']);
  });

  it('a question can take both its explanation and its unit', async () => {
    const r = await convert({
      units: UNITS.slice(0, 2),
      questions: { ...all, a1: { unit: 's10', explanation: 'Otra **idea**.' } },
    });
    expect(r.quiz.sections[0]!.groups[0]!.questions[0]).toMatchObject({
      unit: 's10',
      explanation: 'Otra <b>idea</b>.',
    });
  });

  it('without units nothing changes', async () => {
    const r = await convert({});
    expect(r.quiz.sections.map((s) => s.units)).toEqual([undefined, undefined]);
    expect(JSON.stringify(r.quiz)).not.toContain('"unit"');
  });

  it('stops on a question without a unit, an unknown unit, a unit with no questions or one given twice', async () => {
    await expect(
      convert({
        units: UNITS.slice(0, 2),
        questions: { a1: { unit: 's10' }, a2: { unit: 's09' } },
      }),
    ).rejects.toThrow(/2 pregunta\(s\) sin unidad \(b1, b2\)/);
    await expect(convert({ units: UNITS.slice(0, 2), questions: {} })).rejects.toThrow(
      /4 pregunta\(s\) sin unidad \(a1, a2, b1…\)/,
    );
    await expect(
      convert({ units: UNITS.slice(0, 2), questions: { ...all, b1: { unit: 's12' } } }),
    ).rejects.toThrow(/la pregunta «b1» es de la unidad «s12», que «units» no tiene/);
    await expect(convert({ units: UNITS, questions: all })).rejects.toThrow(
      /la unidad «s11» no tiene preguntas/,
    );
    await expect(
      convert({ units: [...UNITS.slice(0, 2), UNITS[0]!], questions: all }),
    ).rejects.toThrow(/la unidad «s09» está dos veces/);
    await expect(convert({ questions: all })).rejects.toThrow(
      /tiene «unit», pero el test no declara «units»/,
    );
    await expect(
      convert({ units: UNITS.slice(0, 2), questions: { ...all, otra: { unit: 's09' } } }),
    ).rejects.toThrow(/pregunta «otra», que el test no tiene/);
  });
});
