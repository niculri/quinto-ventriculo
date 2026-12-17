// What scrolls the page: the middle column on a wide screen (the menus and the bar stay), the window on a narrow one.

export const PAGE_SCROLLER_ID = 'page-scroller';

/** The middle column when it is what scrolls, else null (the window scrolls). */
export function pageColumn(): HTMLElement | null {
  const column = document.getElementById(PAGE_SCROLLER_ID);
  return column && getComputedStyle(column).overflowY === 'auto' ? column : null;
}

export function pageScrollTop(): number {
  return pageColumn()?.scrollTop ?? window.scrollY;
}

export function scrollPageTo(to: ScrollToOptions): void {
  const column = pageColumn();
  if (column) column.scrollTo(to);
  else window.scrollTo(to);
}

export function scrollPageBy(dy: number): void {
  const column = pageColumn();
  if (column) column.scrollBy(0, dy);
  else window.scrollBy(0, dy);
}

/** Whether the page is scrolled to its end. */
export function atPageBottom(): boolean {
  const column = pageColumn();
  if (column) return column.scrollTop + column.clientHeight >= column.scrollHeight - 4;
  return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
}

/** Calls `listener` on every scroll of the page, whichever scrolls it. Returns how to stop. */
export function onPageScroll(listener: () => void): () => void {
  const column = document.getElementById(PAGE_SCROLLER_ID);
  window.addEventListener('scroll', listener, { passive: true });
  column?.addEventListener('scroll', listener, { passive: true });
  return () => {
    window.removeEventListener('scroll', listener);
    column?.removeEventListener('scroll', listener);
  };
}
