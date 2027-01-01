// Tests for the in-memory C12 material access audit recorder and 7-day summary.
import { describe, expect, it } from 'vitest';
import { memoryAccessAudit } from '../accessAudit';

const NOW = Date.UTC(2027, 0, 1, 15, 0, 0);
const DAY = 86_400_000;

describe('memoryAccessAudit', () => {
  it('counts all material kinds within 7 days, ignores older/future hits, and flags heavy accounts', async () => {
    let t = NOW - 8 * DAY;
    const audit = memoryAccessAudit({
      now: () => t,
      emails: { u1: 'ana@ug.uchile.cl', u2: 'scraper@ug.uchile.cl' },
    });
    audit.record({ userId: 'u1', kind: 'note' });

    t = NOW + DAY;
    audit.record({ userId: 'u1', kind: 'note' });

    t = NOW - 2 * DAY;
    audit.record({ userId: 'u1', kind: 'note' });
    audit.record({ userId: 'u1', kind: 'deck' });
    audit.record({ userId: 'u1', kind: 'card' });
    audit.record({ userId: 'u1', kind: 'quiz' });
    audit.record({ userId: 'u1', kind: 'plate' });
    t = NOW - DAY;
    audit.record({ userId: 'u1', kind: 'media' });

    t = NOW;
    for (let i = 0; i < 120; i += 1) audit.record({ userId: 'u2', kind: 'note' });
    audit.record({ userId: 'u3', kind: 'plate' });

    const report = await audit.read();
    expect(report.thresholds).toEqual({ daily: 120, weekly: 500 });
    expect(report.flagged.map((r) => [r.email, r.today, r.flagged])).toEqual([
      ['scraper@ug.uchile.cl', 120, true],
    ]);
    expect(report.top.map((r) => r.userId)).toEqual(['u2', 'u1', 'u3']);
    expect(report.top[1]).toMatchObject({
      email: 'ana@ug.uchile.cl',
      today: 0,
      last7d: 6,
      notes: 1,
      decks: 1,
      cards: 1,
      quizzes: 1,
      plates: 1,
      media: 1,
      flagged: false,
    });
    expect(report.top[2]?.email).toBe('—');
  });

  it('sorts multiple flagged accounts by today then weekly count and caps top at 20', async () => {
    let t = NOW;
    const audit = memoryAccessAudit({ now: () => t });
    for (let i = 0; i < 22; i += 1) {
      audit.record({ userId: `user-${i}`, kind: 'deck' });
    }
    t = NOW - DAY;
    for (let i = 0; i < 500; i += 1) audit.record({ userId: 'weekly-a', kind: 'card' });
    for (let i = 0; i < 501; i += 1) audit.record({ userId: 'weekly-b', kind: 'card' });
    t = NOW;
    for (let i = 0; i < 125; i += 1) audit.record({ userId: 'daily-a', kind: 'note' });

    const report = await audit.read();
    expect(report.top).toHaveLength(20);
    expect(report.flagged.map((r) => r.userId)).toEqual(['daily-a', 'weekly-b', 'weekly-a']);
  });
});
