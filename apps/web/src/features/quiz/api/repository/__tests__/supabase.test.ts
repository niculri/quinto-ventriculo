// Tests the test progress read from and saved to the users database: the rows as the app's, and each failure in words.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HISTORY_ANSWERS, HISTORY_ROUNDS, OPEN_ROUNDS, StepRefusedError } from '../model';
import { supabaseQuizRepository } from '../supabase';

type Result = { data: unknown; error: { message: string } | null; status?: number };

/** A session that never changes: nobody signed in. */
const auth = { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) };

function fakeClient(result: Result) {
  const calls: unknown[][] = [];
  const query = {
    select: (...a: unknown[]) => (calls.push(['select', ...a]), query),
    eq: (...a: unknown[]) => (
      calls.push(['eq', ...a]), Object.assign(Promise.resolve(result), query)
    ),
    gt: (...a: unknown[]) => (calls.push(['gt', ...a]), query),
    order: (...a: unknown[]) => (calls.push(['order', ...a]), query),
    limit: async (...a: unknown[]) => (calls.push(['limit', ...a]), result),
  };
  const client = {
    auth,
    from: (table: string) => (calls.push(['from', table]), query),
    rpc: async (fn: string, args: unknown) => (calls.push(['rpc', fn, args]), result),
  };
  return { client: client as unknown as Parameters<typeof supabaseQuizRepository>[0], calls };
}

describe('supabaseQuizRepository', () => {
  it('reads a test’s sections from its rows', async () => {
    const { client, calls } = fakeClient({
      data: [
        { section_id: 's', preferences: { groups: ['01'] }, round: { id: 'r' }, updated_at: 't' },
      ],
      error: null,
    });
    expect(await supabaseQuizRepository(client).load('q')).toEqual({
      s: { preferences: { groups: ['01'] }, round: { id: 'r' }, updatedAt: 't' },
    });
    expect(calls).toContainEqual(['eq', 'quiz_id', 'q']);
  });

  it('the state of a test’s questions from quiz_question_status(), as the app names it', async () => {
    const { client, calls } = fakeClient({
      data: [['q1', 2, 3, false, true, true]],
      error: null,
    });
    expect(await supabaseQuizRepository(client).questionStatus('t')).toEqual([
      {
        questionId: 'q1',
        version: 2,
        attempts: 3,
        firstCorrect: false,
        lastCorrect: true,
        everWrong: true,
      },
    ]);
    expect(calls).toEqual([['rpc', 'quiz_question_status', { p_quiz_id: 't' }]]);
    const failing = fakeClient({ data: null, error: { message: 'caída' } });
    await expect(supabaseQuizRepository(failing.client).questionStatus('t')).rejects.toThrow(
      'No se pudo leer tus preguntas (caída).',
    );
  });

  it('no rows is no progress', async () => {
    const { client } = fakeClient({ data: null, error: null });
    expect(await supabaseQuizRepository(client).load('q')).toEqual({});
    expect(await supabaseQuizRepository(client).openRounds()).toEqual([]);
    expect(await supabaseQuizRepository(client).questionStatus('q')).toEqual([]);
  });

  it('saves a step whole through save_quiz_progress()', async () => {
    const { client, calls } = fakeClient({ data: null, error: null });
    await supabaseQuizRepository(client).save({ quizId: 'q', sectionId: 's', round: null });
    expect(calls).toEqual([
      ['rpc', 'save_quiz_progress', { p: { quizId: 'q', sectionId: 's', round: null } }],
    ]);
  });

  describe('a step sent as the page hides', () => {
    const PROJECT = { url: 'https://users.example.test//', key: 'anon-key' };
    const STEP = { quizId: 'q', sectionId: 's', round: null };

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    /** A client that tells the repository, as Supabase does, who is signed in. */
    function signedIn(token: string | null) {
      const { client, calls } = fakeClient({ data: null, error: null });
      const session = token ? { access_token: token, user: { id: 'u1' } } : null;
      Object.assign(client, {
        auth: {
          onAuthStateChange: (listen: (event: string, session: unknown) => void) => {
            listen('SIGNED_IN', session);
            return { data: { subscription: { unsubscribe: () => {} } } };
          },
        },
      });
      return { client, calls };
    }
    const fetching = (status: number) => {
      const fetch = vi.fn(async () => new Response(null, { status }));
      vi.stubGlobal('fetch', fetch);
      return fetch;
    };

    it('goes by fetch with `keepalive`, with the student’s token, and not through the client', async () => {
      const fetch = fetching(204);
      const { client, calls } = signedIn('tok');
      await supabaseQuizRepository(client, PROJECT).save(STEP, { keepalive: true });
      expect(calls).toEqual([]);
      expect(fetch).toHaveBeenCalledWith(
        'https://users.example.test/rest/v1/rpc/save_quiz_progress',
        {
          method: 'POST',
          keepalive: true,
          headers: {
            apikey: 'anon-key',
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ p: STEP }),
        },
      );
    });

    it.each([
      [400, true],
      [503, false],
    ])('a reply %i is a failure, refused for good: %s', async (status, forGood) => {
      fetching(status);
      const { client } = signedIn('tok');
      const saving = supabaseQuizRepository(client, PROJECT).save(STEP, { keepalive: true });
      await expect(saving).rejects.toThrow(`No se pudo guardar tu avance (${status}).`);
      expect(await saving.catch((e: unknown) => e instanceof StepRefusedError)).toBe(forGood);
    });

    it('goes through the client when there is no project, no session or too much to send', async () => {
      const fetch = fetching(204);
      const noProject = signedIn('tok');
      await supabaseQuizRepository(noProject.client).save(STEP, { keepalive: true });
      const noSession = signedIn(null);
      await supabaseQuizRepository(noSession.client, PROJECT).save(STEP, { keepalive: true });
      const large = signedIn('tok');
      await supabaseQuizRepository(large.client, PROJECT).save(
        { ...STEP, preferences: { text: 'x'.repeat(61_000) } },
        { keepalive: true },
      );
      for (const { calls } of [noProject, noSession, large]) {
        expect(calls.map((c) => c[0])).toEqual(['rpc']);
      }
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  it.each([
    [400, true],
    [403, true],
    [413, true],
    [401, false],
    [408, false],
    [429, false],
    [503, false],
    [0, false],
  ])('a save the database answers with %i is refused for good: %s', async (status, forGood) => {
    const { client } = fakeClient({ data: null, error: { message: 'no' }, status });
    const saving = supabaseQuizRepository(client).save({
      quizId: 'q',
      sectionId: 's',
      round: null,
    });
    await expect(saving).rejects.toThrow('No se pudo guardar tu avance (no).');
    expect(await saving.catch((e: unknown) => e instanceof StepRefusedError)).toBe(forGood);
  });

  it('the open rounds: active, with an answer, the latest first, as the app names them', async () => {
    const { client, calls } = fakeClient({
      data: [{ quiz_id: 'q', section_id: 's', answered: 2, question_count: 9, updated_at: 't' }],
      error: null,
    });
    expect(await supabaseQuizRepository(client).openRounds()).toEqual([
      { quizId: 'q', sectionId: 's', answered: 2, questionCount: 9, updatedAt: 't' },
    ]);
    expect(calls.slice(1)).toEqual([
      ['select', 'quiz_id, section_id, answered, question_count, updated_at'],
      ['eq', 'status', 'active'],
      ['gt', 'answered', 0],
      ['order', 'updated_at', { ascending: false }],
      ['limit', OPEN_ROUNDS],
    ]);
  });

  it.each([
    ['load', 'No se pudo leer tu avance (caída).'],
    ['save', 'No se pudo guardar tu avance (caída).'],
    ['openRounds', 'No se pudo leer tus tests (caída).'],
  ] as const)('a failure of %s says what could not be done and why', async (what, message) => {
    const { client } = fakeClient({ data: null, error: { message: 'caída' } });
    const repo = supabaseQuizRepository(client);
    const run = () =>
      what === 'save'
        ? repo.save({ quizId: 'q', sectionId: 's', round: null })
        : what === 'load'
          ? repo.load('q')
          : repo.openRounds();
    await expect(run()).rejects.toThrow(message);
  });
});

/** quiz_rounds and quiz_answers, each with its own answer. */
function historyClient(rounds: Result, answers: Result) {
  const calls: unknown[][] = [];
  const query = (result: Result) => {
    const q = {
      select: (...a: unknown[]) => (calls.push(['select', ...a]), q),
      eq: (...a: unknown[]) => (calls.push(['eq', ...a]), q),
      gt: (...a: unknown[]) => (calls.push(['gt', ...a]), q),
      order: (...a: unknown[]) => (calls.push(['order', ...a]), q),
      limit: async (...a: unknown[]) => (calls.push(['limit', ...a]), result),
    };
    return q;
  };
  const client = {
    auth,
    from: (table: string) => (
      calls.push(['from', table]), query(table === 'quiz_rounds' ? rounds : answers)
    ),
  };
  return { client: client as unknown as Parameters<typeof supabaseQuizRepository>[0], calls };
}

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
  };

  it('its last rounds with an answer and its last answers, the latest first, as the app names them', async () => {
    const { client, calls } = historyClient(
      { data: [round, { ...round, id: 'r2', status: 'active', finished_at: null }], error: null },
      { data: [answer], error: null },
    );
    expect(await supabaseQuizRepository(client).history('q', 'write')).toEqual({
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
      answers: [
        {
          roundId: 'r1',
          questionId: 'T-1',
          position: 0,
          correct: true,
          answeredAt: '2026-11-02T10:01:00.000Z',
          questionVersion: 2,
        },
      ],
    });
    expect(calls).toContainEqual(['gt', 'answered', 0]);
    expect(calls).toContainEqual(['limit', HISTORY_ROUNDS]);
    expect(calls).toContainEqual(['limit', HISTORY_ANSWERS]);
    expect(calls).toContainEqual(['order', 'answered_at', { ascending: false }]);
  });

  it('no rows is no history, and a failure of either read says so', async () => {
    const none = historyClient({ data: null, error: null }, { data: null, error: null });
    expect(await supabaseQuizRepository(none.client).history('q', 's')).toEqual({
      rounds: [],
      answers: [],
    });
    const down = { data: null, error: { message: 'caída' } };
    for (const [a, b] of [
      [down, { data: [], error: null }],
      [{ data: [], error: null }, down],
    ] as const) {
      await expect(
        supabaseQuizRepository(historyClient(a, b).client).history('q', 's'),
      ).rejects.toThrow('No se pudo leer tus rondas (caída).');
    }
  });
});
