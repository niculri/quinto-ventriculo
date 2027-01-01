// Reads month-to-date, previous month, and forecasted AWS costs via Cost Explorer (us-east-1), cached 6 h (QV-F012).
import {
  CostExplorerClient,
  GetCostAndUsageCommand,
  GetCostForecastCommand,
} from '@aws-sdk/client-cost-explorer';
import type { AwsCostsReport } from '@qv/schema/http';
import type { AwsCostsReader } from '../../ports/awsCosts';

const DEFAULT_BUDGET_USD = 80;
const CACHE_TTL_MS = 6 * 3_600_000;

interface CostExplorerSender {
  send(command: unknown): Promise<unknown>;
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const parseUsd = (raw: string | undefined) => Math.max(0, Math.round(Number(raw ?? 0) * 100) / 100);

function dateRanges(now: Date) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const monthStart = new Date(Date.UTC(y, m, 1));
  const nextMonthStart = new Date(Date.UTC(y, m + 1, 1));
  const prevMonthStart = new Date(Date.UTC(y, m - 1, 1));
  const today = new Date(Date.UTC(y, m, now.getUTCDate()));
  const tomorrow = new Date(Date.UTC(y, m, now.getUTCDate() + 1));
  return {
    monthLabel: `${y}-${String(m + 1).padStart(2, '0')}`,
    monthStart: isoDate(monthStart),
    nextMonthStart: isoDate(nextMonthStart),
    prevMonthStart: isoDate(prevMonthStart),
    today: isoDate(today),
    tomorrow: isoDate(tomorrow),
  };
}

interface CostUsageResult {
  ResultsByTime?: {
    Total?: { UnblendedCost?: { Amount?: string; Unit?: string } };
    Groups?: { Keys?: string[]; Metrics?: { UnblendedCost?: { Amount?: string } } }[];
  }[];
}

interface ForecastResult {
  Total?: { Amount?: string };
}

export function awsCostExplorer(
  op: { client?: CostExplorerSender; budgetUsd?: number; now?: () => Date } = {},
): AwsCostsReader {
  /* v8 ignore next -- default SDK client used in AWS runtime */
  const client: CostExplorerSender = op.client ?? new CostExplorerClient({ region: 'us-east-1' });
  const budgetUsd = op.budgetUsd ?? DEFAULT_BUDGET_USD;
  const now = op.now ?? (() => new Date());
  let cached: { at: number; report: AwsCostsReport } | null = null;

  return {
    async read() {
      const current = now();
      if (cached && current.getTime() - cached.at < CACHE_TTL_MS) return cached.report;

      const r = dateRanges(current);
      const [mtdRes, prevRes, forecastRes] = await Promise.all([
        client.send(
          new GetCostAndUsageCommand({
            TimePeriod: { Start: r.monthStart, End: r.tomorrow },
            Granularity: 'MONTHLY',
            Metrics: ['UnblendedCost'],
            GroupBy: [{ Type: 'DIMENSION', Key: 'SERVICE' }],
          }),
        ) as Promise<CostUsageResult>,
        client.send(
          new GetCostAndUsageCommand({
            TimePeriod: { Start: r.prevMonthStart, End: r.monthStart },
            Granularity: 'MONTHLY',
            Metrics: ['UnblendedCost'],
          }),
        ) as Promise<CostUsageResult>,
        r.tomorrow < r.nextMonthStart
          ? (client
              .send(
                new GetCostForecastCommand({
                  TimePeriod: { Start: r.tomorrow, End: r.nextMonthStart },
                  Granularity: 'MONTHLY',
                  Metric: 'UNBLENDED_COST',
                }),
              )
              .catch(() => null) as Promise<ForecastResult | null>)
          : Promise.resolve(null),
      ]);

      const groups = mtdRes.ResultsByTime?.[0]?.Groups ?? [];
      const services = groups
        .map((g) => ({
          service: g.Keys?.[0] ?? 'Otros',
          amountUsd: parseUsd(g.Metrics?.UnblendedCost?.Amount),
        }))
        .filter((s) => s.amountUsd > 0)
        .sort((a, b) => b.amountUsd - a.amountUsd);

      const monthToDateUsd =
        Math.round(services.reduce((sum, s) => sum + s.amountUsd, 0) * 100) / 100;
      const previousMonthUsd = parseUsd(prevRes.ResultsByTime?.[0]?.Total?.UnblendedCost?.Amount);
      const forecastUsd = forecastRes?.Total?.Amount ? parseUsd(forecastRes.Total.Amount) : null;

      const report: AwsCostsReport = {
        generatedAt: current.toISOString(),
        currency: 'USD',
        monthLabel: r.monthLabel,
        budgetUsd,
        monthToDateUsd,
        forecastUsd,
        previousMonthUsd,
        services,
      };
      cached = { at: current.getTime(), report };
      return report;
    },
  };
}
