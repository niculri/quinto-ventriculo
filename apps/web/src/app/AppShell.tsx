// The frame of the signed-in app: top bar, the site's menu on the left (a drawer on the phone), the page, the right
// column and the footer. Answering a test or studying a deck hides the menu and the column; a wide page, the bar too.
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Outlet, useLocation } from 'react-router';
import { SearchPalette } from '../features/search/components/SearchPalette';
import { SiteFooter } from '../features/nav/components/SiteFooter';
import { FocusContext } from '../shared/ui/focus';
import type { FocusMode } from '../shared/ui/focus';
import { RailContext } from '../shared/ui/Rail';
import { FRAME_STYLE, pageFrame } from '../shared/ui/frame';
import { useAdminMode } from '../features/adminMode/adminMode';
import { isAnswerScreen } from '../shared/ui/answerScreen';
import { appShellStrings } from './strings/AppShell.strings';
import { TopBar } from './shell/TopBar';
import { PhoneMenu } from './shell/PhoneMenu';
import { SideMenu } from './shell/SideMenu';
import { useMenuFolded } from './shell/useMenuFolded';
import { useRevalidateOnNavigation } from './shell/useRevalidateOnNavigation';
import { useSearchShortcut } from './shell/useSearchShortcut';
import { ActivityProvider } from './shell/ActivityProvider';
import { RightColumn } from './shell/RightColumn';
import { usePageScrollRestore } from './shell/usePageScrollRestore';
import { useFooterShown } from './shell/useFooterShown';
import { PAGE_SCROLLER_ID } from '../shared/lib/pageScroll';

function useLockOuterScroll(locked: boolean) {
  // Anki and practice screens fill the viewport and scroll only inside the card: stop outer scroll and rubber-band bounce.
  useEffect(() => {
    if (!locked) return;
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    const prevOverscroll = html.style.overscrollBehavior;
    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    return () => {
      html.style.overflow = prevOverflow;
      html.style.overscrollBehavior = prevOverscroll;
    };
  }, [locked]);
}

export function AppShell() {
  const [searching, setSearching] = useState(false);
  const [focus, setFocus] = useState<FocusMode>('off');
  const [menuOpen, setMenuOpen] = useState(false);
  const [rail, setRail] = useState<HTMLElement | null>(null);
  const adminMode = useAdminMode();
  const { pathname } = useLocation();
  const studying = isAnswerScreen(pathname);
  // Studying a deck is as answering a test: nothing but the card (no menu, no right column, no footer, and on a phone
  // no top bar: «Volver» is on the screen, at the same place in both).
  const hideNav = focus !== 'off' || studying;
  // A wide page (the curriculum at full width) has the whole window: no bar.
  const wide = focus === 'wide';
  const frame = pageFrame(pathname);
  const [menuFolded, toggleMenu] = useMenuFolded();
  // Answering a test or studying a deck keeps the reading width; the curriculum at full width, the whole window.
  const width = hideNav ? (wide ? 'full' : 'focus') : frame.width;
  const pageWidth = {
    '--page-max': FRAME_STYLE[width].max,
    '--page-start': FRAME_STYLE[width].start,
  } as CSSProperties;

  useSearchShortcut(setSearching);
  usePageScrollRestore();
  const frameRef = useRef<HTMLDivElement>(null);
  useFooterShown(frameRef, pathname);
  useRevalidateOnNavigation(pathname, adminMode.active);
  useLockOuterScroll(studying);

  return (
    <ActivityProvider pathname={pathname} adminMode={adminMode.active}>
      <div
        className={`flex flex-col ${studying ? 'h-dvh overflow-hidden overscroll-none' : 'min-h-dvh'}`}
      >
        <a
          href="#content"
          className="sr-only z-50 rounded-md bg-brand px-3 py-2 text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {appShellStrings.skipToContent}
        </a>
        {wide ? null : (
          <TopBar
            hideNav={hideNav}
            adminMode={adminMode.active}
            onMenu={() => setMenuOpen(true)}
            onSearch={() => setSearching(true)}
          />
        )}
        <FocusContext value={setFocus}>
          <RailContext value={rail}>
            {/* Menu | middle column | right column. On a wide screen the middle column is what scrolls (with the
              footer at its end), from the window's top under the bar: the menus and the bar never move. */}
            <div ref={frameRef} className="flex w-full flex-1 lg:h-dvh" style={pageWidth}>
              {hideNav ? null : <SideMenu folded={menuFolded} onToggle={toggleMenu} />}
              <div
                id={PAGE_SCROLLER_ID}
                className={`flex min-w-0 flex-1 flex-col ${
                  studying
                    ? 'h-dvh overflow-hidden overscroll-none'
                    : 'lg:h-dvh lg:overflow-y-auto lg:overscroll-contain'
                }`}
              >
                {/* The bar is fixed to the window: this keeps its room. */}
                {wide ? null : (
                  <div
                    aria-hidden="true"
                    className={`h-[calc(4rem+1px)] flex-none ${hideNav ? 'max-sm:hidden' : ''}`}
                  />
                )}
                {/* At least a screen tall below the bar, so the footer never shows while a page loads. */}
                <main
                  id="content"
                  className={`relative min-w-0 flex-none ${
                    wide
                      ? 'min-h-dvh'
                      : studying
                        ? 'min-h-[calc(100dvh-4rem-1px)] max-sm:min-h-dvh'
                        : 'min-h-[calc(100dvh-4rem)]'
                  }`}
                >
                  <Outlet />
                </main>
                <SiteFooter hidden={hideNav} />
              </div>
              {hideNav || !frame.rail ? null : <RightColumn setRail={setRail} />}
            </div>
          </RailContext>
        </FocusContext>

        <PhoneMenu open={menuOpen && !hideNav} onOpenChange={setMenuOpen} />

        <SearchPalette open={searching} onOpenChange={setSearching} />
      </div>
    </ActivityProvider>
  );
}
