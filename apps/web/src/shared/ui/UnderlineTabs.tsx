// Light tabs, text with a line under the chosen one (a test's sections); they wrap when they do not fit, the figure
// beside each name shown only from `sm` (read on a phone too), and the arrows move between them, around the ends.
import { useRef } from 'react';
import type { ReactNode, RefObject } from 'react';

export interface UnderlineTab<T extends string> {
  id: T;
  name: ReactNode;
  /** A short figure beside the name, muted (how many questions). */
  hint?: ReactNode;
}

export function UnderlineTabs<T extends string>({
  label,
  tabs,
  active,
  onSelect,
  tabsRef: outerRef,
  className = '',
}: {
  label: string;
  tabs: readonly UnderlineTab<T>[];
  active: T;
  onSelect: (id: T) => void;
  /** Kept by the page when it focuses a tab itself (after coming back to it). */
  tabsRef?: RefObject<(HTMLButtonElement | null)[]>;
  className?: string;
}) {
  const ownRef = useRef<(HTMLButtonElement | null)[]>([]);
  const tabsRef = outerRef ?? ownRef;
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`flex flex-wrap gap-x-6 border-b border-border ${className}`}
    >
      {tabs.map((tab, i) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabsRef.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              const j = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
              onSelect(tabs[j]!.id);
              tabsRef.current[j]?.focus();
            }}
            className={`-mb-px flex flex-none items-baseline gap-1.5 border-b-2 pt-1 pb-2.5 text-sm whitespace-nowrap transition-colors ${
              selected
                ? 'border-brand font-medium text-ink'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <span>{tab.name}</span>
            {/* A space between the two for the tab's name; a flex row does not draw it. */}
            {tab.hint ? ' ' : null}
            {tab.hint ? (
              <span className="sr-only text-xs font-normal text-muted sm:not-sr-only">
                {tab.hint}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
