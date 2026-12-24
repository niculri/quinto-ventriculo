// A page of the site's own text (help, privacy, terms…), set as an article: its column, its letter, its header and its
// index in the right column.
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Breadcrumbs } from './Breadcrumbs';
import type { Crumb } from './Breadcrumbs';
import { readingColumn } from './frame';
import { PageIndex } from './PageIndex';
import { headerBox, page, pageTitle, readingText } from './styles';

export function ReadingPage({
  crumbs,
  title,
  lead,
  children,
}: {
  crumbs: Crumb[];
  title: string;
  /** Under the title: what the page is, or its version. */
  lead?: ReactNode;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  return (
    <div className={page}>
      <Breadcrumbs items={[...crumbs, { label: title }]} />
      <article className={`${readingColumn} min-w-0`}>
        <header className={headerBox}>
          <h1 className={pageTitle}>{title}</h1>
          {lead ? <p className="mt-1 text-sm text-muted">{lead}</p> : null}
        </header>
        <PageIndex content={contentRef} bar />
        <div ref={contentRef} className={readingText}>
          {children}
        </div>
      </article>
    </div>
  );
}
