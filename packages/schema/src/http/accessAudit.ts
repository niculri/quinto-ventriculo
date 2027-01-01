// Per-student material download audit and anomaly report for Administration → Uso (C12).
import { z } from 'zod';

export type MaterialKind = 'note' | 'deck' | 'card' | 'quiz' | 'plate' | 'media';

export const AccessAuditAccount = z.object({
  userId: z.string(),
  email: z.string(),
  today: z.number().int().nonnegative(),
  last7d: z.number().int().nonnegative(),
  notes: z.number().int().nonnegative(),
  decks: z.number().int().nonnegative(),
  cards: z.number().int().nonnegative(),
  quizzes: z.number().int().nonnegative(),
  plates: z.number().int().nonnegative(),
  media: z.number().int().nonnegative(),
  lastAt: z.string(),
  flagged: z.boolean(),
});
export type AccessAuditAccount = z.infer<typeof AccessAuditAccount>;

export const AccessAuditReport = z.object({
  generatedAt: z.string(),
  thresholds: z.object({
    daily: z.number().int().positive(),
    weekly: z.number().int().positive(),
  }),
  flagged: z.array(AccessAuditAccount),
  top: z.array(AccessAuditAccount),
});
export type AccessAuditReport = z.infer<typeof AccessAuditReport>;
