// Tests for the AWS Cost Explorer adapter (QV-F012): MTD services, previous month, forecast, and 6 h cache.
import { describe, expect, it, vi } from 'vitest';
import { awsCostExplorer } from '../costExplorer';

describe('awsCostExplorer', () => {
  it('aggregates MTD services, previous month, forecast, and caches for 6 hours', async () => {
    let t = new Date('2027-01-15T12:00:00Z');
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ResultsByTime: [
          {
            Groups: [
              { Keys: ['Amazon RDS'], Metrics: { UnblendedCost: { Amount: '14.256' } } },
              { Keys: ['Amazon EC2'], Metrics: { UnblendedCost: { Amount: '18.50' } } },
              { Keys: ['Zero'], Metrics: { UnblendedCost: { Amount: '0' } } },
              { Metrics: { UnblendedCost: { Amount: '1.10' } } },
            ],
          },
        ],
      })
      .mockResolvedValueOnce({
        ResultsByTime: [{ Total: { UnblendedCost: { Amount: '61.42' } } }],
      })
      .mockResolvedValueOnce({
        Total: { Amount: '64.90' },
      });

    const reader = awsCostExplorer({ client: { send }, now: () => t });
    const first = await reader.read();
    expect(first).toEqual({
      generatedAt: '2027-01-15T12:00:00.000Z',
      currency: 'USD',
      monthLabel: '2027-01',
      budgetUsd: 80,
      monthToDateUsd: 33.86,
      forecastUsd: 64.9,
      previousMonthUsd: 61.42,
      services: [
        { service: 'Amazon EC2', amountUsd: 18.5 },
        { service: 'Amazon RDS', amountUsd: 14.26 },
        { service: 'Otros', amountUsd: 1.1 },
      ],
    });
    expect(send).toHaveBeenCalledTimes(3);

    // Within 6 hours: returns cached report without calling Cost Explorer again.
    t = new Date('2027-01-15T17:00:00Z');
    expect(await reader.read()).toEqual(first);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('handles missing forecast (last day of month or forecast error) gracefully', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('not enough data'));

    const reader = awsCostExplorer({
      client: { send },
      budgetUsd: 100,
      now: () => new Date('2027-01-01T10:00:00Z'),
    });
    const report = await reader.read();
    expect(report).toMatchObject({
      budgetUsd: 100,
      monthToDateUsd: 0,
      previousMonthUsd: 0,
      forecastUsd: null,
      services: [],
    });

    const lastDaySend = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({});
    const lastDay = awsCostExplorer({
      client: { send: lastDaySend },
      now: () => new Date('2027-01-31T10:00:00Z'),
    });
    expect((await lastDay.read()).forecastUsd).toBeNull();
    expect(lastDaySend).toHaveBeenCalledTimes(2);

    const defaultNowSend = vi.fn().mockResolvedValue({});
    expect((await awsCostExplorer({ client: { send: defaultNowSend } }).read()).currency).toBe(
      'USD',
    );
  });
});
