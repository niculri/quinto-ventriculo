// The curriculum at the window's full width: the site's menus, top bar and right column go away, as when studying;
// leaving it puts the page back where it was.
import { useLayoutEffect, useRef, useState } from 'react';
import { useFocusMode } from '../../../shared/ui/focus';
import { pageScrollTop, scrollPageTo } from '../../../shared/lib/pageScroll';

export function useWideMap() {
  const [wide, setWide] = useState(false);
  const scrollRef = useRef<number | null>(null);
  useFocusMode(wide, true);
  useLayoutEffect(() => {
    const top = scrollRef.current;
    if (wide || top === null) return;
    scrollRef.current = null;
    scrollPageTo({ top });
    // The site's bar and menus come back a frame later: until then a short page cannot scroll that far.
    const frame = requestAnimationFrame(() => scrollPageTo({ top }));
    return () => cancelAnimationFrame(frame);
  }, [wide]);
  const change = (on: boolean) => {
    if (on) scrollRef.current = pageScrollTop();
    setWide(on);
  };
  return [wide, change] as const;
}
