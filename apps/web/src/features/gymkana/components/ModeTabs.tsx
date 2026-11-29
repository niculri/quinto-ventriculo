// The gymkana's page as tabs: its two ways of doing it, «Modo Anki» and «Modo CA»; the arrows move between them.
import { CardTabs } from '../../../shared/ui/CardTabs';
import { modeTabsStrings as s } from './strings/ModeTabs.strings';

const GYMKANA_MODES = ['anki', 'ca'] as const;
export type GymkanaMode = (typeof GYMKANA_MODES)[number];

/** The query that opens the gymkana's page on a tab. */
export const MODE_PARAM = 'modo';

const PARAM_OF: Record<GymkanaMode, string | null> = {
  anki: null,
  ca: 'ca',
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
  return (
    <CardTabs
      label={s.label}
      className="mt-6"
      active={active}
      onSelect={onMode}
      tabs={GYMKANA_MODES.map((mode) => ({
        id: mode,
        name: s.name[mode],
        hint: s.hint[mode],
        tabId: modeTabId(mode),
        panelId: modePanelId(mode),
      }))}
    />
  );
}
