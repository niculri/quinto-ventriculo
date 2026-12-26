// What the panel says of each piece: how it changes, what to look at before publishing it, its group and its texts.
import { releasePlainText } from '@qv/html/text';
import { wordDiff } from '@qv/release-review';
import type {
  PieceChange,
  PieceDetail,
  PieceKind,
  VersionSummary,
  WaitingPiece,
} from '@qv/schema/http';
import { ApiRequestError } from '../../../shared/lib/api';
import { rubricText, textOf } from './releases';
import { piecesStrings as s } from './strings/pieces.strings';

export function changeText(kind: PieceKind, summary: VersionSummary | null, isNew: boolean) {
  if (isNew) return s.isNew(summary && s.counted(kind, summary.added));
  if (!summary) return s.same;
  const { added, changed, removed, whole } = summary;
  const counted = s.counted(kind, added);
  if (added + changed + removed === 0) {
    if (!whole) return s.same;
    return (s.wholeOf as Partial<Record<PieceKind, string>>)[kind] ?? s.whole;
  }
  if (counted === null) return s.whole;
  return [
    ...(added ? [s.added(counted, added)] : []),
    ...(changed ? [s.changed(changed)] : []),
    ...(removed ? [s.removed(removed)] : []),
  ].join(', ');
}

/** What to know before publishing it. */
export function warningsOf({
  summary,
  kind,
  warnings,
  withdrawnReason,
}: Pick<WaitingPiece, 'summary' | 'kind' | 'warnings' | 'withdrawnReason'>): string[] {
  const cards = kind === 'deck' || kind === 'gymkana';
  return [
    ...(withdrawnReason ? [s.withdrawn(withdrawnReason)] : []),
    ...(warnings.length ? [s.withdrawnImages(warnings.length)] : []),
    ...(cards && summary?.removed ? [s.cardsLeave] : []),
    ...(summary?.answers ? [s.answers(summary.answers)] : []),
  ];
}

/** Going back: an older version than the one on the site, that was there. */
export const wasBefore = ({ live, versions }: PieceDetail, version: number) =>
  version < (live ?? 0) && versions.some((v) => v.version === version && v.published.length > 0);

/** In the order each group first comes. */
export function groupsOf<T>(items: readonly T[], nameOf: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(nameOf(item), [...(groups.get(nameOf(item)) ?? []), item]);
  return [...groups];
}

export interface PieceGroup {
  name: string;
  pieces: WaitingPiece[];
}

/** By course and assessment, in the order they come; what belongs to no course goes first. */
export function groupPieces(
  pieces: readonly WaitingPiece[],
  placeName: (piece: WaitingPiece) => string | null,
): PieceGroup[] {
  return groupsOf(pieces, (p) => placeName(p) ?? s.shared).map(([name, own]) => ({
    name,
    pieces: own,
  }));
}

const DAY = new Intl.DateTimeFormat('es-CL', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'America/Santiago',
});
const TIME = new Intl.DateTimeFormat('es-CL', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Santiago',
});
export const timeOf = (iso: string) => TIME.format(new Date(iso));

export function dayOf(iso: string, now = new Date()): string {
  const day = DAY.format(new Date(iso));
  if (day === DAY.format(now)) return s.today;
  return day.charAt(0).toUpperCase() + day.slice(1);
}

/** A refusal names the piece by its id: the panel, by its title. */
const withTitles = (message: string, pieces: readonly { id: string; title: string }[]) =>
  pieces.reduce((text, p) => text.replaceAll(p.id, `«${p.title}»`), message);

/** What the server answered, or `unknown` when its answer never came: it may have been published. */
export const failureOf = (
  e: unknown,
  pieces: readonly { id: string; title: string }[],
  unknown: string,
) =>
  e instanceof ApiRequestError && e.status >= 400 && e.status < 500
    ? withTitles(e.message, pieces)
    : unknown;

type DiffPart = ReturnType<typeof wordDiff>[number];
type Shown = PieceChange['after'];
/** Without its images, which go apart. */
const text = (value: unknown) =>
  typeof value === 'string' ? releasePlainText(value.replaceAll(/<img[^>]*>/g, ' ')) : '';

const listOf = (value: unknown) => (Array.isArray(value) ? (value as unknown[]) : []);

/** An alternative, whether it is the right one and why. */
const optionLines = ({ options, correct, optionExplanations }: Record<string, unknown>) =>
  listOf(options).flatMap((o, i) => [
    `${s.option(i)} ${text(o)}${i === correct ? s.right : ''}`,
    text(listOf(optionExplanations)[i]),
  ]);

function lines(shown: Record<string, unknown>): string[] {
  return [
    ...['name', 'title', 'context', 'prompt', 'front'].map((k) => text(shown[k])),
    ...optionLines(shown),
    rubricText(shown) ?? '',
    ...['text', 'answer', 'back', 'explanation'].map((k) => text(shown[k])),
  ].filter(Boolean);
}

const IMAGE = /<img[^>]*? src="([^"]+)"/g;
/** Those of the texts and, of a question, its figures. */
const imagesOf = (shown: Record<string, unknown>) => [
  ...new Set([
    ...listOf(shown.figures).flatMap((f) => textOf((f as { src?: unknown }).src) ?? []),
    ...Object.values(shown).flatMap((html) =>
      typeof html === 'string'
        ? [...html.matchAll(IMAGE)].map((m) => m[1]!.replaceAll('&amp;', '&'))
        : [],
    ),
  ]),
];

export interface ChangeSide {
  parts: DiffPart[];
  images: string[];
}

/** The two sides say the same: what changed is not among what they show. */
export const looksTheSame = ({ before, after }: ReturnType<typeof sidesOf>) =>
  before !== null &&
  after !== null &&
  JSON.stringify([before.parts, before.images]) === JSON.stringify([after.parts, after.images]);

/** The two sides of a change, each with what the other does not have marked; null: it was not there. */
export function sidesOf({ before, after }: PieceChange): {
  before: ChangeSide | null;
  after: ChangeSide | null;
} {
  const old = before && lines(before).join('\n');
  const now = after && lines(after).join('\n');
  const diff: DiffPart[] =
    old !== null && now !== null ? wordDiff(old, now) : [{ op: 'same', text: old ?? now ?? '' }];
  const side = (shown: Shown, hidden: 'add' | 'del') =>
    shown && { parts: diff.filter((p) => p.op !== hidden), images: imagesOf(shown) };
  return { before: side(before, 'add'), after: side(after, 'del') };
}

export function changeName({ key, code, before, after }: PieceChange): string {
  if (key.startsWith('@')) return (s.rest as Record<string, string>)[key] ?? s.otherRest;
  const shown = after ?? before;
  return code ?? (text(shown?.title ?? shown?.name) || key);
}
