// The parts of a row of the deck list: what is left today, what is left to see with its bar, the fold and «Estudiar»
// (which, on something off, turns it on first).

import { Link } from 'react-router';
import { ChevronRight, Play } from 'lucide-react';
import type { Counts } from '@qv/srs';
import { estimateMinutes, minutesText, totalCards } from '@qv/study';
import { paths } from '../../../shared/lib/paths';
import type { DeckRef } from '../../../shared/lib/paths';
import { preloadOnIntent } from '../../../shared/lib/preload';
import { Skeleton } from '../../../shared/ui/Loading';
import { button, fingerArea } from '../../../shared/ui/styles';
import { deckTreeRowStrings as s } from './strings/DeckTreeRow.strings';

/**
 * «Hoy: 12 nuevas · 15 repasos · ~8 min» (repasos are learning and due ones), «Listo por hoy» or «Sin activar». The new
 * cards a day are the assessment's, shared by everything in it: they are said only from the assessment up, and a row
 * below says its reviews, or «Hoy: solo nuevas» when it has new ones to give and nothing to review.
 */
export function RowToday({
  counts,
  medianAnswerMs,
  off,
  lookOnly,
  withNew,
}: {
  counts: Counts | undefined;
  medianAnswerMs: number | null;
  off: boolean;
  /** Only the draft has it: there is nothing to study, so no load is waited for. */
  lookOnly: boolean;
  withNew: boolean;
}) {
  if (lookOnly) return <span className="text-muted">{s.tree.lookOnly}</span>;
  if (!counts) return <Skeleton className="inline-block h-4 w-40 align-middle" />;
  const shown = withNew ? counts : { ...counts, new: 0 };
  if (totalCards(shown) === 0) {
    if (counts.new > 0) return <span>{s.tree.onlyNew}</span>;
    return <span className="text-muted">{off ? s.tree.nothingOn : s.tree.done}</span>;
  }
  const reviews = shown.learning + shown.review;
  const number = (x: number, color: string) => (
    <strong className={`font-semibold ${color}`}>{x.toLocaleString('es-CL')}</strong>
  );
  return (
    <span className="tabular-nums">
      {s.tree.today}
      {shown.new > 0 ? (
        <span className="whitespace-nowrap">
          {number(shown.new, 'text-state-new')}
          {s.tree.news(shown.new)}
          {s.tree.sep}
        </span>
      ) : null}
      {reviews > 0 ? (
        <span className="whitespace-nowrap">
          {number(reviews, 'text-state-review')}
          {s.tree.reviews(reviews)}
          {s.tree.sep}
        </span>
      ) : null}
      <span className="whitespace-nowrap">
        {minutesText(estimateMinutes(shown, medianAnswerMs))}
      </span>
    </span>
  );
}

/**
 * What is left to see («377 sin ver», «313 sin ver de 377», «Todas vistas (377)») on one line that never wraps, and a
 * thin bar of what was seen; `cards` are all of the deck's, also of the priorities not studied, which do not count. A week says «N de M temas activados»: beside it while only some are on, and on a phone on
 * a line of its own, always, so that nothing moves when a topic turns on.
 */
export function RowSeen({
  seen,
  topics,
  topicsId,
}: {
  seen: { seen: number; total: number; cards?: number } | undefined;
  topics: { on: number; total: number } | null;
  topicsId: string;
}) {
  const partial = !!topics && topics.on > 0 && topics.on < topics.total;
  const topicsText = topics ? s.tree.topicsOn(topics.on, topics.total) : '';
  const percent = seen && seen.total > 0 ? (100 * seen.seen) / seen.total : 0;
  return (
    <>
      <span className="block h-4 truncate text-xs text-muted tabular-nums">
        {seen ? (
          <>
            {s.tree.unseen(seen.seen, seen.total, seen.cards ?? seen.total)}
            {partial ? (
              <span aria-hidden="true" className="hidden sm:inline">
                {s.tree.sep}
                {topicsText}
              </span>
            ) : null}
          </>
        ) : (
          <Skeleton className="inline-block h-3 w-28 align-middle" />
        )}
      </span>
      {topics ? (
        <>
          <span
            aria-hidden="true"
            className="block h-4 truncate text-xs text-muted tabular-nums sm:hidden"
          >
            {topicsText}
          </span>
          {/* What the week's switch is described by. */}
          <span id={topicsId} hidden>
            {topicsText}
          </span>
        </>
      ) : null}
      <span aria-hidden="true" className="mt-1 block h-1 w-full max-w-56 rounded-full bg-border">
        <span className="block h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
      </span>
    </>
  );
}

export function FoldButton({
  label,
  open,
  onToggle,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={s.tree.fold(open, label)}
      className={`${fingerArea} flex size-6 flex-none items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-ink`}
    >
      <ChevronRight
        className={`size-4 transition-transform ${open ? 'rotate-90' : ''}`}
        aria-hidden="true"
      />
    </button>
  );
}

/** A link, or a button when it has to turn the deck on before going to study it. */
export function StudyButton({
  deck,
  label,
  turnsOn,
  busy,
  onStudy,
}: {
  deck: DeckRef;
  label: string;
  turnsOn: boolean;
  busy: boolean;
  onStudy: () => void;
}) {
  const className = `${button.base} ${button.ghost} ${fingerArea} flex-none px-2`;
  const icon = <Play className="size-4" aria-hidden="true" />;
  if (!turnsOn) {
    return (
      <Link
        to={paths.deckStudy(deck)}
        {...preloadOnIntent('anki-study')}
        className={className}
        aria-label={s.tree.study(label)}
        title={s.tree.studyTitle}
      >
        {icon}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onStudy}
      disabled={busy}
      aria-busy={busy}
      {...preloadOnIntent('anki-study')}
      className={className}
      aria-label={s.tree.turnOnAndStudy(label)}
      title={s.tree.turnOnAndStudyTitle}
    >
      {icon}
    </button>
  );
}
