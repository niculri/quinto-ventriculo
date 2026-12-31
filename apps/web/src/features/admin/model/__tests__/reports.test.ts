// Tests «Reportes» without React: the counts by category, the oldest version the reports saw, the version proposed as
// the one with the fix (never the one whoever reported saw), and how the typed version is read.
import type { ReportGroup } from '@qv/schema/user';
import { describe, expect, it } from 'vitest';
import {
  INITIAL_REPORT_FILTER,
  categoryCounts,
  changedSince,
  filterAndSortGroups,
  fixedVersionOf,
  groupKey,
  kindCounts,
  proposedVersion,
  selectRange,
} from '../reports';

const report = (category: ReportGroup['reports'][number]['category'], version: number | null) =>
  ({ id: `${category}${String(version)}`, category, version }) as ReportGroup['reports'][number];

const group = (over: Partial<ReportGroup>): ReportGroup =>
  ({ kind: 'card', version: null, reports: [], ...over }) as ReportGroup;

describe('the counts of a group', () => {
  it('counts each category, in the order it first shows up', () => {
    const counts = categoryCounts(
      group({ reports: [report('text', 1), report('fact', 1), report('text', 2)] }),
    );
    expect([...counts]).toEqual([
      ['text', 2],
      ['fact', 1],
    ]);
  });
});

describe('the version the reports saw', () => {
  it.each([
    ['the oldest, when today is newer', [3, 2, null], 5, 2],
    ['nothing when today is that same version', [4], 4, null],
    ['nothing when today is older (a version that was undone)', [6], 5, null],
    ['nothing without today', [2], null, null],
    ['nothing when no report knows its version', [null], 5, null],
  ])('%s', (_, versions, current, expected) => {
    const g = group({ reports: versions.map((v) => report('fact', v)) });
    expect(changedSince(g, current)).toBe(expected);
  });
});

describe('the version with the fix', () => {
  it.each([
    ['today, when it is newer than what they saw', 3, 5, '5'],
    ['the next one, when today is what they saw', 5, 5, '6'],
    ['the next one, when today is older', 7, 5, '8'],
    ['today, when the group does not know what they saw', null, 5, '5'],
    ['the next one of what they saw, without today', 2, null, '3'],
    ['nothing, without either', null, null, ''],
  ])('%s', (_, seen, current, expected) => {
    expect(proposedVersion(group({ version: seen }), current)).toBe(expected);
  });

  it('a test question has no versions', () => {
    expect(proposedVersion(group({ kind: 'quiz_question', version: 2 }), 5)).toBe('');
  });
});

describe('the typed version', () => {
  it.each([
    [' 12 ', 12],
    ['123456', 123456],
    ['1234567', null],
    ['', null],
    ['1.5', null],
    ['-3', null],
  ])('%j reads %s', (typed, v) => {
    expect(fixedVersionOf(typed)).toBe(v);
  });
});

describe('filtering, sorting and range selection', () => {
  const mk = (
    id: string,
    over: Partial<ReportGroup> & {
      comment?: string;
      category?: ReportGroup['reports'][number]['category'];
    },
  ): ReportGroup => ({
    kind: 'card',
    targetId: id,
    code: null,
    version: 1,
    title: null,
    path: null,
    reporters: 1,
    firstAt: '2026-11-08T10:00:00.000Z',
    lastAt: '2026-11-08T10:00:00.000Z',
    resolution: null,
    reports: [
      {
        id: `r-${id}`,
        category: over.category ?? 'fact',
        comment: over.comment ?? `Comentario ${id}`,
        location: {},
        version: 1,
        createdAt: '2026-11-08T10:00:00.000Z',
        reporter: null,
      },
    ],
    ...over,
  });

  const list: ReportGroup[] = [
    mk('a', {
      kind: 'card',
      code: 'T-A1-001',
      reporters: 1,
      firstAt: '2026-11-01T10:00:00.000Z',
      lastAt: '2026-11-02T10:00:00.000Z',
      comment: 'Error en anatomía',
    }),
    mk('b', {
      kind: 'note',
      code: 'QV-01',
      title: 'Traducción',
      reporters: 3,
      firstAt: '2026-11-03T10:00:00.000Z',
      lastAt: '2026-11-05T10:00:00.000Z',
      category: 'text',
      comment: 'Falta tilde',
    }),
    mk('c', {
      kind: 'quiz_question',
      title: 'Pregunta 2',
      reporters: 3,
      firstAt: '2026-11-02T10:00:00.000Z',
      lastAt: '2026-11-04T10:00:00.000Z',
      category: 'answer_key',
      reports: [
        {
          id: 'r-c1',
          category: 'answer_key',
          comment: 'Clave incorrecta',
          location: { sectionTitle: 'Sección 1', quote: { exact: 'cita exacta' } },
          version: null,
          createdAt: '2026-11-04T10:00:00.000Z',
          reporter: null,
        },
        {
          id: 'r-c2',
          category: 'fact',
          comment: 'Otra razón',
          location: {},
          version: null,
          createdAt: '2026-11-04T10:00:00.000Z',
          reporter: null,
        },
      ],
    }),
  ];

  it('builds stable group keys and counts by kind', () => {
    expect(groupKey(list[0]!)).toBe('|card|a');
    expect(kindCounts(list)).toEqual({ card: 1, note: 1, quiz_question: 1 });
  });

  it('filters by kind, category and accent-insensitive query, and sorts', () => {
    expect(filterAndSortGroups(list, { ...INITIAL_REPORT_FILTER, kind: 'note' })).toHaveLength(1);
    expect(
      filterAndSortGroups(list, { ...INITIAL_REPORT_FILTER, category: 'answer_key' }),
    ).toHaveLength(1);
    // Accent-insensitive search across comment, title and quote.
    expect(
      filterAndSortGroups(list, { ...INITIAL_REPORT_FILTER, query: 'anatomia' }).map(
        (g) => g.targetId,
      ),
    ).toEqual(['a']);
    expect(
      filterAndSortGroups(list, { ...INITIAL_REPORT_FILTER, query: 'traduccion' }).map(
        (g) => g.targetId,
      ),
    ).toEqual(['b']);
    expect(
      filterAndSortGroups(list, { ...INITIAL_REPORT_FILTER, query: 'cita exacta' }).map(
        (g) => g.targetId,
      ),
    ).toEqual(['c']);
    // Sort modes: newest, oldest, most_reported (breaks ties by report count then recency).
    expect(
      filterAndSortGroups(list, { ...INITIAL_REPORT_FILTER, sort: 'newest' }).map(
        (g) => g.targetId,
      ),
    ).toEqual(['b', 'c', 'a']);
    expect(
      filterAndSortGroups(list, { ...INITIAL_REPORT_FILTER, sort: 'oldest' }).map(
        (g) => g.targetId,
      ),
    ).toEqual(['a', 'c', 'b']);
    expect(
      filterAndSortGroups(list, { ...INITIAL_REPORT_FILTER, sort: 'most_reported' }).map(
        (g) => g.targetId,
      ),
    ).toEqual(['c', 'b', 'a']);
    // Same reporters and report count breaks ties by recency.
    const tie = [
      mk('t1', { reporters: 2, lastAt: '2026-11-01T10:00:00.000Z' }),
      mk('t2', { reporters: 2, lastAt: '2026-11-09T10:00:00.000Z' }),
    ];
    expect(
      filterAndSortGroups(tie, { ...INITIAL_REPORT_FILTER, sort: 'most_reported' }).map(
        (g) => g.targetId,
      ),
    ).toEqual(['t2', 't1']);
  });

  it('selects inclusive ranges in either direction and falls back when anchor is missing', () => {
    const keys = ['a', 'b', 'c', 'd'];
    expect(selectRange(keys, null, 'b')).toEqual(['b']);
    expect(selectRange(keys, 'missing', 'b')).toEqual(['b']);
    expect(selectRange(keys, 'a', 'c')).toEqual(['a', 'b', 'c']);
    expect(selectRange(keys, 'd', 'b')).toEqual(['b', 'c', 'd']);
  });
});
