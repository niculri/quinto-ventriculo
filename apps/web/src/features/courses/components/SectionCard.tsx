// A card of a course's page: its section's icon and name, what it has, and an optional footer.
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { linkCard } from '../../../shared/ui/styles';

/** The icon of a section (the same as the site's menu), in its tile. */
export const ICON = 'size-5';

export function SectionCard({
  to,
  title,
  art,
  footer,
  children,
}: {
  to: string;
  title: string;
  art: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={`${linkCard} group flex flex-col p-5`}>
      <div className="flex items-center gap-3">
        <span className="flex size-9 flex-none items-center justify-center rounded-lg bg-brand-soft text-brand">
          {art}
        </span>
        <h3 className="min-w-0 flex-1 font-serif text-xl font-semibold tracking-tight">{title}</h3>
        <ArrowRight
          className="size-4 flex-none text-muted transition-colors group-hover:text-ink"
          aria-hidden="true"
        />
      </div>
      <p className="mt-2 text-sm text-muted">{children}</p>
      {footer ? <div className="mt-auto pt-4">{footer}</div> : null}
    </Link>
  );
}
