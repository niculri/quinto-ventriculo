// A framed section of the usage dashboard, as Cloudflare's: its title and a line of what it counts on top, a corner for
// its own controls, and the chart or list below.
import { useId } from 'react';
import type { ReactNode } from 'react';
import { card } from '../../../../shared/ui/styles';

export function Panel({
  title,
  hint,
  aside,
  className = '',
  children,
}: {
  title: string;
  hint?: string | undefined;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`${card} flex min-w-0 flex-col ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h3 id={id} className="text-sm font-semibold text-ink">
            {title}
          </h3>
          {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
        </div>
        {aside}
      </header>
      <div className="min-w-0 flex-1 p-4 sm:p-5">{children}</div>
    </section>
  );
}
