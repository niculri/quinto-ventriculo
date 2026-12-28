// The right column of the pages that use it (a note's index, the cards' filters): the menu's mirror, fixed to the
// window's right edge at any width, with the menu's padding.
import { appShellStrings } from '../strings/AppShell.strings';

export function RightColumn({ setRail }: { setRail: (el: HTMLElement | null) => void }) {
  return (
    <aside aria-label={appShellStrings.rightColumn} className="hidden w-64 flex-none xl:block">
      {/* Set apart by a line, as the menu on the left. At the end of the page it leaves the footer its room, under a
        strip that carries the footer's line across. */}
      <div
        aria-hidden="true"
        className="fixed right-0 bottom-0 z-20 h-(--footer-shown,0px) w-64 bg-chrome shadow-[inset_0_1px_0_var(--color-border)]"
      />
      <div
        ref={setRail}
        data-toc-scroll
        className="fixed top-16 right-0 bottom-(--footer-shown,0px) z-20 w-64 overflow-y-auto overscroll-contain border-l border-border px-3 pt-3.25 pb-10"
      />
    </aside>
  );
}
