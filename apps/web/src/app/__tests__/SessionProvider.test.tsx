// Tests how the page's session follows the auth service: a failed read is signed out, an account outside the domain
// is signed out with its notice (which a later sign-out keeps), and nothing happens after the page left.
import { nextTurn } from '@qv/test-setup/wait';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SessionServiceContext } from '../../features/session/api/context';
import type { Session, SessionService } from '../../features/session/api/service';
import { useSession } from '../../features/session/context';
import { DOMAIN_NOTICE } from '../../features/session/model/notices';
import { StepSaver } from '../../features/quiz/api/StepSaver';
import type { QuizRepository } from '../../features/quiz/api/repository';
import { waitOnLeaving } from '../../features/study/api/SaveQueue';
import { fakeSession } from '../../test/fakes/session';
import { SESSION_ANA } from '../../test/fixtures/session';
import { SessionProvider } from '../SessionProvider';

function Show() {
  const session = useSession();
  const { state } = session;
  return (
    <>
      <p>
        {state.status}
        {state.status === 'signed-out' && state.notice ? ` · ${state.notice}` : ''}
      </p>
      <button type="button" onClick={() => void session.signIn()}>
        in
      </button>
      <button type="button" onClick={() => void session.signOut()}>
        out
      </button>
    </>
  );
}

function mount(service: SessionService, client = new QueryClient()) {
  return render(
    <SessionServiceContext value={service}>
      <QueryClientProvider client={client}>
        <SessionProvider>
          <Show />
        </SessionProvider>
      </QueryClientProvider>
    </SessionServiceContext>,
  );
}

const OUTSIDE: Session = { ...SESSION_ANA, user: { ...SESSION_ANA.user, email: 'ana@gmail.com' } };

describe('SessionProvider', () => {
  it('a session that cannot be read is signed out, without a notice', async () => {
    mount({ ...fakeSession(null), current: () => Promise.reject(new Error('offline')) });
    expect(await screen.findByText('signed-out')).toBeInTheDocument();
  });

  it('an account outside the domain is signed out with its notice, which the sign-out after keeps', async () => {
    const service = fakeSession(OUTSIDE);
    const signOut = vi.spyOn(service, 'signOut');
    mount(service);
    expect(await screen.findByText(`signed-out · ${DOMAIN_NOTICE}`)).toBeInTheDocument();
    expect(signOut).toHaveBeenCalledTimes(1);
    await act(() => service.signOut());
    expect(screen.getByText(`signed-out · ${DOMAIN_NOTICE}`)).toBeInTheDocument();
  });

  it('signing in goes home by default; signing out also empties the cached reads', async () => {
    const user = userEvent.setup();
    const service = fakeSession(SESSION_ANA);
    const client = new QueryClient();
    client.setQueryData(['x'], 1);
    mount(service, client);
    expect(await screen.findByText('signed-in')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'in' }));
    expect(service.signIns).toEqual(['/home']);
    await user.click(screen.getByRole('button', { name: 'out' }));
    expect(await screen.findByText('signed-out')).toBeInTheDocument();
    expect(client.getQueryData(['x'])).toBeUndefined();
  });

  it('once signed out, the browser keeps nothing a student wrote in a test', async () => {
    const user = userEvent.setup();
    localStorage.setItem('qv-quiz-drafts:q/s', '{"roundId":"r","drafts":{}}');
    mount(fakeSession(SESSION_ANA));
    expect(await screen.findByText('signed-in')).toBeInTheDocument();
    expect(localStorage.getItem('qv-quiz-drafts:q/s')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'out' }));
    expect(await screen.findByText('signed-out')).toBeInTheDocument();
    expect(localStorage.getItem('qv-quiz-drafts:q/s')).toBeNull();
  });

  it('signing out first saves a test’s answers still waiting, with the session that gave them', async () => {
    const user = userEvent.setup();
    const order: string[] = [];
    const base = fakeSession(SESSION_ANA);
    const service: SessionService = {
      ...base,
      signOut: async () => {
        order.push('signed out');
        await base.signOut();
      },
    };
    const repository: QuizRepository = {
      owner: () => (order.includes('signed out') ? null : 'ana'),
      load: async () => ({}),
      save: async (step) => {
        order.push(`saved as ${repository.owner() ?? 'nobody'} ${String(step.round)}`);
      },
      openRounds: async () => [],
      history: async () => ({ rounds: [], answers: [] }),
      questionStatus: async () => [],
    };
    new StepSaver(repository).push({ quizId: 'q', sectionId: 's', round: 'a' });
    mount(service);
    expect(await screen.findByText('signed-in')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'out' }));
    expect(await screen.findByText('signed-out')).toBeInTheDocument();
    expect(order).toEqual(['saved as ana a', 'signed out']);
  });

  it('clears cached queries when another user signs in and waits for study saves on sign-out', async () => {
    let listener: ((s: Session | null) => void) | null = null;
    const base = fakeSession(SESSION_ANA);
    const service: SessionService = {
      ...base,
      subscribe: (fn) => {
        listener = fn;
        return base.subscribe(fn);
      },
    };
    const client = new QueryClient();
    client.setQueryData(['private'], 'ana');
    mount(service, client);
    expect(await screen.findByText('signed-in')).toBeInTheDocument();
    await act(async () => {
      listener?.({ ...SESSION_ANA, user: { ...SESSION_ANA.user, id: 'other-user' } });
    });
    expect(client.getQueryData(['private'])).toBeUndefined();
    let finishSave!: () => void;
    waitOnLeaving(
      new Promise<void>((r) => {
        finishSave = r;
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'out' }));
    await nextTurn();
    finishSave();
    expect(await screen.findByText('signed-out')).toBeInTheDocument();
    await act(async () => {
      listener?.(SESSION_ANA);
    });
    client.setQueryData(['private'], 'ana-again');
    await act(async () => {
      listener?.(null);
    });
    expect(client.getQueryData(['private'])).toBeUndefined();
  });

  it('a session that arrives after the page left signs nobody out', async () => {
    let arrive: (s: Session) => void = () => undefined;
    const service = fakeSession(null);
    const signOut = vi.spyOn(service, 'signOut');
    const { unmount } = mount({
      ...service,
      current: () => new Promise<Session>((r) => (arrive = r)),
    });
    unmount();
    arrive(OUTSIDE);
    await nextTurn();
    expect(signOut).not.toHaveBeenCalled();
  });
});
