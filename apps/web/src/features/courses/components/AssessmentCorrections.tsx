// Collapsible list of published corrections and updates for a single assessment.
import { History } from 'lucide-react';
import { Link } from 'react-router';
import type { Announcement } from '@qv/schema';
import { formatDate } from '../../../shared/lib/dates';
import { paths } from '../../../shared/lib/paths';
import { assessmentCardsStrings as s } from './strings/AssessmentCards.strings';

export function AssessmentCorrections({ corrections }: { corrections: readonly Announcement[] }) {
  if (corrections.length === 0) return null;
  return (
    <details className="mt-3 rounded-lg border border-border/70 bg-surface/60 px-3.5 py-2 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-muted hover:text-ink">
        <History className="size-4 shrink-0" aria-hidden="true" />
        <span>{s.corrections(corrections.length)}</span>
      </summary>
      <ul className="mt-2.5 space-y-2.5 border-t border-border/60 pt-2.5">
        {corrections.map((c) => (
          <li key={c.id} className="space-y-0.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-medium text-ink">{c.title}</span>
              <time dateTime={c.publishedAt} className="text-xs text-muted">
                {formatDate(c.publishedAt)}
              </time>
            </div>
            <p className="whitespace-pre-line text-xs text-muted">{c.body}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 border-t border-border/60 pt-2 text-xs">
        <Link to={paths.news} className="text-accent hover:underline">
          {s.allNews}
        </Link>
      </p>
    </details>
  );
}
