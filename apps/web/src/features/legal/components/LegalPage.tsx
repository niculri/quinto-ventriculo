// The frame of the pages /privacy, /terms, /licenses and /about: the app's for a session that accepted the terms
// (app/LegalRoute.tsx), a public one with the logo otherwise.
import { use } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { paths } from '../../../shared/lib/paths';
import { formatDay } from '../../../shared/lib/dates';
import { Logo } from '../../../shared/ui/Logo';
import { SiteFooter } from '../../nav/components/SiteFooter';
import { legalPageStrings as s } from './strings/LegalPage.strings';
import { useTitle } from '../../../shared/hooks/useTitle';
import { ReadingPage } from '../../../shared/ui/ReadingPage';
import { readingText } from '../../../shared/ui/styles';
import { LegalFrameContext } from '../model/frame';

export function LegalPage({
  title,
  version,
  date,
  children,
}: {
  title: string;
  version?: string;
  date?: string;
  children: ReactNode;
}) {
  useTitle(title);
  const framed = use(LegalFrameContext);
  const versionLine = version && date ? `${s.version}${version} · ${formatDay(date)}` : null;

  if (framed) {
    return (
      <ReadingPage crumbs={[{ label: s.crumb, to: paths.home }]} title={title} lead={versionLine}>
        {children}
      </ReadingPage>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border bg-chrome">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center px-4 sm:px-6">
          <Link to={paths.landing()} className="rounded-md" aria-label={s.home}>
            <Logo />
          </Link>
        </div>
      </header>
      <main id="content" className="mx-auto w-full max-w-[50.5rem] flex-1 px-4 pt-8 pb-16 sm:px-5">
        <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {versionLine ? <p className="mt-2 text-sm text-muted">{versionLine}</p> : null}
        <div className={`mt-8 ${readingText}`}>{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}
