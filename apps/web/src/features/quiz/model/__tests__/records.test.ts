// Tests of what the student did with each question: only the answers to its current answer count.
import { describe, expect, it } from 'vitest';
import type { QuestionStatus } from '@qv/schema/user';
import { countsSince, firstAttempts, questionRecords } from '../records';

const status = (
  questionId: string,
  version: number | null,
  o: Partial<QuestionStatus> = {},
): QuestionStatus => ({
  questionId,
  version,
  attempts: 1,
  firstCorrect: true,
  lastCorrect: true,
  everWrong: false,
  ...o,
});

describe('questionRecords', () => {
  it('a question never answered has no record', () => {
    expect(questionRecords([], [{ id: 'a' }]).size).toBe(0);
  });

  it('joins the versions that count: ever wrong in any, wrong the last time in the newest', () => {
    const r = questionRecords(
      [status('a', 2, { lastCorrect: false, everWrong: true }), status('a', 3)],
      [{ id: 'a', answerVersion: 2 }],
    );
    expect(r.get('a')).toEqual({ seen: true, everWrong: true, lastWrong: false });
  });

  it('answers to a version before the answer changed do not count', () => {
    const r = questionRecords(
      [status('a', 1, { lastCorrect: false, everWrong: true }), status('b', 1)],
      [
        { id: 'a', answerVersion: 2 },
        { id: 'b', answerVersion: 1 },
      ],
    );
    expect(r.has('a')).toBe(false);
    expect(r.get('b')).toEqual({ seen: true, everWrong: false, lastWrong: false });
  });

  it('answers to a version after the current one (a publication undone) do not count', () => {
    const r = questionRecords(
      [status('a', 2), status('a', 3, { lastCorrect: false, everWrong: true })],
      [{ id: 'a', version: 2, answerVersion: 1 }],
    );
    expect(r.get('a')).toEqual({ seen: true, everWrong: false, lastWrong: false });
    expect(
      questionRecords([status('a', 3)], [{ id: 'a', version: 2, answerVersion: 1 }]).has('a'),
    ).toBe(false);
  });

  it('answers saved without a version count only while the answer never changed', () => {
    const old = [status('a', null, { lastCorrect: false, everWrong: true })];
    expect(questionRecords(old, [{ id: 'a' }]).get('a')).toEqual({
      seen: true,
      everWrong: true,
      lastWrong: true,
    });
    expect(questionRecords(old, [{ id: 'a', answerVersion: 3 }]).has('a')).toBe(false);
  });

  it('questions not in the section are left out', () => {
    expect([...questionRecords([status('z', 1)], [{ id: 'a' }]).keys()]).toEqual([]);
  });
});

describe('firstAttempts', () => {
  it('the first attempt of the oldest version that counts, for each question answered', () => {
    const r = firstAttempts(
      [
        status('a', 1, { firstCorrect: true }),
        status('a', 3, { firstCorrect: true }),
        status('a', 2, { firstCorrect: false }),
        status('b', null, { firstCorrect: false }),
        status('c', 1, { attempts: 0 }),
      ],
      [{ id: 'a', answerVersion: 2 }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    );
    expect([...r]).toEqual([
      ['a', false],
      ['b', false],
    ]);
  });

  it('answers saved without a version come before the first one that has it', () => {
    const r = firstAttempts(
      [status('a', 2, { firstCorrect: true }), status('a', null, { firstCorrect: false })],
      [{ id: 'a' }],
    );
    expect(r.get('a')).toBe(false);
    expect(
      firstAttempts(
        [status('a', null, { firstCorrect: true }), status('a', 2, { firstCorrect: false })],
        [{ id: 'a' }],
      ).get('a'),
    ).toBe(true);
  });

  it('answers without a version count only while the answer never changed', () => {
    expect(countsSince(null, 1)).toBe(true);
    expect(countsSince(null, 2)).toBe(false);
    expect(countsSince(2, 2)).toBe(true);
    expect(countsSince(1, 2)).toBe(false);
  });

  it('answers to a version later than the current one (an undone publication) do not count', () => {
    expect(countsSince(3, 2, 2)).toBe(false);
    expect(countsSince(2, 2, 2)).toBe(true);
  });
});
