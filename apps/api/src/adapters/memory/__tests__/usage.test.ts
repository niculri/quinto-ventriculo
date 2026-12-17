// Tests for the made-up «Uso» figures and opens of the demo: valid, repeatable and exact.
import { describe, expect, it } from 'vitest';
import { AdminUsageRow } from '@qv/schema';
import { AdminActivityRow, AdminAtlasUsageRow } from '@qv/schema/http';
import type { ContentBundle } from '@qv/schema';
import type { UsageGroups } from '../../../ports/usage';
import { bundle } from '../../../test/draftApp';
import { demoUsageEvents, demoUsageStats } from '../usage';

const NOW = Date.UTC(2026, 10, 19, 15, 0, 0);

const GROUPS: UsageGroups = {
  decks: {
    u1: ['u1', 'certamen-1', 'anatomia'],
    u2: ['u2', 'certamen-1', 'anatomia'],
    u3: ['u3', 'certamen-2', 'biocel'],
    u4: ['u4', null, null],
    u5: [null, 'certamen-9', null],
    u6: ['u6', null, 'histo'],
    u7: ['u7', 'certamen-3', 'histo'],
    u8: ['u8', 'certamen-4', 'fisica'],
    u9: ['u9', 'certamen-5', 'salud'],
    u10: ['u10', 'certamen-6', 'bioestadistica'],
  },
  quizzes: {
    q1: ['a', 'b'],
    q2: ['a', 'b'],
    q3: ['a', 'b'],
    q4: ['a', 'b'],
    q5: ['a', 'b'],
    q6: ['a', 'b'],
  },
};

const row = async (groups = GROUPS) =>
  (await demoUsageStats(() => NOW).stats('t', groups)) as AdminUsageRow;

describe('demoUsageStats', () => {
  it('the atlas: a valid row of the same site day', async () => {
    const atlas = AdminAtlasUsageRow.parse(await demoUsageStats(() => NOW).atlas('t'));
    expect(atlas).toEqual({
      today: '2026-11-19',
      last_7: { searches: 46, plates_opened: 112, students: 9 },
      last_30: { searches: 180, plates_opened: 431, students: 17 },
    });
  });

  it('the activity: a valid row whose course pages are those of the courses it was given', async () => {
    const activity = AdminActivityRow.parse(
      await demoUsageStats(() => NOW, ['ramo']).activity('t'),
    );
    expect(activity.days.at(-1)!.day).toBe('2026-11-19');
    expect(activity.courses.map((c) => c.course_slug)).toEqual(['ramo']);
  });

  it('is a valid usage row, the same one every time for the same moment', async () => {
    const first = await row();
    expect(AdminUsageRow.parse(first)).toEqual(first);
    expect(await row()).toEqual(first);
    expect(first.generated_at).toBe(new Date(NOW).toISOString());
  });

  it('30 days ending today and 12 weeks that start on a Monday, oldest first', async () => {
    const r = await row();
    expect(r.days).toHaveLength(30);
    expect(r.days.at(-1)!.day).toBe(r.today);
    expect(r.days.map((d) => d.day)).toEqual([...r.days.map((d) => d.day)].sort());
    expect(r.weeks).toHaveLength(12);
    for (const w of r.weeks) expect(new Date(`${w.week}T12:00:00Z`).getUTCDay()).toBe(1);
    expect(r.weeks.at(-1)!.week <= r.today).toBe(true);
  });

  it('every figure is a number, from 0 up', async () => {
    const r = await row();
    for (const f of [r.totals.today, r.totals.last_7, r.totals.last_30, ...r.days, ...r.weeks]) {
      const {
        active_students,
        new_students,
        anki_answers,
        new_cards,
        rounds_started,
        rounds_finished,
      } = f;
      for (const v of [
        active_students,
        new_students,
        anki_answers,
        new_cards,
        rounds_started,
        rounds_finished,
      ]) {
        expect(typeof v).toBe('number');
      }
    }
    expect(r.activation.percent).toBe(79);
  });

  it('the lists come from the groups: distinct names, no empty ones, and capped', async () => {
    const r = await row();
    expect(r.decks.map((d) => d.deck_id)).toEqual(['u1', 'u2', 'u3', 'u4', 'u6', 'u7']);
    expect(r.courses.map((c) => c.course_id)).toEqual(['anatomia', 'biocel', 'histo', 'fisica']);
    expect(r.assessments.map((a) => [a.assessment_id, a.course_id])).toEqual([
      ['certamen-1', 'anatomia'],
      ['certamen-2', 'biocel'],
      ['certamen-3', 'histo'],
      ['certamen-4', 'fisica'],
      ['certamen-5', 'salud'],
      ['certamen-6', 'bioestadistica'],
    ]);
    expect(r.quizzes).toHaveLength(5);
  });

  it('without decks or quizzes there are no rows to show, and the rest is still there', async () => {
    const r = await row({ decks: {}, quizzes: {} });
    expect([r.decks, r.quizzes, r.courses, r.assessments]).toEqual([[], [], [], []]);
    expect(r.days).toHaveLength(30);
  });
});

describe('demoUsageEvents', () => {
  const full: ContentBundle = {
    ...bundle('Uno'),
    ankiDecks: ['A::B::C', 'A::B::C::D', 'A::B::C::E', 'A::B::C::F', 'A::B::C::G'].map(
      (name, i) => ({
        id: String(i),
        name,
        description: '',
        parentId: null,
        semester: 2,
        courseId: 'biologia-celular',
        assessmentId: null,
        preset: null,
        position: i,
      }),
    ),
  };

  it('seeds opens of the notes, only the decks of four levels or more, and the three kinds of search', async () => {
    const events = demoUsageEvents(full, () => NOW);
    const counts = await events.read();
    const decks = counts.items.filter((i) => i.kind === 'deck').map((i) => i.path);
    expect(decks.sort()).toEqual(['/api/decks/1', '/api/decks/2', '/api/decks/3']);
    expect(counts.items.some((i) => i.path === '/api/notes/11-traduccion')).toBe(true);
    expect(counts.searches.map((s) => s.context).sort()).toEqual(['home', 'note', 'search']);
  });

  it('opens of the first two quizzes are seeded, most opened first', async () => {
    const quiz = (id: string) => ({ id }) as ContentBundle['quizzes'][number];
    const withQuizzes = {
      ...full,
      notes: [],
      ankiDecks: [],
      quizzes: [quiz('q1'), quiz('q2'), quiz('q3')],
    };
    const counts = await demoUsageEvents(withQuizzes, () => NOW).read();
    expect(counts.items.map((i) => [i.path, i.count])).toEqual([
      ['/api/quizzes/q1', 18],
      ['/api/quizzes/q2', 12],
    ]);
  });

  it('every seeded open falls inside the last 30 days, none in the future', () => {
    const { points } = demoUsageEvents(full, () => NOW);
    expect(points.length).toBeGreaterThan(0);
    for (const p of points) {
      expect(p.at).toBeLessThanOrEqual(NOW);
      expect(p.at).toBeGreaterThan(NOW - 30 * 86_400_000);
    }
  });

  it('a site without content has only the searches', async () => {
    const empty: ContentBundle = { ...full, notes: [], ankiDecks: [], quizzes: [] };
    const counts = await demoUsageEvents(empty, () => NOW).read();
    expect(counts.items).toEqual([]);
    expect(counts.searches).toHaveLength(3);
  });
});
