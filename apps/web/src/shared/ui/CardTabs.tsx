// Big tabs, each a card with its name and a short line under it (the gymkana's modes, a test's sections); the arrows
// move between them, around the ends.
import { useRef } from 'react';
import type { ReactNode, RefObject } from 'react';

export interface CardTab<T extends string> {
  id: T;
  name: ReactNode;
  hint?: ReactNode;
  /** The tab's element id and the panel it shows, when the page has one. */
  tabId?: string;
  panelId?: string;
}

// A tab is 12 px round and sits 7 px inside the box (6 px of padding and a 1 px border), so the box is 12 + 7 = 19 px
// round: the same gap all around, along the sides and the corners.
// From 3 tabs, one under the other on a phone, with its line; up to 2, side by side, the line from `sm`.
const COLUMNS: Record<number, string> = {
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-4',
  5: 'sm:grid-cols-5',
};

export function CardTabs<T extends string>({
  label,
  tabs,
  active,
  onSelect,
  tabsRef: outerRef,
  className = '',
}: {
  label: string;
  tabs: readonly CardTab<T>[];
  active: T;
  onSelect: (id: T) => void;
  /** Kept by the page when it focuses a tab itself (after coming back to it). */
  tabsRef?: RefObject<(HTMLButtonElement | null)[]>;
  className?: string;
}) {
  const ownRef = useRef<(HTMLButtonElement | null)[]>([]);
  const tabsRef = outerRef ?? ownRef;
  const stacked = tabs.length > 2;
  const columns = stacked
    ? `grid-cols-1 ${COLUMNS[tabs.length] ?? 'sm:grid-cols-3'}`
    : 'grid-cols-2';
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`grid gap-1.5 rounded-[19px] border border-border bg-surface-2 p-1.5 ${columns} ${className}`}
    >
      {tabs.map((tab, i) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabsRef.current[i] = el;
            }}
            id={tab.tabId}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={tab.panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              const j = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
              onSelect(tabs[j]!.id);
              tabsRef.current[j]?.focus();
            }}
            className={`flex min-w-0 flex-col items-start gap-0.5 rounded-xl border px-2.5 py-2.5 text-left sm:px-3.5 transition-colors ${
              selected
                ? 'border-brand bg-surface text-ink shadow-soft'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <span
              className={`font-serif text-sm font-semibold sm:text-base ${stacked ? '' : 'whitespace-nowrap'}`}
            >
              {tab.name}
            </span>
            {/* A space between the two for the tab's name; a flex column does not draw it. */}
            {tab.hint ? ' ' : null}
            {tab.hint ? (
              <span className={`text-xs text-muted ${stacked ? '' : 'hidden sm:block'}`}>
                {tab.hint}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
