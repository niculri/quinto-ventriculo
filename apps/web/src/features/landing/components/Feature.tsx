// A row of what is inside the site: what it is, and next to it a small drawing of how it looks.
import type { ReactNode } from 'react';

export function Feature({
  title,
  preview,
  children,
}: {
  title: string;
  preview: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="grid gap-5 py-8 md:grid-cols-[minmax(0,1fr)_16rem] md:items-center md:gap-10">
      <div>
        <h3 className="text-base font-semibold text-ink">{title}</h3>
        <p className="mt-1.5 leading-relaxed text-muted">{children}</p>
      </div>
      <div className="max-w-80 md:max-w-none">{preview}</div>
    </li>
  );
}
