// Tests for the QV-F012 «Costos de AWS» admin section.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { AwsCostsReport } from '@qv/schema';
import { ApiClientContext } from '../../../../../shared/hooks/useApi';
import { fakeApi } from '../../../../../test/fakes/api';
import { AwsCostsGroup } from '../AwsCostsGroup';

function renderGroup(awsCosts: () => Promise<AwsCostsReport>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const api = fakeApi({ awsCosts });
  return render(
    <QueryClientProvider client={client}>
      <ApiClientContext value={api}>
        <AwsCostsGroup />
      </ApiClientContext>
    </QueryClientProvider>,
  );
}

describe('AwsCostsGroup', () => {
  it('shows empty state without forecast and refetches on click', async () => {
    const fetcher = vi.fn(
      async (): Promise<AwsCostsReport> => ({
        generatedAt: '2027-01-01T12:00:00Z',
        currency: 'USD',
        monthLabel: '2027-01',
        budgetUsd: 80,
        monthToDateUsd: 0,
        forecastUsd: null,
        previousMonthUsd: 59,
        services: [],
      }),
    );
    renderGroup(fetcher);
    expect(screen.getByText(/Cargando costos de AWS/)).toBeInTheDocument();
    expect(await screen.findByText('Sin proyección todavía')).toBeInTheDocument();
    expect(screen.getByText(/Sin cargos registrados/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Actualizar costos' }));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('shows service breakdown and budget warning when projected spend is >= 80%', async () => {
    renderGroup(async () => ({
      generatedAt: '2027-01-20T12:00:00Z',
      currency: 'USD',
      monthLabel: '2027-01',
      budgetUsd: 80,
      monthToDateUsd: 50,
      forecastUsd: 70,
      previousMonthUsd: 61,
      services: [
        { service: 'Amazon EC2', amountUsd: 30 },
        { service: 'Amazon RDS', amountUsd: 20 },
      ],
    }));
    expect(await screen.findByText(/Cerca o sobre el tope mensual/)).toBeInTheDocument();
    expect(screen.getByText('Amazon EC2')).toBeInTheDocument();
    expect(screen.getByText('60 %')).toBeInTheDocument();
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
