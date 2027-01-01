// Tests for the C12 «Descargas y actividad inusual» admin section.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { AccessAuditReport } from '@qv/schema';
import { ApiClientContext } from '../../../../../shared/hooks/useApi';
import { fakeApi } from '../../../../../test/fakes/api';
import { AccessAuditGroup } from '../AccessAuditGroup';

function renderGroup(accessAudit: () => Promise<AccessAuditReport>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const api = fakeApi({ accessAudit });
  return render(
    <QueryClientProvider client={client}>
      <ApiClientContext value={api}>
        <AccessAuditGroup />
      </ApiClientContext>
    </QueryClientProvider>,
  );
}

const baseAccount = {
  userId: 'u1',
  email: 'ana@ug.uchile.cl',
  today: 12,
  last7d: 40,
  notes: 10,
  decks: 5,
  cards: 15,
  quizzes: 4,
  plates: 6,
  media: 0,
  lastAt: '2027-01-01T12:00:00Z',
  flagged: false,
};

describe('AccessAuditGroup', () => {
  it('shows all-clear and empty message when there are no downloads yet', async () => {
    const fetcher = vi.fn(
      async (): Promise<AccessAuditReport> => ({
        generatedAt: '2027-01-01T12:00:00Z',
        thresholds: { daily: 120, weekly: 500 },
        flagged: [],
        top: [],
      }),
    );
    renderGroup(fetcher);
    expect(screen.getByText(/Cargando registro de descargas/)).toBeInTheDocument();
    expect(
      await screen.findByText(/Sin actividad inusual en los últimos 7 días/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Sin descargas registradas/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Actualizar descargas' }));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('highlights flagged accounts with warning banner and badge (singular and plural)', async () => {
    const flaggedOne = {
      ...baseAccount,
      userId: 'u2',
      email: 'bot@ug.uchile.cl',
      today: 150,
      flagged: true,
    };
    const { unmount } = renderGroup(async () => ({
      generatedAt: '2027-01-01T12:00:00Z',
      thresholds: { daily: 120, weekly: 500 },
      flagged: [flaggedOne],
      top: [flaggedOne, baseAccount],
    }));
    expect(await screen.findByText(/1 cuenta superó el umbral/)).toBeInTheDocument();
    expect(screen.getByText('bot@ug.uchile.cl')).toBeInTheDocument();
    expect(screen.getByText('Inusual')).toBeInTheDocument();
    expect(screen.getByText('ana@ug.uchile.cl')).toBeInTheDocument();
    unmount();

    const flaggedTwo = { ...flaggedOne, userId: 'u3', email: 'bot2@ug.uchile.cl' };
    renderGroup(async () => ({
      generatedAt: '2027-01-01T12:00:00Z',
      thresholds: { daily: 120, weekly: 500 },
      flagged: [flaggedOne, flaggedTwo],
      top: [flaggedOne, flaggedTwo],
    }));
    expect(await screen.findByText(/2 cuentas superaron el umbral/)).toBeInTheDocument();
  });

  it('shows retry notice when loading fails', async () => {
    let calls = 0;
    renderGroup(async () => {
      calls += 1;
      throw new Error('sin red');
    });
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    await userEvent.click(retry);
    expect(calls).toBe(2);
  });
});
