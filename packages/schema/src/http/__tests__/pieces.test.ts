// What an upload may bring, and how a package is split into pieces.
import { expect, it } from 'vitest';
import { PieceUpload, PublicationRequest, courseDocuments, pieceId } from '../pieces';

const question = (id: string) => ({ id, kind: 'short', prompt: '<p>¿Qué es?</p>', answer: 'a' });
const TOKENS = ['ac', 'ac-b', 'ac2', 'ac2-b', 'on-ac', 'g1', 'g2', 'g3'];
const colors = Object.fromEntries(TOKENS.map((t) => [t, '#0f3d4c']));
const quiz = (...ids: string[]) => ({
  kind: 'quiz',
  schemaVersion: 1,
  by: 'a',
  document: {
    ...{ id: 'practica', slug: 'practica', courseId: 'fisica', assessmentId: 'fisica/c1' },
    ...{ title: 'Práctica', position: 1, kicker: '', heading: '', footer: '', hash: 'h' },
    ...{ media: [], questionCount: 2, sectionCount: 1, updatedAt: '2026-11-07T12:00:00.000Z' },
    theme: { light: colors, dark: colors },
    sections: [
      {
        ...{ id: 's', name: 'S', description: 'd', groupsTitle: 'Temas' },
        ...{ questionCount: 2, hasChoices: false },
        groups: [{ id: 'g', name: 'G', questions: ids.map(question) }],
      },
    ],
  },
});
const said = (piece: unknown) =>
  PieceUpload.safeParse(piece).error?.issues.map((i) => [i.path.join('.'), i.message]);

it('says that a test repeats a question', () => {
  expect(said(quiz('q1', 'q1'))).toEqual([['document', 'pregunta repetida']]);
  expect(said(quiz('q1', 'q2'))).toBeUndefined();
});

it('makes a piece of each course, with its assessments alone', () => {
  const course = (id: string, semester: number) => ({
    id,
    semester,
    name: id,
    emoji: 'x',
    position: 1,
  });
  const assessments = [{ id: 'fisica/c1', courseId: 'fisica', name: 'Certamen 1', position: 1 }];
  const [first, second] = courseDocuments({
    semesters: [{ number: 2, name: 'Segundo' }],
    courses: [course('fisica', 2), course('otro', 5)],
    assessments,
  });
  expect(first).toMatchObject({ semesterName: 'Segundo', assessments });
  expect(second).toMatchObject({ semesterName: '5° Semestre', assessments: [] });
  expect(pieceId({ kind: 'course', document: first! })).toBe('course:fisica');
  const upload = { kind: 'course', schemaVersion: 1, by: 'a', document: { ...first, id: 'otro' } };
  expect(said(upload)).toContainEqual(['document', 'evaluación de otro ramo']);
});

it('asks why something is withdrawn', () => {
  const items = [{ id: 'note:A', from: 1, to: null }];
  expect(PublicationRequest.safeParse({ items }).success).toBe(false);
  expect(PublicationRequest.safeParse({ items, reason: 'error' }).success).toBe(true);
});
