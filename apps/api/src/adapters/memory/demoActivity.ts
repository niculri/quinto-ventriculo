// Made-up activity of the demo's students over the last year, added up as admin_activity_report() does: never random,
// so the page is the same every time for the same moment.
import { ACTIVITY_DAYS, ACTIVITY_DEVICES, ACTIVITY_SECTIONS } from '@qv/schema/http';
import type { ActivitySection, AdminActivityRow } from '@qv/schema/http';
import { siteDay } from '../../services/usageReport';

type Device = (typeof ACTIVITY_DEVICES)[number];

interface Page {
  section: ActivitySection;
  course: string | null;
  device: Device;
  hour: number;
}

/** One student's site day: the pages seen, the study and the reading (in seconds) and the cards answered. */
interface Visit {
  student: number;
  back: number;
  pages: Page[];
  study: { seconds: number; cards: number } | null;
  reading: number;
  atlas: number;
}

const STUDENTS = 48;
const YEAR = 366;
const DAY_MS = 86_400_000;
const COURSE_SECTIONS: ActivitySection[] = ['course', 'notes', 'anki', 'tests'];
const SECTION_WEIGHTS: [ActivitySection, number][] = [
  ['home', 18],
  ['anki', 22],
  ['notes', 16],
  ['course', 12],
  ['tests', 9],
  ['atlas', 7],
  ['search', 5],
  ['career', 3],
  ['news', 2],
  ['settings', 3],
  ['other', 3],
];

/** A number in [0, 1) that only depends on its arguments. */
function rand(...parts: number[]): number {
  let h = 2_166_136_261;
  for (const p of parts) h = Math.imul(h ^ (p + 0x9e37), 16_777_619);
  h = Math.imul(h ^ (h >>> 15), 2_246_822_507);
  h = Math.imul(h ^ (h >>> 13), 3_266_489_909);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

function weighted<T>(options: [T, number][], r: number): T {
  const total = options.reduce((a, [, w]) => a + w, 0);
  let left = r * total;
  for (const [value, w] of options) {
    left -= w;
    if (left < 0) return value;
  }
  return options[options.length - 1]![0];
}

const shift = (day: string, n: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const weekday = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
const monday = (day: string) => shift(day, -weekday(day));

function pagesOf(s: number, back: number, courses: string[], device: Device): Page[] {
  const count = 2 + Math.floor(rand(s, back, 5) * 9);
  const favourite = 9 + Math.floor(rand(s, 6) * 14);
  return Array.from({ length: count }, (_, k) => {
    const section = weighted(SECTION_WEIGHTS, rand(s, back, k, 7));
    const course = courses.length
      ? courses[Math.floor(rand(s, back, k, 8) * courses.length)]!
      : null;
    return {
      section,
      course: COURSE_SECTIONS.includes(section) ? course : null,
      device: rand(s, back, k, 9) < 0.8 ? device : ACTIVITY_DEVICES[k % 3]!,
      hour: (favourite + Math.floor(rand(s, back, k, 10) * 5) - 2 + 24) % 24,
    };
  });
}

function visitOf(s: number, back: number, pages: Page[]): Visit {
  const has = (section: ActivitySection) => pages.some((p) => p.section === section);
  return {
    student: s,
    back,
    pages,
    study: has('anki')
      ? {
          seconds: 300 + Math.floor(rand(s, back, 14) * 2400),
          cards: 10 + Math.floor(rand(s, back, 15) * 110),
        }
      : null,
    reading: has('notes') ? 120 + Math.floor(rand(s, back, 16) * 1500) : 0,
    atlas: pages.filter((p) => p.section === 'atlas').length * 2,
  };
}

/** One student's days: from the day they joined (always active) until they quit, or today. */
function studentVisits(s: number, today: string, courses: string[]): Visit[] {
  const join = Math.floor(rand(s, 1) ** 1.4 * (YEAR - 40));
  const quit = rand(s, 3) < 0.3 ? Math.floor(join * rand(s, 4)) : -1;
  const habit = 0.15 + 0.55 * rand(s, 2);
  const device = weighted<Device>(
    [
      ['phone', 5],
      ['computer', 3.5],
      ['tablet', 1.5],
    ],
    rand(s, 11),
  );
  const own = courses.filter((_, i) => rand(s, i, 12) < 0.5);
  const visits: Visit[] = [];
  for (let back = join; back > quit && back >= 0; back--) {
    const weekend = weekday(shift(today, -back)) >= 5 ? 0.5 : 1;
    if (back === join || rand(s, back, 13) < habit * weekend) {
      visits.push(visitOf(s, back, pagesOf(s, back, own.length ? own : courses, device)));
    }
  }
  return visits;
}

const simulate = (today: string, courses: string[]) =>
  Array.from({ length: STUDENTS }, (_, s) => studentVisits(s, today, courses)).flat();

function groupBy<T, K>(items: T[], key: (x: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const x of items) {
    const k = key(x);
    const list = groups.get(k);
    if (list) list.push(x);
    else groups.set(k, [x]);
  }
  return groups;
}

const minutes = (seconds: number) => Math.round(seconds / 60);
const distinct = (visits: Visit[]) => new Set(visits.map((v) => v.student)).size;

function dayFigures(today: string, visits: Visit[], firsts: Map<number, number>) {
  const byBack = groupBy(visits, (v) => v.back);
  const within = (from: number, to: number) => visits.filter((v) => v.back >= from && v.back <= to);
  return Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
    const back = ACTIVITY_DAYS - 1 - i;
    const that = byBack.get(back) ?? [];
    return {
      day: shift(today, -back),
      dau: that.length,
      wau: distinct(within(back, back + 6)),
      mau: distinct(within(back, back + 29)),
      new_students: [...firsts.values()].filter((b) => b === back).length,
      page_views: that.reduce((a, v) => a + v.pages.length, 0),
      study_minutes: minutes(that.reduce((a, v) => a + (v.study?.seconds ?? 0), 0)),
      reading_minutes: minutes(that.reduce((a, v) => a + v.reading, 0)),
      events: that.reduce(
        (a, v) =>
          a + v.pages.length + (v.study ? 1 + v.study.cards : 0) + (v.reading ? 1 : 0) + v.atlas,
        0,
      ),
    };
  });
}

function monthFigures(today: string, visits: Visit[], firsts: Map<number, number>) {
  const monthOf = (back: number) => `${shift(today, -back).slice(0, 7)}-01`;
  const [year, month] = today.split('-').map(Number) as [number, number];
  return Array.from({ length: 12 }, (_, i) => {
    const key = new Date(Date.UTC(year, month - 12 + i, 1)).toISOString().slice(0, 10);
    return {
      month: key,
      mau: distinct(visits.filter((v) => monthOf(v.back) === key)),
      new_students: [...firsts.values()].filter((b) => monthOf(b) === key).length,
    };
  });
}

function retention(today: string, visits: Visit[], firsts: Map<number, number>) {
  const weeksOf = new Map<number, Set<string>>();
  for (const v of visits) {
    const set = weeksOf.get(v.student) ?? new Set<string>();
    set.add(monday(shift(today, -v.back)));
    weeksOf.set(v.student, set);
  }
  const thisWeek = monday(today);
  return Array.from({ length: 8 }, (_, i) => {
    const week = shift(thisWeek, -7 * (7 - i));
    const cohort = [...firsts].filter(([, b]) => monday(shift(today, -b)) === week).map(([s]) => s);
    const ended = Array.from({ length: 7 }, (_, k) => k + 1).filter(
      (k) => shift(week, 7 * k + 7) <= today,
    );
    return {
      week,
      students: cohort.length,
      weeks: ended.map((k) => cohort.filter((s) => weeksOf.get(s)?.has(shift(week, 7 * k))).length),
    };
  });
}

function lastMonth(today: string, recent: Visit[]) {
  const pages = recent.flatMap((v) =>
    v.pages.map((p) => ({ ...p, student: v.student, back: v.back })),
  );
  const count = <T>(items: T[], key: (x: T) => string | null) => {
    const groups = groupBy(
      items.filter((x) => key(x) !== null),
      (x) => key(x)!,
    );
    return (k: string) => groups.get(k) ?? [];
  };
  const bySection = count(pages, (p) => p.section);
  const byDevice = count(pages, (p) => p.device);
  const byCourse = count(pages, (p) => p.course);
  const courses = [...new Set(pages.flatMap((p) => (p.course ? [p.course] : [])))];
  const hours = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const p of pages) hours[weekday(shift(today, -p.back))]![p.hour]! += 1;
  const students = (xs: { student: number }[]) => new Set(xs.map((x) => x.student)).size;
  return {
    devices: ACTIVITY_DEVICES.map((device) => ({
      device,
      students: students(byDevice(device)),
      page_views: byDevice(device).length,
    })),
    hours,
    sections: ACTIVITY_SECTIONS.map((section) => ({
      section,
      page_views: bySection(section).length,
      students: students(bySection(section)),
    })),
    courses: courses
      .map((c) => ({
        course_slug: c,
        page_views: byCourse(c).length,
        students: students(byCourse(c)),
      }))
      .sort((a, b) => b.page_views - a.page_views || a.course_slug.localeCompare(b.course_slug)),
  };
}

function sessions(recent: Visit[]): AdminActivityRow['sessions'] {
  const study = recent.filter((v) => v.study);
  const reading = recent.filter((v) => v.reading > 0);
  return {
    study: {
      sessions: study.length,
      minutes: minutes(study.reduce((a, v) => a + (v.study?.seconds ?? 0), 0)),
      cards: study.reduce((a, v) => a + (v.study?.cards ?? 0), 0),
      students: distinct(study),
    },
    reading: {
      sessions: reading.length,
      minutes: minutes(reading.reduce((a, v) => a + v.reading, 0)),
      students: distinct(reading),
    },
  };
}

/** The activity of `STUDENTS` made-up students who came to the course pages of `courses`. */
export function demoActivityRow(nowMs: number, courses: string[]): AdminActivityRow {
  const today = siteDay(nowMs);
  const visits = simulate(today, courses);
  const firsts = new Map<number, number>();
  for (const v of visits) firsts.set(v.student, Math.max(firsts.get(v.student) ?? 0, v.back));
  const recent = visits.filter((v) => v.back <= 29);
  const days = groupBy(recent, (v) => v.student);
  return {
    days: dayFigures(today, visits, firsts),
    months: monthFigures(today, visits, firsts),
    retention: retention(today, visits, firsts),
    ...lastMonth(today, recent),
    sessions: sessions(recent),
    frequency: Array.from({ length: 30 }, (_, i) => ({
      days: i + 1,
      students: [...days.values()].filter((v) => v.length === i + 1).length,
    })),
  };
}
