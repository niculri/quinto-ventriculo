// The pieces of the Anki options pages: a section, a warning and why a save failed.
import type { ReactNode } from 'react';
import { card } from '../../../../shared/ui/styles';
import { optionsPartsStrings as o } from './strings/OptionsParts.strings';

/** «Límites diarios» → «limites-diarios»: what the page's index goes to. */
const anchorFor = (title: string) =>
  title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

export function SaveFailure({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="mt-3 text-sm text-state-learn">
      {o.saveFailed(error)}
    </p>
  ) : null;
}

/** `showTitle` off: the page's own title already says it; the title stays as the section's name. */
export function OptionsSection({
  title,
  showTitle = true,
  children,
}: {
  title: string;
  showTitle?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={`${card} mt-6 px-4 py-2 sm:px-6`} aria-label={title}>
      {showTitle ? (
        <h2
          id={anchorFor(title)}
          className="scroll-mt-20 border-b border-border py-3 text-base font-semibold"
        >
          {title}
        </h2>
      ) : null}
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

export function Warning({ children }: { children: ReactNode }) {
  return (
    <p role="note" className="py-2 text-sm text-warn">
      {children}
    </p>
  );
}
