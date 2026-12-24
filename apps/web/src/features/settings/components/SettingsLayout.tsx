// The frame of «Opciones»: the menu of its sections by group (tabs on top on the phone) and the open section.
import type { ReactNode } from 'react';
import { paths } from '../../../shared/lib/paths';
import { SectionPage } from '../../../shared/ui/SectionPage';
import { useSettingsGroups } from '../hooks/useSettingsGroups';
import { settingsLayoutStrings as s } from './strings/SettingsLayout.strings';

/** On wide screens the site's menu (features/nav/components/AppNav.tsx) has the sections, so this one goes away. */
export function SettingsLayout({ children }: { children: ReactNode }) {
  const groups = useSettingsGroups();
  return (
    <SectionPage
      crumbs={[
        { label: s.home, to: paths.home },
        { label: s.title, to: paths.settings },
      ]}
      menuLabel={s.sections}
      groups={groups}
    >
      {children}
    </SectionPage>
  );
}
