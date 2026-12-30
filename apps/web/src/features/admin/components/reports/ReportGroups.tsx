// The open or resolved reports triage inbox: tabs, filters, search, sorting, compact view, multi-select with
// Shift+Click range selection, 1-click & bulk resolution, and the list of blocked users.
import { useEffect, useState } from 'react';
import type { ResolutionStatus } from '@qv/schema';
import type { ReportGroup, ReportQueue, ResolveInput } from '../../../reports/api/repository';
import { useBulkResolveReports } from '../../../reports/hooks/useReports';
import type { BulkResolveResult } from '../../../reports/hooks/useReports';
import { Switch } from '../../../../shared/ui/Switch';
import { LiveToast } from '../../../../shared/ui/Toast';
import { card } from '../../../../shared/ui/styles';
import { chatText } from '../../../reports/model/labels';
import {
  INITIAL_REPORT_FILTER,
  filterAndSortGroups,
  fixedVersionOf,
  groupKey,
  kindCounts,
  proposedVersion,
  selectRange,
} from '../../model/reports';
import type { ReportFilter } from '../../model/reports';
import { reportGroupsStrings as s } from './strings/ReportGroups.strings';
import { reportGroupRowStrings } from './strings/ReportGroupRow.strings';
import { reportDialogsStrings } from './strings/ReportDialogs.strings';
import { BlockedRow } from './BlockedRow';
import { BulkActionsBar } from './BulkActionsBar';
import { BulkResolveDialog } from './BulkResolveDialog';
import { CopyButton } from './CopyButton';
import { ReportFiltersBar } from './ReportFiltersBar';
import { ReportGroupRow } from './ReportGroupRow';

export type Showing = 'open' | 'resolved';

const TOAST_MS = 4000;

function bulkMessage({ resolved, failed }: BulkResolveResult): string {
  if (resolved === 0) return s.bulkFailed;
  return failed > 0 ? s.bulkPartial(resolved, failed) : s.bulkDone(resolved);
}

function toResolveInputs(
  groups: readonly ReportGroup[],
  status: ResolutionStatus,
  note: string | null,
): ResolveInput[] {
  return groups.map((g) => ({
    kind: g.kind,
    targetId: g.targetId,
    status,
    note,
    fixedVersion: status === 'fixed' ? fixedVersionOf(proposedVersion(g, null)) : null,
  }));
}

function useReportSelection(
  open: readonly ReportGroup[],
  visibleKeys: readonly string[],
  showing: Showing,
  escapeDisabled: boolean,
) {
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [anchorKey, setAnchorKey] = useState<string | null>(null);
  const selected = showing === 'open' ? open.filter((g) => selectedKeys.has(groupKey(g))) : [];
  const allSelected = visibleKeys.length > 0 && visibleKeys.every((k) => selectedKeys.has(k));
  const someSelected = visibleKeys.some((k) => selectedKeys.has(k));

  useEffect(() => {
    if (!selected.length || escapeDisabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedKeys(new Set());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected.length, escapeDisabled]);

  const toggleOne = (key: string, shiftKey: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (shiftKey && anchorKey) {
        for (const k of selectRange(visibleKeys, anchorKey, key)) next.add(k);
      } else if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
    setAnchorKey(key);
  };

  const toggleAll = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const k of visibleKeys) {
        if (allSelected) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  };

  return {
    selectedKeys,
    selected,
    allSelected,
    someSelected,
    toggleOne,
    toggleAll,
    clear: () => setSelectedKeys(new Set()),
  };
}

interface ReportGroupsProps {
  queue: ReportQueue;
  showing: Showing;
  onShow: (showing: Showing) => void;
  names: boolean;
  onNames: (names: boolean) => void;
}

export function ReportGroups({ queue, showing, onShow, names, onNames }: ReportGroupsProps) {
  const { open, resolved } = queue;
  const list = showing === 'open' ? open : resolved;
  const [filter, setFilter] = useState<ReportFilter>(INITIAL_REPORT_FILTER);
  const [compact, setCompact] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const bulkResolve = useBulkResolveReports();

  const visible = filterAndSortGroups(list, filter);
  const visibleKeys = visible.map(groupKey);
  const sel = useReportSelection(open, visibleKeys, showing, bulkDialogOpen);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  const runBulk = (status: ResolutionStatus, note: string | null) => {
    bulkResolve.mutate(toResolveInputs(sel.selected, status, note), {
      onSuccess: (result) => {
        setBulkDialogOpen(false);
        sel.clear();
        setToast(bulkMessage(result));
      },
    });
  };

  return (
    <section aria-labelledby="reports" className={`mt-6 ${sel.selected.length ? 'pb-24' : ''}`}>
      <ReportsHeader
        showing={showing}
        openCount={open.length}
        resolvedCount={resolved.length}
        names={names}
        onNames={onNames}
        copyGroups={showing === 'open' && open.length ? (visible.length ? visible : open) : null}
        onShow={(next) => {
          onShow(next);
          sel.clear();
        }}
      />
      {list.length ? (
        <ReportFiltersBar
          total={list.length}
          shown={visible.length}
          counts={kindCounts(list)}
          filter={filter}
          onFilter={setFilter}
          compact={compact}
          onCompact={setCompact}
          selectable={showing === 'open'}
          allSelected={sel.allSelected}
          someSelected={sel.someSelected}
          onToggleAll={sel.toggleAll}
        />
      ) : null}
      <ReportsList
        visible={visible}
        hasAny={list.length > 0}
        showing={showing}
        names={names}
        compact={compact}
        selectedKeys={sel.selectedKeys}
        onSelect={sel.toggleOne}
        onQuickResolved={(status) => setToast(s.quickDone(reportDialogsStrings.statuses[status]))}
      />
      <BulkActionsBar
        selected={sel.selected}
        busy={bulkResolve.isPending}
        onMarkFixed={() => runBulk('fixed', null)}
        onMarkNotError={() => runBulk('not_an_error', null)}
        onOpenDialog={() => setBulkDialogOpen(true)}
        onClear={sel.clear}
      />
      {bulkDialogOpen ? (
        <BulkResolveDialog
          groups={sel.selected}
          busy={bulkResolve.isPending}
          onConfirm={runBulk}
          onClose={() => setBulkDialogOpen(false)}
        />
      ) : null}
      <LiveToast message={toast} corner />
    </section>
  );
}

function ReportsList({
  visible,
  hasAny,
  showing,
  names,
  compact,
  selectedKeys,
  onSelect,
  onQuickResolved,
}: {
  visible: readonly ReportGroup[];
  hasAny: boolean;
  showing: Showing;
  names: boolean;
  compact: boolean;
  selectedKeys: ReadonlySet<string>;
  onSelect: (key: string, shiftKey: boolean) => void;
  onQuickResolved: (status: ResolutionStatus) => void;
}) {
  if (!visible.length) {
    return (
      <p className="mt-4 text-muted">
        {hasAny ? s.noneMatch : showing === 'open' ? s.noneOpen : s.noneResolved}
      </p>
    );
  }
  return (
    <ol className="mt-3 space-y-3">
      {visible.map((g) => {
        const key = groupKey(g);
        return (
          <ReportGroupRow
            key={key}
            group={g}
            names={names}
            compact={compact}
            selected={showing === 'open' && selectedKeys.has(key)}
            {...(showing === 'open'
              ? {
                  onSelect: (shiftKey: boolean) => onSelect(key, shiftKey),
                  onQuickResolved,
                }
              : {})}
          />
        );
      })}
    </ol>
  );
}

function ReportsHeader({
  showing,
  openCount,
  resolvedCount,
  names,
  onNames,
  copyGroups,
  onShow,
}: {
  showing: Showing;
  openCount: number;
  resolvedCount: number;
  names: boolean;
  onNames: (names: boolean) => void;
  copyGroups: readonly ReportGroup[] | null;
  onShow: (showing: Showing) => void;
}) {
  const tab = (value: Showing, label: string, n: number) => (
    <button
      type="button"
      aria-pressed={showing === value}
      onClick={() => onShow(value)}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
        showing === value ? 'bg-brand-soft text-ink' : 'text-muted hover:text-ink'
      }`}
    >
      {s.tab(label, n)}
    </button>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="reports" className="text-base font-semibold">
          {s.reported}
        </h2>
        <div role="group" aria-label={s.showing} className="flex gap-1">
          {tab('open', s.open, openCount)}
          {tab('resolved', s.resolved, resolvedCount)}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          <Switch label={s.names} checked={names} onChange={onNames} />
          {s.names}
        </label>
        {copyGroups ? <CopyButton text={chatText(copyGroups)} label={s.copyAll} /> : null}
      </div>
    </>
  );
}

export function BlockedList({ queue, names }: { queue: ReportQueue; names: boolean }) {
  const { blocked } = queue;
  if (!blocked.length) return null;
  return (
    <section aria-labelledby="reports-blocked" className="mt-10">
      <h2 id="reports-blocked" className="text-base font-semibold">
        {s.blocked(blocked.length)}
      </h2>
      <ul className={`${card} mt-3 divide-y divide-border`}>
        {blocked.map((b) => (
          <BlockedRow key={b.id} id={b.id} at={b.blockedAt}>
            {names ? (b.name ?? b.email ?? s.noName) : s.blockedPerson}
            {names && b.name && b.email ? `${reportGroupRowStrings.sep}${b.email}` : ''}
          </BlockedRow>
        ))}
      </ul>
    </section>
  );
}
