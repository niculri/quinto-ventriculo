// The site's menu folded to its icons: the first rows link straight to their page; the last one opens the whole menu
// over the page.
import { ListTree } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { topLinks } from './topLinks';
import { menuRailStrings } from './strings/MenuRail.strings';

const button =
  'flex size-10 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-ink';

export function MenuRail({ onOpenTree }: { onOpenTree: () => void }) {
  const { pathname } = useLocation();
  return (
    <ul className="flex flex-col items-center gap-1 pt-4">
      {topLinks.map(({ to, label, Icon }) => (
        <li key={to}>
          <Link
            to={to}
            aria-label={label}
            title={label}
            aria-current={pathname === to ? 'page' : undefined}
            className={`${button} ${pathname === to ? 'bg-brand-soft text-ink' : ''}`}
          >
            <Icon className="size-[1.15rem]" aria-hidden="true" />
          </Link>
        </li>
      ))}
      <li aria-hidden="true" className="my-1 h-px w-6 bg-border" />
      <li>
        <button
          type="button"
          onClick={onOpenTree}
          aria-label={menuRailStrings.tree}
          title={menuRailStrings.tree}
          className={button}
        >
          <ListTree className="size-[1.15rem]" aria-hidden="true" />
        </button>
      </li>
    </ul>
  );
}
