// One announcement of «Novedades»: what it is, its text and the courses and assessments it is about, with their pages.
import type { Announcement, Catalog } from '@qv/schema';
import { Link } from 'react-router';
import { formatDateTime } from '../../../shared/lib/dates';
import { boxPad, button, card } from '../../../shared/ui/styles';
import { newsLinks } from '../model/news';
import { newsItemStrings as s } from './strings/NewsItem.strings';
import { badgeClass } from '../../../shared/ui/Badge';

export function NewsItem({
  announcement: a,
  catalog,
  unread,
}: {
  announcement: Announcement;
  catalog: Catalog | undefined;
  unread: boolean;
}) {
  const links = newsLinks(a, catalog);
  return (
    <li className={`${card} ${boxPad}`} data-news={a.id}>
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
        <span className="font-medium text-brand">{s.kind[a.kind]}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={a.publishedAt}>{formatDateTime(a.publishedAt)}</time>
        {unread ? <span className={badgeClass('brand')}>{s.isNew}</span> : null}
      </p>
      <h3 className="mt-1.5 font-semibold text-ink">{a.title}</h3>
      {a.body ? <p className="mt-1 text-sm whitespace-pre-line text-muted">{a.body}</p> : null}
      {links.length ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {links.map((l) => (
            <li key={l.key}>
              <Link to={l.to} className={`${button.base} ${button.small}`}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
