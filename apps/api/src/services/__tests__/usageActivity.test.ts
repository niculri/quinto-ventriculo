// Tests for the students' activity of «Uso»: the database's row in the panel's shape, and a row that does not fit.
import { describe, expect, it } from 'vitest';
import { UsageActivity } from '@qv/schema/http';
import type { AdminActivityRow } from '@qv/schema/http';
import { demoActivityRow } from '../../adapters/memory/demoActivity';
import { activityUsage } from '../usageActivity';

const NOW = Date.UTC(2026, 11, 15, 18, 0, 0);

describe('activityUsage', () => {
  it('renames each figure and keeps every number', () => {
    const row = demoActivityRow(NOW, ['anatomia-2', 'biologia-celular']);
    const got = activityUsage(row);
    expect(UsageActivity.parse(got)).toEqual(got);
    expect(got.days).toHaveLength(365);
    expect(got.days[364]).toEqual({
      day: row.days[364]!.day,
      dau: row.days[364]!.dau,
      wau: row.days[364]!.wau,
      mau: row.days[364]!.mau,
      newStudents: row.days[364]!.new_students,
      pageViews: row.days[364]!.page_views,
      studyMinutes: row.days[364]!.study_minutes,
      readingMinutes: row.days[364]!.reading_minutes,
      events: row.days[364]!.events,
    });
    expect(got.months.map((m) => m.newStudents)).toEqual(row.months.map((m) => m.new_students));
    expect(got.retention).toEqual(row.retention);
    expect(got.devices.map((d) => d.pageViews)).toEqual(row.devices.map((d) => d.page_views));
    expect(got.sections.map((s) => [s.section, s.pageViews])).toEqual(
      row.sections.map((s) => [s.section, s.page_views]),
    );
    expect(got.courses.map((c) => c.courseSlug)).toEqual(row.courses.map((c) => c.course_slug));
    expect(got.hours).toEqual(row.hours);
    expect(got.sessions).toEqual(row.sessions);
    expect(got.frequency).toEqual(row.frequency);
  });

  it('throws with a row out of shape or of other than 365 days', () => {
    const row: AdminActivityRow = demoActivityRow(NOW, []);
    expect(() => activityUsage({ ...row, days: row.days.slice(1) })).toThrow('364 days');
    expect(() => activityUsage({ ...row, hours: row.hours.slice(1) })).toThrow();
    expect(() => activityUsage({})).toThrow();
  });
});
