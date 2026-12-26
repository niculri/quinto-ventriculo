// What the panel says of each piece and of each change.
import { describe, expect, it } from 'vitest';
import type { PieceChange, VersionSummary, WaitingPiece } from '@qv/schema/http';
import { ApiRequestError } from '../../../../shared/lib/api';
import {
  changeName,
  changeText,
  dayOf,
  failureOf,
  groupPieces,
  looksTheSame,
  sidesOf,
  warningsOf,
} from '../pieces';

const summary = (o: Partial<VersionSummary> = {}): VersionSummary => ({
  ...{ whole: false, added: 0, changed: 0, removed: 0, answers: 0 },
  ...o,
});
const change = (o: Partial<PieceChange>): PieceChange => ({
  ...{ key: 'x', code: null, change: 'changed', before: null, after: null },
  ...o,
});
const words = (parts?: { op: string; text: string }[]) =>
  parts?.map((p) => (p.op === 'same' ? p.text : `[${p.text}]`)).join('');

describe('how a piece changes', () => {
  it.each([
    [
      'deck',
      summary({ added: 14, changed: 3, removed: 1 }),
      false,
      '14 tarjetas nuevas, 3 con cambios, 1 sale',
    ],
    ['quiz', summary({ added: 1, removed: 2 }), false, '1 pregunta nueva, 2 salen'],
    ['deck', summary({ added: 1200 }), true, 'Todo es nuevo: 1.200 tarjetas'],
    ['course', summary({ added: 2 }), true, 'Es nuevo'],
    ['deck', summary({ removed: 1200 }), false, '1.200 salen'],
    ['curriculum', summary({ changed: 2 }), false, 'Cambian sus datos generales'],
    ['note', summary({ whole: true }), false, 'Cambia el título, una figura o el formato'],
    ['quiz', summary({ whole: true }), false, 'Cambian sus datos generales'],
    [
      'deck',
      summary({ whole: true }),
      false,
      'Cambia el orden de las tarjetas o los datos del mazo',
    ],
    ['note', summary(), false, 'Igual a lo publicado'],
    ['note', null, false, 'Igual a lo publicado'],
  ] as const)('%s', (kind, sum, isNew, said) => {
    expect(changeText(kind, sum, isNew)).toBe(said);
  });

  it('warns of what to look at before publishing', () => {
    const piece = (o: object) =>
      ({
        kind: 'deck',
        warnings: [],
        withdrawnReason: null,
        summary: null,
        ...o,
      }) as unknown as WaitingPiece;
    expect(warningsOf(piece({}))).toEqual([]);
    const said = warningsOf(
      piece({
        summary: summary({ removed: 1, answers: 1 }),
        withdrawnReason: 'una figura',
        warnings: [{}],
      }),
    ).join('\n');
    expect(said).toContain('Se retiró: una figura');
    expect(said).toContain('Usa 1 imagen que se retiró');
    expect(said).toContain('El avance de las que salen se guarda');
    expect(said).toContain('En una cambia');
    expect(warningsOf(piece({ kind: 'quiz', summary: summary({ answers: 3 }) })).join()).toContain(
      'En 3 cambia',
    );
  });
});

it('groups them by where they belong, in the order they come', () => {
  const pieces = ['b', null, 'a', 'b'].map((courseId) => ({ courseId }) as WaitingPiece);
  const groups = groupPieces(pieces, (p) => p.courseId);
  expect(groups.map((g) => [g.name, g.pieces.length])).toEqual([
    ['b', 2],
    ['Para todo el sitio', 1],
    ['a', 1],
  ]);
});

it('names the day in Chile', () => {
  const now = new Date('2026-12-26T01:00:00Z');
  expect(dayOf('2026-12-25T15:00:00Z', now)).toBe('Hoy');
  expect(dayOf('2026-12-22T15:00:00Z', now)).toBe('Martes, 22 de diciembre');
});

it('says a refusal with the title of the piece, and what is not known when no answer came', () => {
  const pieces = [{ id: 'note:A', title: 'Fluidos' }];
  const refusal = new ApiRequestError(409, 'x', 'note:A necesita su ramo');
  expect(failureOf(refusal, pieces, 'quién sabe')).toBe('«Fluidos» necesita su ramo');
  expect(failureOf(new ApiRequestError(0, 'offline', 'x'), pieces, 'quién sabe')).toBe(
    'quién sabe',
  );
  expect(failureOf(new ApiRequestError(502, 'x', 'x'), pieces, 'quién sabe')).toBe('quién sabe');
});

describe('the two sides of a change', () => {
  it('marks in each one what the other does not have, with its images', () => {
    const { before, after } = sidesOf(
      change({
        before: { front: '<p>¿Nervio?</p>', back: '<p>el tibial</p>' },
        after: {
          front: '<p>¿Nervio?</p>',
          back: '<p>el fibular<img alt="" src="/a?e=1&amp;s=2"></p>',
        },
      }),
    );
    expect(words(before?.parts)).toBe('¿Nervio?\nel [tibial]');
    expect(words(after?.parts)).toBe('¿Nervio?\nel [fibular]');
    expect([before?.images, after?.images]).toEqual([[], ['/a?e=1&s=2']]);
  });

  it('shows only one when it is new or goes away', () => {
    const question = {
      prompt: '¿Cuál?',
      options: ['uno', 'dos'],
      correct: 1,
      explanation: 'Porque sí',
    };
    const { before, after } = sidesOf(change({ after: { ...question, sources: 7 } }));
    expect(before).toBeNull();
    expect(words(after?.parts)).toBe('¿Cuál?\na) uno\nb) dos (correcta)\nPorque sí');
    expect(words(sidesOf(change({ before: { name: 'Certamen 1' } })).before?.parts)).toBe(
      'Certamen 1',
    );
    expect(sidesOf(change({}))).toEqual({ before: null, after: null });
  });
});

it('shows the right alternative, why each one is or not, and the points of an essay', () => {
  const question = { prompt: '¿Cuál?', options: ['uno', 'dos'], optionExplanations: ['No', 'Sí'] };
  const sides = sidesOf(
    change({ before: { ...question, correct: 0 }, after: { ...question, correct: 1 } }),
  );
  expect(words(sides.before?.parts)).toContain('[ (correcta)]');
  expect(words(sides.after?.parts)).toContain('Sí');
  expect(looksTheSame(sides)).toBe(false);
  const essay = (points: number) => ({
    prompt: 'Explica',
    points,
    criteria: [{ text: 'Nombra', points }],
  });
  expect(looksTheSame(sidesOf(change({ before: essay(1), after: essay(2) })))).toBe(false);
  const same = { prompt: 'x', figures: ['a'] };
  expect(looksTheSame(sidesOf(change({ before: same, after: { ...same, figures: ['b'] } })))).toBe(
    true,
  );
  expect(looksTheSame(sidesOf(change({ after: same })))).toBe(false);
});

it('shows the figures of a question', () => {
  const figures = (src: string) => ({
    prompt: 'x',
    figures: [{ media: 'a', src }, { svg: '<svg>' }],
  });
  const sides = sidesOf(change({ before: figures('/a'), after: figures('/b') }));
  expect([sides.before?.images, sides.after?.images]).toEqual([['/a'], ['/b']]);
  expect(looksTheSame(sides)).toBe(false);
});

it('names each change by its code, its title or its key', () => {
  expect(changeName(change({ code: 'T-1' }))).toBe('T-1');
  expect(changeName(change({ after: { title: 'Agua' } }))).toBe('Agua');
  expect(changeName(change({ before: { name: 'C1' } }))).toBe('C1');
  expect(changeName(change({ key: 'q-7', after: { prompt: 'x' } }))).toBe('q-7');
  expect(changeName(change({ key: '@article' }))).toBe('El título, una figura o el formato');
  expect(changeName(change({ key: '@deck' }))).toBe('Los datos generales');
});
