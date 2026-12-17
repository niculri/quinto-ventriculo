// The tabs of a test with several sections, each with its questions; the arrows move between them, around the ends.
import type { RefObject } from 'react';
import type { QuizSectionSummary } from '@qv/schema';
import { UnderlineTabs } from '../../../shared/ui/UnderlineTabs';
import { sectionTabsStrings as s } from './strings/SectionTabs.strings';
import { startFormStrings } from './strings/StartForm.strings';
import { Html } from './Html';

export function SectionTabs({
  sections,
  active,
  tabsRef,
  onTab,
}: {
  sections: QuizSectionSummary[];
  /** The id of the section shown. */
  active: string;
  tabsRef: RefObject<(HTMLButtonElement | null)[]>;
  onTab: (sectionId: string) => void;
}) {
  return (
    <UnderlineTabs
      label={s.cover.tabs}
      className="mt-6"
      tabsRef={tabsRef}
      active={active}
      onSelect={onTab}
      tabs={sections.map((section) => ({
        id: section.id,
        name: <Html html={section.name} />,
        hint: startFormStrings.questions(section.questionCount),
      }))}
    />
  );
}
