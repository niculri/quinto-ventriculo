// The frame of a page: how wide its column is, where it sits, and whether it has the right column.

const COURSE = /^\/semesters\/\d+\/courses\/[^/]+/;
const READING_PAGES = new Set([
  '/dev/reading',
  '/help',
  '/privacy',
  '/terms',
  '/licenses',
  '/about',
]);
const FORM_PAGES = /^\/(settings|news|search)(\/|$)/;

/**
 * Four widths, every column centered in the room the menus leave. `reading`: help and legal pages, text at the
 * reading width. `form`: options, news and search, a comfortable form or list. `note`: a note's text with its index
 * beside it. `wide`: every other page (dashboards, lists, tables, grids), as wide as the window up to a big cap.
 * `full`: the career's curriculum. A note, the card browser and the career have the right column.
 */
export type PageFrame = { width: 'reading' | 'form' | 'note' | 'wide' | 'full'; rail: boolean };

export function pageFrame(pathname: string): PageFrame {
  const inCourse = COURSE.exec(pathname);
  if (!inCourse) {
    if (pathname === '/courses') return { width: 'full', rail: true };
    if (READING_PAGES.has(pathname)) return { width: 'reading', rail: false };
    return { width: FORM_PAGES.test(pathname) ? 'form' : 'wide', rail: false };
  }
  const rest = pathname.slice(inCourse[0].length);
  if (rest.startsWith('/notes/')) return { width: 'note', rail: true };
  return { width: 'wide', rail: /^\/anki(\/.*)?\/cards(\/|$)/.test(rest) };
}

/** A column at the reading width, centered: a note's, under its breadcrumbs. */
export const readingColumn = 'mx-auto w-full max-w-[48rem]';

/** How wide a page's column may be (`--page-max`, padding included) and where it starts (`--page-start`), by its
 * kind; `focus` is answering a test or studying a deck, without the menus: centered at the reading width. */
export const FRAME_STYLE = {
  focus: { max: '55.5rem', start: 'auto' },
  reading: { max: '52rem', start: 'auto' },
  form: { max: '60rem', start: 'auto' },
  note: { max: '56rem', start: 'auto' },
  wide: { max: '120rem', start: 'auto' },
  full: { max: '1000rem', start: '0' },
} as const;
