// In-memory material access recorder and 7-day audit reader for tests and local runs (C12).
import type { AccessAuditAccount, AccessAuditReport, MaterialKind } from '@qv/schema/http';
import type { AccessAuditReader, AccessAuditRecorder, AccessEvent } from '../../ports/accessAudit';
import { resolved } from './resolved';

const DAY_MS = 86_400_000;
const DAILY_THRESHOLD = 120;
const WEEKLY_THRESHOLD = 500;

export function memoryAccessAudit(
  op: { now?: () => number; emails?: Record<string, string> } = {},
): AccessAuditRecorder & AccessAuditReader & { events: (AccessEvent & { at: number })[] } {
  const now = op.now ?? Date.now;
  const emails = op.emails ?? {};
  const events: (AccessEvent & { at: number })[] = [];

  return {
    events,
    record(event) {
      events.push({ ...event, at: now() });
    },
    read: () => resolved(() => summarize(events, now(), emails)),
  };
}

function summarize(
  events: (AccessEvent & { at: number })[],
  t: number,
  emails: Record<string, string>,
): AccessAuditReport {
  const todayKey = new Date(t).toISOString().slice(0, 10);
  const cutoff = t - 7 * DAY_MS;
  const byUser = new Map<string, AccessAuditAccount>();

  for (const e of events) {
    if (e.at < cutoff || e.at > t) continue;
    const row = byUser.get(e.userId) ?? {
      userId: e.userId,
      email: emails[e.userId] ?? '—',
      today: 0,
      last7d: 0,
      notes: 0,
      decks: 0,
      cards: 0,
      quizzes: 0,
      plates: 0,
      media: 0,
      lastAt: new Date(e.at).toISOString(),
      flagged: false,
    };
    row.last7d += 1;
    if (new Date(e.at).toISOString().slice(0, 10) === todayKey) row.today += 1;
    incrementKind(row, e.kind);
    const iso = new Date(e.at).toISOString();
    if (iso > row.lastAt) row.lastAt = iso;
    row.flagged = row.today >= DAILY_THRESHOLD || row.last7d >= WEEKLY_THRESHOLD;
    byUser.set(e.userId, row);
  }

  const all = [...byUser.values()];
  return {
    generatedAt: new Date(t).toISOString(),
    thresholds: { daily: DAILY_THRESHOLD, weekly: WEEKLY_THRESHOLD },
    flagged: all.filter((r) => r.flagged).sort((a, b) => b.today - a.today || b.last7d - a.last7d),
    top: all.sort((a, b) => b.last7d - a.last7d || b.lastAt.localeCompare(a.lastAt)).slice(0, 20),
  };
}

function incrementKind(row: AccessAuditAccount, kind: MaterialKind) {
  if (kind === 'note') row.notes += 1;
  else if (kind === 'deck') row.decks += 1;
  else if (kind === 'card') row.cards += 1;
  else if (kind === 'quiz') row.quizzes += 1;
  else if (kind === 'plate') row.plates += 1;
  else row.media += 1;
}
