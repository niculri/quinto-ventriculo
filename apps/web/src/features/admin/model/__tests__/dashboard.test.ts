// Tests the usage dashboard's key figures: their values and their change against the period before.
import { describe, expect, it } from 'vitest';
import type { ActivityDay, UsageActivity } from '@qv/schema';
import { change, keyFigures, windows } from '../dashboard';

const day = (i: number, over: Partial<ActivityDay> = {}): ActivityDay => ({
  day: new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10),
  dau: 2,
  wau: 5,
  mau: 10,
  newStudents: 1,
  pageViews: 20,
  studyMinutes: 30,
  readingMinutes: 10,
  events: 50,
  ...over,
});

const activity = (days: ActivityDay[]): UsageActivity => ({
  days,
  months: [],
  retention: [],
  devices: [],
  hours: Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0)),
  sections: [],
  courses: [],
  sessions: {
    study: { sessions: 0, minutes: 0, cards: 0, students: 0 },
    reading: { sessions: 0, minutes: 0, students: 0 },
  },
  frequency: [],
});

describe('dashboard', () => {
  it('the change in percent, and none without a period before or from 0', () => {
    expect(change(15, 10)).toBe(50);
    expect(change(5, 10)).toBe(-50);
    expect(change(5, 0)).toBeNull();
    expect(change(5, undefined)).toBeNull();
  });

  it('the windows: the last n days and the n before, only when there are', () => {
    const days = Array.from({ length: 50 }, (_, i) => day(i));
    expect(windows(days, 30).now).toHaveLength(30);
    expect(windows(days, 30).before).toBeNull();
    expect(windows(days, 20).before).toHaveLength(20);
  });

  it('the key figures over 90 days: today, against a week and a month before', () => {
    const days = Array.from({ length: 90 }, (_, i) => day(i, i < 60 ? { newStudents: 0 } : {}));
    days[89] = day(89, { dau: 4, wau: 6, mau: 20 });
    const byKey = Object.fromEntries(keyFigures(activity(days), 3).map((k) => [k.key, k]));
    expect(byKey.dau).toMatchObject({ value: '4', change: 100 });
    expect(byKey.wau).toMatchObject({ value: '6', change: 20 });
    expect(byKey.mau).toMatchObject({ value: '20', change: 100 });
    expect(byKey.newStudents).toMatchObject({ value: '30', change: null });
    expect(byKey.studyMinutes).toMatchObject({ value: '900', change: 0 });
    expect(byKey.errors).toMatchObject({ value: '3', lowerIsBetter: true });
    expect(byKey.stickiness!.value).toMatch(/%$/);
  });

  it('errors still unknown show an ellipsis', () => {
    const k = keyFigures(activity([day(0)]), null).find((x) => x.key === 'errors');
    expect(k?.value).toBe('…');
  });
});
