// A usage report with nothing in it, to build the one a test needs; `activityOf` gives an activity of zeros.
import type { UsageActivity, UsageFigures, UsageReport } from '@qv/schema';

const figures: UsageFigures = {
  activeStudents: 0,
  newStudents: 0,
  ankiAnswers: 0,
  newCards: 0,
  roundsStarted: 0,
  roundsFinished: 0,
};

export const emptyReport = (over: Partial<UsageReport> = {}): UsageReport => ({
  generatedAt: '2026-11-29T15:00:00.000Z',
  today: '2026-11-29',
  timeZone: 'America/Santiago',
  totals: { today: figures, last7: figures, last30: figures },
  days: [],
  weeks: [],
  decks: [],
  quizzes: [],
  courses: [],
  assessments: [],
  invited: { signedIn: 0, never: 0 },
  activation: { eligible: 0, activated: 0, notActivated: 0, percent: null },
  opens: null,
  atlas: null,
  activity: null,
  opensStatus: 'ok',
  workerRequests: null,
  ...over,
});

export const activityOf = (over: Partial<UsageActivity> = {}): UsageActivity => ({
  days: [],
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
  ...over,
});
