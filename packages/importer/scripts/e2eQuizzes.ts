// Puts the synthetic practice tests (test/fixtures/quiz, and test/fixtures/quizWeeks with a week for each question)
// into the e2e content (apps/web/e2e/content) as the importer would. Run: `npx tsx packages/importer/scripts/e2eQuizzes.ts`.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { ContentBundle } from '@qv/schema';
import { hash } from '../src/bundle/hash';
import { processQuizImage } from '../src/media/images';
import { convertQuiz } from '../src/quizzes/convert';

const REPO = resolve(import.meta.dirname, '../../..');
const CONTENT = join(REPO, 'apps/web/e2e/content');

const bundle = ContentBundle.parse(
  JSON.parse(await readFile(join(CONTENT, 'content.json'), 'utf8')),
);
const FIXTURES = join(REPO, 'packages/importer/test/fixtures');

function assessmentOf(id: string) {
  const a = bundle.assessments.find((x) => x.id === id);
  if (!a) throw new Error(`Falta la evaluación ${id} en el contenido de e2e.`);
  return a;
}

/** Each question of the weeks' test is of the week its id starts with («s01-a03» → s01). */
async function weekOfEach(folder: string) {
  const questions: Record<string, { unit: string }> = {};
  for (const file of (await readdir(folder)).sort()) {
    const group = JSON.parse(await readFile(join(folder, file), 'utf8')) as {
      preguntas: { nota: string }[];
    };
    for (const q of group.preguntas) {
      const id = /^\[([^\]]+)\]/.exec(q.nota)![1]!;
      questions[id] = { unit: id.slice(0, 3) };
    }
  }
  return questions;
}

const converted = [
  await convertQuiz(
    {
      id: 'biologia-celular-certamen-2-preguntas-de-practica',
      slug: 'preguntas-de-practica',
      title: 'Preguntas de práctica',
      kicker: null,
      heading: null,
      footer: null,
      position: 1,
      folder: 'quiz',
    },
    assessmentOf('biologia-celular/certamen-2'),
    FIXTURES,
    processQuizImage,
  ),
  await convertQuiz(
    {
      id: 'anatomia-2-certamen-2-certamenes-de-prueba',
      slug: 'certamenes-de-prueba',
      title: 'Certámenes de prueba',
      kicker: null,
      heading: null,
      footer: null,
      position: 1,
      folder: 'quizWeeks',
      units: [
        { id: 's01', title: 'S1 · Semana inventada' },
        { id: 's02', title: 'S2 · Otra semana inventada' },
      ],
      questions: await weekOfEach(join(FIXTURES, 'quizWeeks/certamenes')),
    },
    assessmentOf('anatomia-2/certamen-2'),
    FIXTURES,
    processQuizImage,
  ),
];
for (const r of converted) {
  if (r.warnings.length) throw new Error(r.warnings.join('\n'));
  for (const [key, img] of r.media) {
    const target = join(CONTENT, 'media', key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, await img.read());
  }
}
const output: ContentBundle = {
  ...bundle,
  quizzes: converted.map((r) => ({
    ...r.quiz,
    hash: hash(r.quiz),
    updatedAt: '2026-11-01T12:00:00.000Z',
  })),
};
await writeFile(join(CONTENT, 'content.json'), `${JSON.stringify(output, null, 2)}\n`);
console.log(
  `${converted.map((r) => r.quiz.questionCount).join(' + ')} preguntas, ${converted.reduce((t, r) => t + r.media.size, 0)} imágenes → ${CONTENT}`,
);
