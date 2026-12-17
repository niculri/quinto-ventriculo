// The students' activity of «Uso»: `admin_activity_report()`'s row in the shape the panel reads.
import { ACTIVITY_DAYS, AdminActivityRow, UsageActivity } from '@qv/schema/http';

/** Throws if the row does not fit, or does not cover `ACTIVITY_DAYS` days. */
export function activityUsage(stats: unknown): UsageActivity {
  const raw = AdminActivityRow.parse(stats);
  if (raw.days.length !== ACTIVITY_DAYS) {
    throw new Error(`admin_activity_report: ${String(raw.days.length)} days`);
  }
  return UsageActivity.parse({
    days: raw.days.map((d) => ({
      day: d.day,
      dau: d.dau,
      wau: d.wau,
      mau: d.mau,
      newStudents: d.new_students,
      pageViews: d.page_views,
      studyMinutes: d.study_minutes,
      readingMinutes: d.reading_minutes,
      events: d.events,
    })),
    months: raw.months.map((m) => ({ month: m.month, mau: m.mau, newStudents: m.new_students })),
    retention: raw.retention,
    devices: raw.devices.map((d) => ({
      device: d.device,
      students: d.students,
      pageViews: d.page_views,
    })),
    hours: raw.hours,
    sections: raw.sections.map((s) => ({
      section: s.section,
      pageViews: s.page_views,
      students: s.students,
    })),
    courses: raw.courses.map((c) => ({
      courseSlug: c.course_slug,
      pageViews: c.page_views,
      students: c.students,
    })),
    sessions: raw.sessions,
    frequency: raw.frequency,
  });
}
