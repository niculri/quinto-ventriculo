// What an upload may bring, and how a package is split into pieces.
import { expect, it } from 'vitest';
import {
  PieceHistoryQuery,
  PieceUpload,
  PublicationRequest,
  courseDocuments,
  pieceId,
} from '../pieces';
import { apiPaths } from '../routes';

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

it('checks that a deck brings each note once, with the cards it has there', () => {
  const card = { ord: 0, deckId: '2', frontHtml: '', backHtml: '', sortField: '' };
  const index = {
    ...{ fields: [], sortField: '', kind: 'basic', topic: '', front: '', back: '' },
    ...{ thumb: null, labels: 0, origin: [] },
  };
  const note = (guid: string, cards: object[]) => ({
    ...{ guid, noteTypeId: '1', fields: {}, tags: [], code: null, version: null },
    ...{ createdAt: null, cards, index },
  });
  const own = {
    ...{ id: '2', name: 'M', description: '', parentId: null, semester: 2, preset: 'Default' },
    ...{ courseId: 'fisica', assessmentId: 'fisica/c1', position: 1 },
  };
  const deck = (...notes: object[]) => ({
    ...{ kind: 'deck', schemaVersion: 1, by: 'a' },
    document: {
      ...{ id: '2', title: 'M', courseId: 'fisica', assessmentId: 'fisica/c1', position: 1 },
      ...{ gymkana: null, decks: [own], notes },
    },
  });
  expect(said(deck(note('a', [card])))).toBeUndefined();
  expect(said(deck(note('a', [card]), note('a', [card])))).toEqual([['document', 'nota repetida']]);
  expect(said(deck(note('a', [{ ...card, deckId: '3' }])))).toEqual([
    ['document', 'tarjeta de otro mazo'],
  ]);
  expect(said(deck(note('a', [])))).toEqual([['document.notes.0', 'nota sin tarjetas']]);
});

it('asks for the history only by what was chosen', () => {
  const before = '2026-11-20T12:00:00.123456Z p000000000001note:A';
  expect(PieceHistoryQuery.parse({ before })).toEqual({ before });
  expect(apiPaths.pieceHistory({ kind: 'note', q: undefined })).toBe(
    '/api/admin/publications?kind=note',
  );
  expect(apiPaths.pieceHistory({})).toBe('/api/admin/publications');
});
