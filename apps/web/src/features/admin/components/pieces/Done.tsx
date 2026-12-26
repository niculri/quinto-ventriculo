// What was just done, said once over the list.
import type { ReactNode } from 'react';

export function Done({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok sm:px-5"
    >
      {children}
    </div>
  );
}
