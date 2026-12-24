// A section's title, the page's, and the tab's title while it is open; its line is as high as a small button, so the
// title stays in place with a button beside it, under it (narrow screens) or none.
import type { ReactNode } from 'react';
import { useTitle } from '../../../shared/hooks/useTitle';
import { pageTitle } from '../../../shared/ui/styles';

export function AdminSectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  useTitle(title);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className={pageTitle}>{title}</h1>
      {children}
    </div>
  );
}
