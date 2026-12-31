// The reports of one content, together: header strip with selection and preview, categories, version notice,
// report thread (collapsible in compact mode), 1-click quick close and full resolve/reopen actions.
import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { Check, ChevronDown, ChevronRight, RotateCcw, XCircle } from 'lucide-react';
import type { ResolutionStatus } from '@qv/schema';
import { formatDateTime } from '../../../../shared/lib/dates';
import { Badge, badgeClass } from '../../../../shared/ui/Badge';
import { button, card } from '../../../../shared/ui/styles';
import { locateNote } from '../../../catalog/model/catalog';
import { useCatalog } from '../../../catalog/hooks/useCatalog';
import { useCard } from '../../../decks/hooks/useCard';
import {
  CATEGORY_LABELS,
  KIND_LABELS,
  STATUS_LABELS,
  chatText,
  codeWithVersion,
  placeLink,
} from '../../../reports/model/labels';
import { useReopenReports, useResolveReports } from '../../../reports/hooks/useReports';
import { ReportError } from '../../../reports/api/repository';
import { splitCardId } from '../../../reports/model/targets';
import type { ReportGroup } from '../../../reports/api/repository';
import { categoryCounts, changedSince, fixedVersionOf, proposedVersion } from '../../model/reports';
import { reportGroupRowStrings as s } from './strings/ReportGroupRow.strings';
import { reportDialogsStrings } from './strings/ReportDialogs.strings';
import { CopyButton } from './CopyButton';
import { PlaceAnchor } from './PlaceAnchor';
import { ReportItem } from './ReportItem';
import { ResolveDialog } from './ReportDialogs';
import { canPreview, PreviewButton, ReportPreview } from './ReportPreview';

/** The version of the content today: a card's from the API, an article's from the catalog; a test's has none. */
function useNoteVersion(group: ReportGroup): number | null {
  const catalog = useCatalog();
  if (group.kind !== 'note' || !catalog.data) return null;
  return locateNote(catalog.data, 'id', group.targetId)?.note.version ?? null;
}

function CardVersion({
  targetId,
  children,
}: {
  targetId: string;
  children: (version: number | null) => ReactNode;
}) {
  const { noteGuid, ord } = splitCardId(targetId);
  const detail = useCard(noteGuid, ord);
  return <>{children(detail.data?.version ?? null)}</>;
}

interface ReportGroupRowProps {
  group: ReportGroup;
  names: boolean;
  compact: boolean;
  selected: boolean;
  onSelect?: (shiftKey: boolean) => void;
  onQuickResolved?: (status: ResolutionStatus) => void;
}

export function ReportGroupRow({
  group: g,
  names,
  compact,
  selected,
  onSelect,
  onQuickResolved,
}: ReportGroupRowProps) {
  const [resolving, setResolving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const reopen = useReopenReports();
  const quickResolve = useResolveReports();
  const noteVersion = useNoteVersion(g);
  const showBody = !compact || expanded;

  const quick = (status: ResolutionStatus, current: number | null) => {
    const fixedVersion = status === 'fixed' ? fixedVersionOf(proposedVersion(g, current)) : null;
    quickResolve.mutate(
      { kind: g.kind, targetId: g.targetId, status, note: null, fixedVersion },
      { onSuccess: () => onQuickResolved?.(status) },
    );
  };

  const body = (current: number | null) => (
    <li
      className={`${card} overflow-hidden transition-colors ${
        selected ? 'border-brand ring-1 ring-brand/25' : ''
      }`}
    >
      <GroupHead
        group={g}
        compact={compact}
        expanded={expanded}
        onToggleExpand={() => setExpanded((v) => !v)}
        selected={selected}
        onSelect={onSelect}
      />
      <div className="px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ul aria-label={s.categories} className="flex flex-wrap gap-1.5">
            {[...categoryCounts(g)].map(([c, n]) => (
              <li key={c} className={badgeClass()}>
                {CATEGORY_LABELS[c]}
                {n > 1 ? `${s.sep}${n}` : ''}
              </li>
            ))}
          </ul>
          {!showBody && g.reports[0] ? (
            <p className="min-w-0 flex-1 truncate text-sm text-muted">{g.reports[0].comment}</p>
          ) : null}
        </div>
        <GroupState group={g} current={current} />
        {showBody ? (
          <ol className="mt-3 divide-y divide-border border-t border-border">
            {g.reports.map((r) => (
              <ReportItem key={r.id} group={g} report={r} names={names} />
            ))}
          </ol>
        ) : null}
        <RowActions
          group={g}
          busy={quickResolve.isPending}
          reopenBusy={reopen.isPending}
          onQuick={(status) => quick(status, current)}
          onResolve={() => setResolving(true)}
          onReopen={() => reopen.mutate(g.resolution!.id)}
        />
        {reopen.isError ? (
          <p role="alert" className="mt-2 text-sm text-state-learn">
            {reopen.error instanceof ReportError ? reopen.error.message : s.notReopened}
          </p>
        ) : null}
        {quickResolve.isError ? (
          <p role="alert" className="mt-2 text-sm text-state-learn">
            {quickResolve.error instanceof ReportError ? quickResolve.error.message : s.notResolved}
          </p>
        ) : null}
      </div>
      {resolving ? (
        <ResolveDialog group={g} current={current} onClose={() => setResolving(false)} />
      ) : null}
    </li>
  );

  if (g.kind === 'card' && !g.resolution) {
    return <CardVersion targetId={g.targetId}>{body}</CardVersion>;
  }
  return body(noteVersion);
}

function RowActions({
  group: g,
  busy,
  reopenBusy,
  onQuick,
  onResolve,
  onReopen,
}: {
  group: ReportGroup;
  busy: boolean;
  reopenBusy: boolean;
  onQuick: (status: ResolutionStatus) => void;
  onResolve: () => void;
  onReopen: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
      {g.resolution ? (
        <div className="ml-auto">
          <button
            type="button"
            disabled={reopenBusy}
            onClick={onReopen}
            className={`${button.base} ${button.secondary} px-3 py-1.5`}
          >
            <RotateCcw className="size-4" aria-hidden="true" /> {s.reopen}
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <CopyButton text={chatText([g])} label={s.copy.one} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => onQuick('fixed')}
              className={`${button.base} ${button.secondary} px-2.5 py-1.5 text-xs`}
            >
              <Check className="size-3.5 text-brand" aria-hidden="true" /> {s.quickFixed}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onQuick('not_an_error')}
              className={`${button.base} ${button.ghost} px-2.5 py-1.5 text-xs`}
            >
              <XCircle className="size-3.5" aria-hidden="true" /> {s.quickNotError}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onResolve}
              className={`${button.base} ${button.primary} px-3 py-1.5`}
            >
              <Check className="size-4" aria-hidden="true" /> {reportDialogsStrings.resolve}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function GroupHead({
  group: g,
  compact,
  expanded,
  onToggleExpand,
  selected,
  onSelect,
}: {
  group: ReportGroup;
  compact: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  selected: boolean;
  onSelect: ((shiftKey: boolean) => void) | undefined;
}) {
  const [previewing, setPreviewing] = useState(false);
  const link = placeLink(g.kind, g.targetId, g.code, g.reports[0]?.location ?? {});
  const code = codeWithVersion(g.code, g.version) ?? g.targetId;
  const handleCheck = (e: MouseEvent<HTMLInputElement>) => {
    onSelect?.(e.shiftKey);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-border/70 bg-surface-2/50 px-4 py-2.5 sm:px-5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {onSelect ? (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => undefined}
            onClick={handleCheck}
            aria-label={s.selectGroup(code)}
            className="size-4 cursor-pointer rounded border-border accent-brand"
          />
        ) : null}
        {compact ? (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            aria-label={expanded ? s.collapse : s.expand}
            className="rounded p-0.5 text-muted hover:bg-surface-2 hover:text-ink"
          >
            {expanded ? (
              <ChevronDown className="size-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-4" aria-hidden="true" />
            )}
          </button>
        ) : null}
        <Badge>{KIND_LABELS[g.kind]}</Badge>
        {link ? (
          <PlaceAnchor to={link} external={g.kind === 'note'}>
            <span className="font-mono text-sm font-medium">{code}</span>
          </PlaceAnchor>
        ) : (
          <span className="font-mono text-sm font-medium">{code}</span>
        )}
        {g.title ? <span className="min-w-0 text-sm text-ink">{g.title}</span> : null}
        {canPreview(g) ? <PreviewButton onClick={() => setPreviewing(true)} /> : null}
      </div>
      {previewing ? <ReportPreview group={g} onClose={() => setPreviewing(false)} /> : null}
      <span className="text-xs text-muted tabular-nums">
        {s.people(g.reporters)}
        {s.sep}
        {formatDateTime(g.lastAt)}
      </span>
    </div>
  );
}

/** The decision taken, or (still open) whether the content changed since it was reported. */
function GroupState({ group: g, current }: { group: ReportGroup; current: number | null }) {
  if (!g.resolution) {
    const oldest = changedSince(g, current);
    return oldest === null ? null : (
      <p className="mt-2 rounded-md bg-brand-soft px-3 py-1.5 text-sm text-ink">
        {s.version(oldest, current!)}
      </p>
    );
  }
  const r = g.resolution;
  return (
    <p className="mt-3 text-sm">
      <span className="font-medium">
        {STATUS_LABELS[r.status]}
        {r.status === 'fixed' && r.fixedVersion ? s.inVersion(r.fixedVersion) : ''}
      </span>
      <span className="text-muted">
        {s.sep}
        {formatDateTime(r.resolvedAt)}
      </span>
      {r.note ? <span className="mt-1 block whitespace-pre-wrap text-muted">{r.note}</span> : null}
    </p>
  );
}
