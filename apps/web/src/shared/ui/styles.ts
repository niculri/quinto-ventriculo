// Shared Tailwind classes: buttons, cards, touch areas, every page's column and the screens where one answers.
export const button = {
  base: 'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
  // The main buttons answer to a finger 44 px high, without growing what is drawn.
  primary:
    'relative bg-brand px-4 py-2.5 text-on-brand hover:bg-brand-2 after:absolute after:inset-x-0 after:-inset-y-1',
  secondary: 'border border-border bg-surface px-4 py-2.5 text-ink hover:bg-surface-2',
  ghost: 'px-2.5 py-2 text-muted hover:bg-surface-2 hover:text-ink',
  danger: 'border border-danger/40 bg-surface px-4 py-2.5 text-danger hover:bg-danger/8',
  /** A compact button for a row (a note's «Anki» and «Test»): same shape as the others, 32 px high. */
  small:
    'h-8 border border-border bg-surface px-3 text-meta text-ink hover:border-border-strong hover:bg-surface-2',
};

/**
 * A chip: a filter or an option that turns on and off (aria-pressed), drawn as a pill. A label that is not touched is
 * a Badge; an action is a button.
 */
export const chip = {
  base: 'inline-flex h-8 flex-none items-center gap-1.5 rounded-full border px-3 text-meta font-medium whitespace-nowrap transition-colors',
  on: 'border-brand bg-brand text-on-brand',
  off: 'border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-2',
};

/**
 * A small target (a link of the breadcrumbs, a line of text that opens something) that answers to a finger beyond what
 * is drawn: 24 px at least (WCAG 2.5.8), and nothing moves.
 */
export const tapArea = 'relative after:absolute after:-inset-x-1 after:-inset-y-1.5';

/**
 * An icon button that answers to a finger 44 px wide and high however small it is drawn (bigger ones keep their size),
 * and nothing moves: what grows is its ::after.
 */
export const fingerArea =
  'relative after:absolute after:inset-x-[min(0px,calc((100%_-_2.75rem)/2))] after:inset-y-[min(0px,calc((100%_-_2.75rem)/2))]';

/** «There is something new» (the bell, the logo, «Más»): one size and one color, ringed with the background behind. */
export const newDot = 'size-2.5 rounded-full bg-accent ring-2';

export const card = 'rounded-xl border border-border bg-surface shadow-soft';

export const linkCard = `${card} block transition-colors hover:border-border-strong`;

/**
 * Every page's column: the same width and padding on every page, centered between the site's menu and the right
 * column, so that the breadcrumbs and the title start at the same place everywhere.
 */
export const page = 'mx-auto w-full max-w-[55.5rem] px-4 pt-5 pb-10 sm:px-5';

/**
 * The screens where one answers (studying, the final review, practicing): the window under the site's bar, as Anki's
 * reviewer. On a phone the bar goes away (app/AppShell.tsx) and the card takes its height; the answers stay above the
 * iPhone's home indicator.
 */
export const studyScreen =
  'mx-auto flex h-[calc(100dvh-4rem-1px)] max-w-5xl flex-col px-2 pt-2 pb-[env(safe-area-inset-bottom)] max-sm:h-dvh max-sm:pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4 sm:pt-3';

/**
 * The top row of the screens where one answers (studying a deck, a final review): «Volver» on the left, what
 * is left in the middle of the screen whatever the length of the sides, the tools on the right. Three columns:
 * the two sides with the same width (at least `--bar-side`, room for the tools on the right), the middle as
 * wide as its text up to what is left (then cut).
 */
export const answerBar =
  'grid grid-cols-[minmax(var(--bar-side),1fr)_minmax(0,auto)_minmax(var(--bar-side),1fr)] items-center gap-2 [--bar-side:7.5rem] sm:[--bar-side:14rem]';
