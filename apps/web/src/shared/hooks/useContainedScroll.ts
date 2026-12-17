// Keeps the wheel inside a panel (a menu fixed to the window): what it cannot scroll itself never scrolls the page.
import { useEffect, useRef } from 'react';

/** Whether this element scrolls and still has room that way. */
function hasRoom(el: Element, down: boolean): boolean {
  if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight) return false;
  const overflow = getComputedStyle(el).overflowY;
  if (overflow !== 'auto' && overflow !== 'scroll') return false;
  return down ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0;
}

/** Whether something between the target and the panel can still scroll that way. */
function canScroll(from: EventTarget | null, panel: HTMLElement, down: boolean): boolean {
  for (let el = from instanceof Element ? from : null; el; el = el.parentElement) {
    if (hasRoom(el, down)) return true;
    if (el === panel) return false;
  }
  return false;
}

export function useContainedScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY !== 0 && !canScroll(e.target, panel, e.deltaY > 0)) e.preventDefault();
    };
    panel.addEventListener('wheel', onWheel, { passive: false });
    return () => panel.removeEventListener('wheel', onWheel);
  }, []);
  return ref;
}
