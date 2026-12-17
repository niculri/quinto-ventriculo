// The site's menu on the left of wide screens: open (16rem) with the whole tree, or folded (3.5rem) to its icons, the
// way it was left. Folded, the tree opens over the page and closes on going somewhere, on Escape or a click outside.
import { useContainedScroll } from '../../shared/hooks/useContainedScroll';
import { useSideMenu } from './useSideMenu';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { AppNav } from '../../features/nav/components/AppNav';
import { MenuRail } from '../../features/nav/components/MenuRail';
import { sideMenuStrings } from './strings/SideMenu.strings';

const slide =
  'transition-[width] duration-250 ease-[cubic-bezier(0.77,0,0.175,1)] motion-reduce:transition-none';

export function SideMenu({
  folded: chosen,
  onToggle: toggle,
}: {
  folded: boolean;
  onToggle: () => void;
}) {
  const { folded, onToggle, showTree, setTreeOpen } = useSideMenu(chosen, toggle);

  // The wheel over the menu scrolls the menu, never the page behind it.
  const panel = useContainedScroll<HTMLDivElement>();
  const tree = useContainedScroll<HTMLDivElement>();
  const label = folded ? sideMenuStrings.unfold : sideMenuStrings.fold;
  const Toggle = folded ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside className={`hidden flex-none lg:block ${slide} ${folded ? 'w-14' : 'w-64'}`}>
      {/* Fixed to the window, like the bar: it never moves, not even when the page bounces at its ends. */}
      <div
        ref={panel}
        className={`fixed top-16 bottom-0 left-0 z-30 flex flex-col overflow-hidden border-r border-border ${slide} ${folded ? 'w-14' : 'w-64'}`}
      >
        {/* The menu's parent is what scrolls: it keeps the open page's row in sight. */}
        <div
          className={`min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain ${folded ? '' : 'w-64 px-3 pt-3 pb-6'}`}
        >
          {folded ? <MenuRail onOpenTree={() => setTreeOpen(true)} /> : <AppNav />}
        </div>
        <div
          className={`flex-none border-t border-border p-2 ${folded ? 'flex justify-center' : ''}`}
        >
          <button
            type="button"
            onClick={() => {
              setTreeOpen(false);
              onToggle();
            }}
            aria-label={label}
            title={label}
            className="flex size-10 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Toggle className="size-[1.15rem]" aria-hidden="true" />
          </button>
        </div>
      </div>
      {showTree ? (
        <>
          <button
            type="button"
            aria-label={sideMenuStrings.closeTree}
            onClick={() => setTreeOpen(false)}
            className="fixed inset-x-0 top-16 bottom-0 z-30 cursor-default bg-ink/10"
          />
          <div
            ref={tree}
            className="fixed top-16 bottom-0 left-0 z-30 w-64 overflow-y-auto overscroll-contain border-r border-border bg-bg px-3 pt-5 pb-6 shadow-float"
          >
            <AppNav onNavigate={() => setTreeOpen(false)} />
          </div>
        </>
      ) : null}
    </aside>
  );
}
