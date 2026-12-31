// Tests for the demo's made-up activity: a valid row, the same every time, whose figures agree with each other.
import { describe, expect, it } from 'vitest';
import { ACTIVITY_SECTIONS, AdminActivityRow } from '@qv/schema/http';
import { siteDay } from '../../../services/usageReport';
import { demoActivityRow } from '../demoActivity';

const NOW = Date.UTC(2026, 11, 16, 18, 0, 0);
const row = () => demoActivityRow(NOW, ['anatomia-2', 'biologia-celular']);
const sum = (xs: number[]) => xs.reduce((a, n) => a + n, 0);

describe('demoActivityRow', () => {
  it('is a valid row, the same one every time for the same moment', () => {
    const first = row();
    expect(AdminActivityRow.parse(first)).toEqual(first);
    expect(row()).toEqual(first);
  });

  it('365 days ending today, each with fewer students than its week and its week than its month', () => {
    const r = row();
    expect(r.days).toHaveLength(365);
    expect(r.days.at(-1)!.day).toBe(siteDay(NOW));
    for (const d of r.days) {
      expect(d.dau).toBeLessThanOrEqual(d.wau);
      expect(d.wau).toBeLessThanOrEqual(d.mau);
    }
    expect(sum(r.days.map((d) => d.dau))).toBeGreaterThan(0);
  });

  it('12 months to this one and 8 weeks from Monday, only the weeks that have ended', () => {
    const r = row();
    expect(r.months.map((m) => m.month).at(-1)).toBe('2026-12-01');
    expect(r.months[0]!.month).toBe('2026-01-01');
    expect(r.retention.map((c) => new Date(`${c.week}T12:00:00Z`).getUTCDay())).toEqual(
      Array(8).fill(1),
    );
    expect(r.retention.at(-1)!.weeks).toEqual([]);
    expect(r.retention[0]!.weeks).toHaveLength(6);
    for (const c of r.retention) for (const n of c.weeks) expect(n).toBeLessThanOrEqual(c.students);
  });

  it('the last 30 days agree: every section and device, the hours and the students who came', () => {
    const r = row();
    expect(r.sections.map((s) => s.section)).toEqual([...ACTIVITY_SECTIONS]);
    const views = sum(r.sections.map((s) => s.page_views));
    expect(sum(r.devices.map((d) => d.page_views))).toBe(views);
    expect(sum(r.hours.flat())).toBe(views);
    expect(sum(r.days.slice(-30).map((d) => d.page_views))).toBe(views);
    expect(sum(r.frequency.map((f) => f.students))).toBe(r.days.at(-1)!.mau);
    expect(r.courses.map((c) => c.course_slug).sort()).toEqual(['anatomia-2', 'biologia-celular']);
  });

  it('without courses, no course pages', () => {
    expect(demoActivityRow(NOW, []).courses).toEqual([]);
  });

  it('the courses go from the most visited to the least, the ones with as many visits by name', () => {
    const slugs = Array.from({ length: 40 }, (_, i) => `ramo-${String(i).padStart(2, '0')}`);
    const { courses } = demoActivityRow(NOW, slugs);
    const ranked = [...courses].sort(
      (a, b) => b.page_views - a.page_views || a.course_slug.localeCompare(b.course_slug),
    );
    expect(courses).toEqual(ranked);
    expect(new Set(courses.map((c) => c.page_views)).size).toBeLessThan(courses.length);
  });
});
