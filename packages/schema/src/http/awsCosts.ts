// AWS Cost Explorer summary for Administration → Uso «Costos de AWS» (QV-F012).
import { z } from 'zod';

export const AwsCostService = z.object({
  service: z.string(),
  amountUsd: z.number().nonnegative(),
});
export type AwsCostService = z.infer<typeof AwsCostService>;

export const AwsCostsReport = z.object({
  generatedAt: z.string(),
  currency: z.string(),
  monthLabel: z.string(),
  budgetUsd: z.number().positive(),
  monthToDateUsd: z.number().nonnegative(),
  forecastUsd: z.number().nonnegative().nullable(),
  previousMonthUsd: z.number().nonnegative(),
  services: z.array(AwsCostService),
});
export type AwsCostsReport = z.infer<typeof AwsCostsReport>;
