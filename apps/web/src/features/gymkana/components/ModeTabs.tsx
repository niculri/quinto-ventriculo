// The gymkana's page as tabs: its two ways of doing it, «Modo Anki» and «Modo CA», and «Resultados», how the writing
// mode has gone; the arrows move between them.
import { useRef } from 'react';
import { modeTabsStrings as s } from './strings/ModeTabs.strings';

const GYMKANA_MODES = ['anki', 'ca', 'results'] as const;
export type GymkanaMode = (typeof GYMKANA_MODES)[number];

/** The query that opens the gymkana's page on a tab. */
export const MODE_PARAM = 'modo';

const PARAM_OF: Record<GymkanaMode, string | null> = {
  anki: null,
  ca: 'ca',
  results: 'resultados',
};

/** The tab of the address's `?modo=`; the first one without it or with what is not a tab. */
export const modeOf = (param: string | null): GymkanaMode =>
  GYMKANA_MODES.find((m) => param !== null && PARAM_OF[m] === param) ?? 'anki';

/** The query of a tab: none for the first one. */
export function modeQuery(mode: GymkanaMode): Record<string, string> {
  const param = PARAM_OF[mode];
  return param ? { [MODE_PARAM]: param } : {};
}

/** The gymkana's page on its «Modo CA» tab, where a round goes back. */
export const caTab = (cover: string) => `${cover}?${MODE_PARAM}=ca`;

export const modeTabId = (mode: GymkanaMode) => `gymkana-tab-${mode}`;
export const modePanelId = (mode: GymkanaMode) => `gymkana-panel-${mode}`;

export function ModeTabs({
  active,
  onMode,
}: {
  active: GymkanaMode;
  onMode: (mode: GymkanaMode) => void;
}) {
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div
      role="tablist"
      aria-label={s.label}
      className="mt-6 grid grid-cols-3 gap-1.5 rounded-2xl border border-border bg-surface-2 p-1.5"
    >
      {GYMKANA_MODES.map((mode, i) => {
        const selected = mode === active;
        return (
          <button
            key={mode}
            ref={(el) => {
              tabsRef.current[i] = el;
            }}
            id={modeTabId(mode)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={modePanelId(mode)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onMode(mode)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              const step = e.key === 'ArrowRight' ? 1 : GYMKANA_MODES.length - 1;
              const next = GYMKANA_MODES[(i + step) % GYMKANA_MODES.length]!;
              onMode(next);
              tabsRef.current[GYMKANA_MODES.indexOf(next)]?.focus();
            }}
            className={`flex flex-col items-start gap-0.5 rounded-xl border-[1.5px] px-2 py-2.5 text-left sm:px-3 transition-colors ${
              selected
                ? 'border-brand bg-surface text-ink shadow-soft'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <span className="font-serif text-sm font-semibold whitespace-nowrap sm:text-base">
              {s.name[mode]}
            </span>
            <span className="hidden text-xs text-muted sm:block">{s.hint[mode]}</span>
          </button>
        );
      })}
    </div>
  );
}
