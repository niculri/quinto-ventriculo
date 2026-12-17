// The top of «Calidad de las tarjetas»: four figures of the scope and the two lists as tabs, each with how many it has.
import type { CardQualityReport } from '@qv/schema';
import { NUMBER } from '../../model/usage';
import type { QualityList } from '../../model/cardQuality';
import { card } from '../../../../shared/ui/styles';
import { Skeleton } from '../../../../shared/ui/Loading';
import { qualityHeaderStrings as s } from './strings/QualityHeader.strings';
import { scopePickerStrings } from './strings/ScopePicker.strings';

type Ready = Extract<CardQualityReport, { status: 'ok' }>;

/** Cards in either list with open reports, each once. */
function reported(report: Ready) {
  const keys = new Set<string>();
  for (const c of [...report.hardest, ...report.suspicious]) {
    if (c.openReports) keys.add(`${c.noteGuid}:${String(c.ord)}`);
  }
  return keys.size;
}

export function QualityFigures({ report, min }: { report: Ready | null; min: number }) {
  const figures = [
    [s.figures.measured, report?.measured],
    [s.figures.few(min), report?.few],
    [s.figures.suspicious, report?.suspicious.length],
    [s.figures.reported, report ? reported(report) : undefined],
  ] as const;
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {figures.map(([label, value]) => (
        <div key={label} className={`${card} px-4 py-3`}>
          <dt className="truncate text-xs font-medium text-muted">{label}</dt>
          <dd className="mt-1 h-8 text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {value === undefined ? <Skeleton className="h-7 w-14" /> : NUMBER.format(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ListTabs({
  list,
  report,
  onList,
}: {
  list: QualityList;
  report: Ready | null;
  onList: (l: QualityList) => void;
}) {
  return (
    <div role="group" aria-label={s.lists} className="mt-5 flex gap-1 border-b border-border">
      {(['hardest', 'suspicious'] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={list === l}
          onClick={() => {
            onList(l);
          }}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
            list === l ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          {scopePickerStrings.lists[l]}
          <span className="ml-1.5 rounded-full bg-surface-2 px-1.5 py-0.5 text-xs text-muted tabular-nums">
            {report ? NUMBER.format(report[l].length) : '–'}
          </span>
        </button>
      ))}
    </div>
  );
}
