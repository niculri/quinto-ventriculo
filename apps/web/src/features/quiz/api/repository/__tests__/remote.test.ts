// Tests the test progress through the API: what each method asks for, the answers as the app names them, and each
// failure in words.
import { describe, expect, it } from 'vitest';
import { answeredClient, refusal } from '../../../../../test/studentData';
import type { DataAnswer } from '../../../../../test/studentData';
import { HISTORY_ANSWERS, HISTORY_ROUNDS, OPEN_ROUNDS, StepRefusedError } from '../model';
import { remoteQuizRepository } from '../remote';

const STEP = { quizId: 'q', sectionId: 's', round: null };

function repoAnswering(answer?: Parameters<typeof answeredClient>[0], signedIn = true) {
  const { client, requests } = answeredClient(answer, signedIn);
  return { repo: remoteQuizRepository(client), requests };
}
const giving = (body: unknown) => repoAnswering(() => ({ body }));
const asked = (requests: { name: string; args: unknown }[]) =>
  requests.map((r) => [r.name, r.args]);

describe('remoteQuizRepository', () => {
  it('the progress is of whoever is signed in', () => {
    expect(repoAnswering().repo.owner()).toBe('user-1');
    expect(repoAnswering(undefined, false).repo.owner()).toBeNull();
  });

  it('reads a test’s sections from its rows', async () => {
    const { repo, requests } = giving([
      { section_id: 's', preferences: { groups: ['01'] }, round: { id: 'r' }, updated_at: 't' },
    ]);
    expect(await repo.load('q')).toEqual({
      s: { preferences: { groups: ['01'] }, round: { id: 'r' }, updatedAt: 't' },
    });
    expect(asked(requests)).toEqual([['read_quiz_progress', { quiz_id: 'q' }]]);
  });

  it('the state of a test’s questions from quiz_question_status(), as the app names it', async () => {
    const { repo, requests } = giving([['q1', 2, 3, false, true, true]]);
    expect(await repo.questionStatus('t')).toEqual([
      {
        questionId: 'q1',
        version: 2,
        attempts: 3,
        firstCorrect: false,
        lastCorrect: true,
        everWrong: true,
      },
    ]);
    expect(asked(requests)).toEqual([['quiz_question_status', { p_quiz_id: 't' }]]);
  });

  it('saves a step whole through save_quiz_progress()', async () => {
    const { repo, requests } = repoAnswering();
    await repo.save(STEP);
    expect(asked(requests)).toEqual([['save_quiz_progress', { p: STEP }]]);
    expect(requests[0]!.keepalive).toBe(false);
  });

  it.each([
    ['a step', STEP, true],
    ['too much to send that way', { ...STEP, preferences: { text: 'x'.repeat(61_000) } }, false],
  ])('as the page hides, %s goes with `keepalive`: %s', async (_, step, keepalive) => {
    const { repo, requests } = repoAnswering();
    await repo.save(step, { keepalive: true });
    expect(requests.map((r) => [r.name, r.keepalive])).toEqual([['save_quiz_progress', keepalive]]);
  });

  it('as the page hides without a session, the step is not sent and can be saved later', async () => {
    const { repo, requests } = repoAnswering(undefined, false);
    const saving = repo.save(STEP, { keepalive: true });
    await expect(saving).rejects.toThrow('No se pudo guardar tu avance (no session).');
    expect(await saving.catch((e: unknown) => e instanceof StepRefusedError)).toBe(false);
    expect(requests).toEqual([]);
  });

  it.each([
    [400, '22023', true],
    [403, '42501', true],
    [409, '23505', true],
    [413, undefined, true],
    [400, undefined, false],
    [401, 'PGRST301', false],
    [403, undefined, false],
    [404, 'PGRST202', false],
    [404, undefined, false],
    [429, undefined, false],
    [503, '57P01', false],
  ])(
    'a save answered %i with the code %s is refused for good: %s',
    async (status, code, forGood) => {
      const { repo } = repoAnswering(() => ({ status, body: { message: 'no', code } }));
      const saving = repo.save(STEP);
      await expect(saving).rejects.toThrow('No se pudo guardar tu avance (no).');
      expect(await saving.catch((e: unknown) => e instanceof StepRefusedError)).toBe(forGood);
    },
  );

  it('a save that gets no answer is not refused for good', async () => {
    const { repo } = repoAnswering(() => {
      throw new TypeError('Failed to fetch');
    });
    const saving = repo.save(STEP);
    await expect(saving).rejects.toThrow(
      'No se pudo guardar tu avance (TypeError: Failed to fetch).',
    );
    expect(await saving.catch((e: unknown) => e instanceof StepRefusedError)).toBe(false);
  });

  it('the open rounds, as the app names them', async () => {
    const { repo, requests } = giving([
      { quiz_id: 'q', section_id: 's', answered: 2, question_count: 9, updated_at: 't' },
    ]);
    expect(await repo.openRounds()).toEqual([
      { quizId: 'q', sectionId: 's', answered: 2, questionCount: 9, updatedAt: 't' },
    ]);
    expect(asked(requests)).toEqual([['read_open_rounds', { limit: OPEN_ROUNDS }]]);
  });

  it.each([
    ['load', 'No se pudo leer tu avance (caída).'],
    ['openRounds', 'No se pudo leer tus tests (caída).'],
    ['questionStatus', 'No se pudo leer tus preguntas (caída).'],
  ] as const)('a failure of %s says what could not be done and why', async (what, message) => {
    const { repo } = repoAnswering(() => refusal('P0001', 'caída'));
    const run = () => (what === 'openRounds' ? repo.openRounds() : repo[what]('q'));
    await expect(run()).rejects.toThrow(message);
  });
});

/** The rounds and the answers, each with its own answer. */
const historyRepo = (rounds: DataAnswer, answers: DataAnswer) =>
  repoAnswering((r) => (r.name === 'read_quiz_rounds' ? rounds : answers));

describe('a section’s history', () => {
  const round = {
    id: 'r1',
    origin: 'cover',
    question_count: 10,
    answered: 3,
    correct: 2,
    status: 'finished',
    started_at: '2026-11-02T10:00:00+00:00',
    finished_at: '2026-11-02T10:05:00+00:00',
  };
  const answer = {
    round_id: 'r1',
    question_id: 'T-1',
    position: 0,
    correct: true,
    answered_at: '2026-11-02T10:01:00+00:00',
    question_version: 2,
    score: null,
  };

  it('its last rounds and answers as the app names them, with the score only when there is one', async () => {
    const { repo, requests } = historyRepo(
      { body: [round, { ...round, id: 'r2', status: 'active', finished_at: null }] },
      { body: [answer, { ...answer, position: 1, score: 0.5 }] },
    );
    const named = {
      roundId: 'r1',
      questionId: 'T-1',
      position: 0,
      correct: true,
      answeredAt: '2026-11-02T10:01:00.000Z',
      questionVersion: 2,
    };
    expect(await repo.history('q', 'write')).toStrictEqual({
      rounds: [
        {
          id: 'r1',
          origin: 'cover',
          questionCount: 10,
          answered: 3,
          correct: 2,
          status: 'finished',
          startedAt: '2026-11-02T10:00:00.000Z',
          finishedAt: '2026-11-02T10:05:00.000Z',
        },
        expect.objectContaining({ id: 'r2', status: 'active', finishedAt: null }),
      ],
      answers: [named, { ...named, position: 1, score: 0.5 }],
    });
    const section = { quiz_id: 'q', section_id: 'write' };
    expect(asked(requests)).toEqual([
      ['read_quiz_rounds', { ...section, limit: HISTORY_ROUNDS }],
      ['read_quiz_answers', { ...section, limit: HISTORY_ANSWERS }],
    ]);
  });

  it.each(['rounds', 'answers'])('a failure of the read of the %s says so', async (which) => {
    const down = refusal('P0001', 'caída');
    const { repo } = historyRepo(
      which === 'rounds' ? down : { body: [] },
      which === 'answers' ? down : { body: [] },
    );
    await expect(repo.history('q', 's')).rejects.toThrow('No se pudo leer tus rondas (caída).');
  });
});
