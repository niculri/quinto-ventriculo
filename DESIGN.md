# Design

How El Quinto Ventrículo looks, and the few pieces everything is built from. The values live in
`apps/web/src/shared/styles/tokens.css` and `apps/web/src/shared/ui/styles.ts`; this file says what they are for.
A new screen uses these pieces before it invents one.

## Character
A study site made by a student for other students: quiet, paper and petrol, the material in front. It does not
sell anything. Nothing moves when you navigate, touch or load.

## Color
- **Paper and petrol.** Background `--bg` (warm paper / near-black turquoise), surfaces `--surface` and `--surface-2`,
  text `--ink` and `--muted`, lines `--border` and `--border-strong`.
- **Brand** `--brand` (petrol `#0f3d4c`, light turquoise `#6fcbd8` in dark) for what is ours and for the main action;
  `--brand-soft` for its tinted fills. Text on a brand fill is `--on-brand`.
- **Accent** `--accent` (orange), rare: «there is something new» (`newDot`) and little else.
- **States**: `--danger` / `--danger-soft` (errors, deleting), `--warn` / `--warn-soft` (a warning that is not an
  error), `--ok` and `--mal` (a test's right and wrong), `--state-new`, `--state-learn`, `--state-review` (Anki's).
- No hex value in a component: if a color is missing, it becomes a token in both themes.

## Type
- **Inter** for the interface; **Source Serif 4** for page titles (h1) and section titles (h2); Inter again from h3.
  Articles read in Source Sans («QV Sans») at 17 px.
- One scale: 12 (`text-xs`, fine print only), 13 (`text-meta`), 14 (`text-sm`, the interface), 16 (`text-base`),
  17 (`text-read`, reading), 20 (`text-xl`), 24 (`text-2xl`), 30 (`text-3xl`). No arbitrary sizes.
- Labels are sentence case, semibold, muted. **No spaced capitals** (`uppercase` + `tracking`); capitals only in
  acronyms.
- Numbers that change (counts, minutes, percentages) are `tabular-nums`. Monospace only for codes, ids and emails.

## Radius
- Five steps: 4 · 6 · 8 · 12 · 16 px (`--r-xs` … `--r-xl`; in Tailwind `rounded-sm`, `rounded-md`, `rounded-lg`,
  `rounded-xl`, `rounded-2xl`). Buttons and fields 8, cards 12, dialogs 16; pills and avatars fully round.
- **Nested corners share a center**: a rounded box inside another takes the outer radius minus the distance between
  them (padding + border). `e2e/nestedRadius.spec.ts` fails on a «double» corner.

## Elevation
Two shadows: `shadow-soft` for a card, `shadow-float` for what floats (menus, dialogs, the search). In dark, the
border does the work.

## Pieces
- **Button** (`button.base` + `primary` | `secondary` | `ghost` | `danger` | `small`): 8 px round, 14 px text. One
  primary action per area. The main buttons answer to a 44 px finger without growing (`fingerArea`, `tapArea`).
- **Badge** (`shared/ui/Badge.tsx`): the one label that is not touched — a state, a count, «Pronto». Tones neutral,
  brand, warn, danger, ok; 20 or 24 px high; no border.
- **Chip** (`chip`): a filter or option that turns on and off (`aria-pressed`), a pill 32 px high.
- **Card** (`card`, `linkCard`): 12 px, one border, `shadow-soft`; a link card darkens its border on hover and does not
  lift.
- **CardTabs**: big tabs, each 12 px round, 7 px inside a 19 px box (6 px padding and a 1 px border), so the gap is the
  same along the sides and at the corners.
- **Course icon** (`shared/ui/CourseIcon.ts`): the catalog names a course with an emoji (Anki keeps it); the site
  draws the lucide icon that means the same.
- **Icons**: lucide, 1.5–2 stroke, `aria-hidden` when they repeat a label. No emoji and no glyphs (✓ ✗ ►) as icons.
- **Article callouts**: three families — brand (what is the course's own: the teacher, clinical relevance, key data,
  the guide's question), amber (watch out, errors), neutral (book, video, specimen, term). Each type is told by its
  icon and its name, not by its color. A tinted fill and a full 1 px border; no colored stripe on one side.
- On/off is a `Switch`, a list is `ui/Select`, a number is `ui/NumberField`; never the browser's `prompt` or `confirm`.

## Layout
Menu | page | right column, the page 55.5 rem wide and centered, the site 90 rem. The breadcrumbs and the title sit in
the same place on every page.

## Not done here
Landing-page templates (an eyebrow over the title, rows of identical icon cards, numbered steps), gradients, glass,
side stripes, hover lifts, emoji as icons. The one drawing kept is the faint one cut by the corner of a course's
section cards (`SectionArt`), under the card's text and with its contrast checked (`e2e/sectionArt.spec.ts`).
