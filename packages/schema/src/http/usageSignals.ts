// Anonymous interaction signals: key clicks, study/quiz funnels, and friction points.
import { z } from 'zod';

export const TRACKED_CLICKS = [
  'study.start',
  'study.final_review',
  'study.fullscreen',
  'study.shortcuts',
  'quiz.start',
  'quiz.fullscreen',
  'quiz.repeat_wrong',
  'note.fullscreen',
  'note.practice',
  'search.atlas',
  'gymkana.write',
] as const;
export type TrackedClick = (typeof TRACKED_CLICKS)[number];

export const FRICTION_KINDS = ['rage_click', 'empty_search', 'not_found', 'slow_load'] as const;
export type FrictionKind = (typeof FRICTION_KINDS)[number];

export const FUNNEL_STEPS = [
  'study.open',
  'study.answer',
  'study.done',
  'quiz.open',
  'quiz.start',
  'quiz.answer',
  'quiz.done',
] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export const RouteTemplate = z
  .string()
  .min(1)
  .max(80)
  .regex(/^\/[a-z0-9/:_-]*$/);

export const UsageSignals = z.object({
  clicks: z.array(
    z.object({ action: z.enum(TRACKED_CLICKS), count: z.number().int().nonnegative() }),
  ),
  funnels: z.array(z.object({ step: z.enum(FUNNEL_STEPS), count: z.number().int().nonnegative() })),
  friction: z.array(
    z.object({
      issue: z.enum(FRICTION_KINDS),
      page: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
});
export type UsageSignals = z.infer<typeof UsageSignals>;
