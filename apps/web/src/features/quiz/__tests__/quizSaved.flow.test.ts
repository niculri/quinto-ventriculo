// Tests what a practice test page reads of a round saved: what another tab or device did since, the steps still being
// saved when the page is left, and a round that comes back without a question the author removed.
import { nextTurn } from '@qv/test-setup/wait';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import type { QuizSectionDetail } from '@qv/schema';
import { fakeApi } from '../../../test/fakes/api';
import { QUIZ } from '../../../test/fixtures/quiz';
import { renderApp } from '../../../test/render';
import { memoryStorage } from '../../../test/storage';
import { pageHides } from '../../../test/pageHides';
import { quizKeys } from '../api/queries';
import { answersOf, localQuizRepository } from '../api/repository';
import type { QuizRepository, QuizStep } from '../api/repository';

const COURSE = '/semesters/2/courses/biologia-celular';
const TAB = `${COURSE}/tests/certamen-2/practica/pautas`;
const IN_ROUND = { pathname: TAB, state: { inRound: true } };

type User = ReturnType<typeof userEvent.setup>;

function recording(storage: Storage, save?: (s: QuizStep) => Promise<void>) {
  const inner = localQuizRepository(storage);
  const steps: QuizStep[] = [];
  const repo: QuizRepository = {
    ...inner,
    save: async (s) => {
      steps.push(structuredClone(s));
      if (save) await save(s);
      await inner.save(s);
    },
  };
  return { repo, steps };
}

const question = (name: string) => screen.findByRole('heading', { level: 2, name });
/** The repository in memory takes within the turn what was sent to it. */
const settle = () => act(nextTurn);

async function choose(user: User, name: RegExp) {
  const list = within(await screen.findByRole('list', { name: 'Alternativas' }));
  await user.click(list.getByRole('button', { name }));
  await user.click(screen.getByRole('button', { name: /^(Siguiente|Ver resultado)$/ }));
}

/** Starts the tab's round and answers its first question well: the next one is on screen. */
async function firstAnswered(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Comenzar' }));
  await choose(user, /Splicing alternativo/);
  await question('¿Dónde se une TBP?');
}

describe('a round saved, read again', () => {
  it('opening the test again reads what another device did since', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const here = renderApp(TAB, { quiz: localQuizRepository(storage) });
    await firstAnswered(user);
    await act(() => here.router.navigate(COURSE));
    await settle();

    const there = renderApp(IN_ROUND, { quiz: localQuizRepository(storage) });
    await choose(user, /A la caja TATA/);
    await question('¿Qué es la lámina?');
    there.unmount();
    await settle();

    await act(() => here.router.navigate(TAB, { state: { inRound: true } }));
    expect(await question('¿Qué es la lámina?')).toBeInTheDocument();
    expect(screen.getByLabelText('2 buenas y 0 malas')).toBeInTheDocument();
  });

  it('waits for the steps still being saved when the page was left', async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const { repo } = recording(memoryStorage(), () => gate);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const page = renderApp(TAB, { quiz: repo, queryClient });
    await firstAnswered(user);
    await act(() => page.router.navigate(COURSE));
    await act(() => page.router.navigate(TAB, { state: { inRound: true } }));
    // Everything else the page reads has arrived: only the round saved is left, waiting for the save.
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    await settle();
    expect(queryClient.isFetching({ queryKey: quizKeys.saved(QUIZ.id), exact: true })).toBe(1);
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    release();
    expect(await question('¿Dónde se une TBP?')).toBeInTheDocument();
    expect(screen.getByLabelText('1 buenas y 0 malas')).toBeInTheDocument();
  });

  it('with steps that cannot be saved, keeps the round on screen instead of the one saved', async () => {
    const user = userEvent.setup();
    let fail = false;
    const { repo } = recording(memoryStorage(), async () => {
      if (fail) throw new Error('sin conexión');
    });
    const page = renderApp(TAB, { quiz: repo });
    await user.click(await screen.findByRole('button', { name: 'Comenzar' }));
    await question('¿Qué muestra el gel?');
    await settle();
    fail = true;
    await choose(user, /Splicing alternativo/);
    await question('¿Dónde se une TBP?');
    await act(() => page.router.navigate(COURSE));
    await act(() => page.router.navigate(TAB, { state: { inRound: true } }));
    expect(
      await screen.findByRole(
        'heading',
        { level: 2, name: '¿Dónde se une TBP?' },
        { timeout: 8_000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('1 buenas y 0 malas')).toBeInTheDocument();
  }, 15_000);
});

describe('a round restored without a question the author removed', () => {
  it('takes the answers it kept to its new id: its figures and history count them', async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const { repo, steps } = recording(storage);
    const first = renderApp(TAB, { quiz: repo });
    await firstAnswered(user);
    await choose(user, /Al ribosoma/);
    await question('¿Qué es la lámina?');
    first.unmount();
    await settle();
    const oldId = steps.at(-1)!.roundInfo!.id;

    const base = fakeApi();
    const api = fakeApi({
      quizSection: async (id, section, signal) => {
        const detail = await base.quizSection(id, section, signal);
        return withoutQuestion(detail, 'D-p01-03');
      },
    });
    renderApp(IN_ROUND, { quiz: repo, api });
    expect(await question('¿Qué es la lámina?')).toBeInTheDocument();
    expect(screen.getByLabelText('0 buenas y 1 malas')).toBeInTheDocument();
    await choose(user, /Filamentos intermedios/);
    await pageHides();
    await waitFor(() =>
      expect(steps.flatMap(answersOf).some((a) => a.questionId === 'A-p04-36')).toBe(true),
    );

    const moving = steps.filter((s) => s.moved);
    expect(moving).toHaveLength(1);
    expect(moving[0]!.moved).toEqual({ fromRound: oldId, positions: [[1, 0]] });
    expect(moving[0]!.roundInfo!.id).not.toBe(oldId);
    const history = await repo.history(QUIZ.id, 'pautas');
    expect(history.rounds.map((r) => [r.id === oldId, r.answered, r.correct])).toEqual(
      expect.arrayContaining([
        [true, 1, 1],
        [false, 2, 1],
      ]),
    );
  });
});

function withoutQuestion(detail: QuizSectionDetail, id: string): QuizSectionDetail {
  return {
    ...detail,
    groups: detail.groups.map((g) => ({ ...g, questions: g.questions.filter((q) => q.id !== id) })),
  };
}
