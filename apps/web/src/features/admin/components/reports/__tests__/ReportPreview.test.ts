// Tests which reports can be opened over the reports page: a card always; a test's question when it says its section.
import { describe, expect, it } from 'vitest';
import type { ReportGroup } from '../../../../reports/api/repository';
import { canPreview } from '../ReportPreview';

const group = (over: Partial<ReportGroup>): ReportGroup => ({
  kind: 'card',
  targetId: 'guid:0',
  code: 'T-PR-01-001',
  version: 1,
  title: null,
  path: null,
  reporters: 1,
  firstAt: '2026-11-08T12:00:00.000Z',
  lastAt: '2026-11-08T12:00:00.000Z',
  resolution: null,
  reports: [],
  ...over,
});

const question = (location: Record<string, string>) =>
  group({
    kind: 'quiz_question',
    targetId: 'quiz-x/P-01',
    reports: [
      {
        id: 'r',
        category: 'fact',
        comment: 'c',
        location,
        version: null,
        createdAt: '2026-11-08T12:00:00.000Z',
        reporter: null,
      },
    ],
  });

describe('ReportPreview', () => {
  it('a card opens as in Anki', () => {
    expect(canPreview(group({}))).toBe(true);
  });

  it('a question opens when its report says the section; an article does not', () => {
    expect(canPreview(question({ sectionId: 'pautas' }))).toBe(true);
    expect(canPreview(question({}))).toBe(false);
    expect(canPreview(group({ kind: 'note', targetId: 'AP-1' }))).toBe(false);
  });
});
