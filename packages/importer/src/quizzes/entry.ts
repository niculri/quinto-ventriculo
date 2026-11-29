// A test's entry in its assessment's manifest (content/tests/), as the conversion reads it.
import type { QuizUnit } from '@qv/schema';

export interface QuizEntry {
  /** Everybody's progress hangs from it: set it to rename the slug without losing progress. */
  id?: string | undefined;
  slug: string;
  position: number;
  folder: string;
  title?: string | undefined;
  kicker?: string | null | undefined;
  heading?: string | null | undefined;
  footer?: string | null | undefined;
  sections?:
    | Record<string, { description?: string | undefined; notice?: string | null | undefined }>
    | undefined;
  questions?:
    | Record<string, { explanation?: string | undefined; unit?: string | undefined }>
    | undefined;
  units?: QuizUnit[] | undefined;
  /** Publishes each question's «cambio»; off by default. */
  changes?: boolean | undefined;
  /** A positional id moves everybody's progress when a question is added or taken out before it. */
  allowPositionalIds?: boolean | undefined;
}
