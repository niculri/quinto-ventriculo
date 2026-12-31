// admin_activity_report(): the students' activity on site days, from their events and their Anki answers, as totals
// for the administrator only.
import { describe, expect, it } from 'vitest';
import { AdminActivityRow } from '@qv/schema/http';
import type { PGlite } from '../pglite';
import { OWNER_EMAIL, closeAfterEachTest } from '../pglite';
import { callAs, signIn, usersDatabaseWith } from '../helpers/users';
import type { SignedIn } from '../helpers/users';

closeAfterEachTest();

const ANA = { sub: '11111111-1111-4111-8111-1111111111a1', email: 'ana@ug.uchile.cl' };
const LUIS = { sub: '11111111-1111-4111-8111-1111111111b2', email: 'luis@ug.uchile.cl' };
const PEPE = { sub: '11111111-1111-4111-8111-1111111111d4', email: 'pepe@ug.uchile.cl' };
const OWNER = { sub: '11111111-1111-4111-8111-1111111111c3', email: OWNER_EMAIL };
const VISIT = '22222222-2222-4222-8222-222222222222';
const COURSE = '/semesters/2/courses/anatomia-2';

let db: PGlite;

/** 14:00 in Santiago of the site day `back` days before today. */
const AT = `public.site_day_start(public.site_day(now()) - $2::integer) + interval '10 hours'`;

const page = (who: { sub: string }, back: number, path: string, device = 'phone') =>
  db.query(
    `insert into public.activity_events (user_id, kind, occurred_at, device, path)
     values ($1, 'page_view', ${AT}, $3, $4)`,
    [who.sub, back, device, path],
  );

const timed = (who: { sub: string }, back: number, kind: 'note_read' | 'study_session') =>
  db.query(
    kind === 'note_read'
      ? `insert into public.activity_events (user_id, kind, occurred_at, device, target, visit, seconds)
         values ($1, 'note_read', ${AT}, 'computer', 'una-nota', $3, 300)`
      : `insert into public.activity_events
           (user_id, kind, occurred_at, device, target, visit, seconds, cards, final_review, finished)
         values ($1, 'study_session', ${AT}, 'phone', '1001', $3, 600, 20, false, true)`,
    [who.sub, back, VISIT],
  );

const answers = (who: { sub: string }, back: number, count: number) =>
  db.query(
    `insert into public.study_days (user_id, day, deck_id, answers)
     values ($1, public.site_day(now()) - $2::integer, '1001', $3)`,
    [who.sub, back, count],
  );

const report = async (who: SignedIn | null) =>
  AdminActivityRow.parse(
    await callAs<unknown>(db, who, 'select public.admin_activity_report() as r'),
  );

async function seeded() {
  db = await usersDatabaseWith([ANA, LUIS, PEPE, OWNER]);
  const owner = await signIn(db, OWNER);
  await page(ANA, 40, '/courses');
  await page(ANA, 33, '/news');
  await page(ANA, 0, '/home');
  await timed(ANA, 0, 'study_session');
  await answers(LUIS, 3, 25);
  await answers(LUIS, 10, 5);
  await page(PEPE, 2, `${COURSE}/notes/una-nota`, 'computer');
  await page(PEPE, 2, `${COURSE}/anki/1001`, 'computer');
  await page(PEPE, 2, '/plates', 'tablet');
  await timed(PEPE, 2, 'note_read');
  return owner;
}

describe('admin_activity_report', () => {
  it('counts the active students of each day and of the 7 and 30 days up to it, and the new ones', async () => {
    const r = await report(await seeded());
    expect(r.days).toHaveLength(365);
    const back = (n: number) => r.days[364 - n]!;
    expect(back(0)).toEqual({
      day: back(0).day,
      dau: 1,
      wau: 3,
      mau: 3,
      new_students: 0,
      page_views: 1,
      study_minutes: 10,
      reading_minutes: 0,
      events: 2,
    });
    expect(back(2)).toMatchObject({
      dau: 1,
      wau: 2,
      mau: 2,
      new_students: 1,
      page_views: 3,
      reading_minutes: 5,
    });
    expect(back(3)).toMatchObject({ dau: 1, wau: 1, mau: 1, new_students: 0, events: 25 });
    expect(back(33)).toMatchObject({ dau: 1, wau: 1, mau: 1 });
    expect(back(10)).toMatchObject({ dau: 1, new_students: 1, events: 5 });
    expect(back(40)).toMatchObject({ dau: 1, wau: 1, new_students: 1 });
    expect(r.days.map((d) => d.day)).toEqual([...r.days.map((d) => d.day)].sort());
    expect(r.months).toHaveLength(12);
    expect(r.months.reduce((a, m) => a + m.new_students, 0)).toBe(3);
    expect(r.months.at(-1)!.month).toBe(`${back(0).day.slice(0, 8)}01`);
  });

  it('follows each weekly cohort in the weeks that have ended', async () => {
    const r = await report(await seeded());
    const { rows } = await db.query<{ week: string }>(
      `select to_char(date_trunc('week', public.site_day(now()) - 40)::date, 'YYYY-MM-DD') as week`,
    );
    expect(r.retention).toHaveLength(8);
    const ana = r.retention.find((c) => c.week === rows[0]!.week)!;
    expect(ana.students).toBe(1);
    expect(ana.weeks[0]).toBe(1);
    expect(r.retention.at(-1)!.weeks).toEqual([]);
    expect(r.retention.reduce((a, c) => a + c.students, 0)).toBe(3);
  });

  it('sorts the last 30 days by section, course, device and hour', async () => {
    const r = await report(await seeded());
    const section = (s: string) => r.sections.find((x) => x.section === s);
    expect(section('home')).toEqual({ section: 'home', page_views: 1, students: 1 });
    expect(section('notes')).toMatchObject({ page_views: 1, students: 1 });
    expect(section('anki')).toMatchObject({ page_views: 1 });
    expect(section('atlas')).toMatchObject({ page_views: 1 });
    expect(section('career')).toMatchObject({ page_views: 0 });
    expect(section('news')).toMatchObject({ page_views: 0 });
    expect(r.sections).toHaveLength(11);
    expect(r.courses).toEqual([{ course_slug: 'anatomia-2', page_views: 2, students: 1 }]);
    expect(r.devices).toEqual([
      { device: 'phone', students: 1, page_views: 1 },
      { device: 'tablet', students: 1, page_views: 1 },
      { device: 'computer', students: 1, page_views: 2 },
    ]);
    expect(r.hours.flat().reduce((a, n) => a + n, 0)).toBe(4);
    expect(r.hours.reduce((a, day) => a + day[14]!, 0)).toBe(4);
  });

  it('adds up the sessions and how many days each student came', async () => {
    const r = await report(await seeded());
    expect(r.sessions).toEqual({
      study: { sessions: 1, minutes: 10, cards: 20, students: 1 },
      reading: { sessions: 1, minutes: 5, students: 1 },
    });
    expect(r.frequency).toHaveLength(30);
    expect(r.frequency.filter((f) => f.students > 0)).toEqual([
      { days: 1, students: 2 },
      { days: 2, students: 1 },
    ]);
  });

  it('with nobody active, every figure is 0', async () => {
    db = await usersDatabaseWith([OWNER]);
    const r = await report(await signIn(db, OWNER));
    expect(r.days.every((d) => d.dau + d.mau + d.events === 0)).toBe(true);
    expect(r.courses).toEqual([]);
    expect(r.hours.flat().every((n) => n === 0)).toBe(true);
  });

  it('is only for an administrator with an open session', async () => {
    db = await usersDatabaseWith([ANA, OWNER]);
    const ana = await signIn(db, ANA);
    const owner = await signIn(db, OWNER);
    await expect(report(null)).rejects.toThrow(/permission denied/);
    await expect(report(ana)).rejects.toThrow(/admin_only/);
    await expect(report({ ...owner, session_id: VISIT })).rejects.toThrow(/session_closed/);
  });
});
