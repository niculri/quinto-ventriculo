// The dashboard's panels on what is used most: the site's sections, the courses, the decks, the tests, the notes and
// the atlas, each with a link to its page.
import type { Catalog, UsageCount, UsageReport, UsageActivity } from '@qv/schema';
import { paths } from '../../../../shared/lib/paths';
import { buildAnkiTree } from '../../../catalog/model/tree';
import { findCourse } from '../../../catalog/model/catalog';
import { NUMBER, deckNamed, noteNamed, quizNamed } from '../../model/usage';
import { Panel } from '../dashboard/Panel';
import { RankList } from '../dashboard/RankList';
import { contentPanelsStrings as s, funnelStrings as f } from './strings/ContentPanels.strings';

const exact = (v: UsageCount | null) => (typeof v === 'number' ? v : 0);

export function SectionsPanel({ activity }: { activity: UsageActivity }) {
  return (
    <Panel title={s.sections.title} hint={s.sections.hint}>
      <RankList
        label={s.sections.list}
        empty={s.sections.empty}
        limit={11}
        rows={activity.sections.map((x) => ({
          key: x.section,
          name: s.sections.names[x.section],
          value: x.pageViews,
          detail: s.students(x.students),
        }))}
      />
    </Panel>
  );
}

export function CoursesPanel({ activity, catalog }: { activity: UsageActivity; catalog: Catalog }) {
  return (
    <Panel title={s.courses.title} hint={s.courses.hint}>
      <RankList
        label={s.courses.list}
        empty={s.courses.empty}
        rows={activity.courses.map((c) => {
          const found = findCourse(catalog, c.courseSlug);
          return {
            key: c.courseSlug,
            name: found?.course.name ?? c.courseSlug,
            to: found ? paths.course(found.course) : undefined,
            value: c.pageViews,
            detail: s.students(c.students),
          };
        })}
      />
    </Panel>
  );
}

export function DecksPanel({ report, catalog }: { report: UsageReport; catalog: Catalog }) {
  const tree = buildAnkiTree(catalog);
  return (
    <Panel title={s.decks.title} hint={s.decks.hint}>
      <RankList
        label={s.decks.list}
        empty={s.decks.empty}
        rows={report.decks.map((d) => {
          const named = deckNamed(tree, d.deckId);
          return {
            key: d.deckId,
            name: named.name,
            where: named.detail ?? undefined,
            to: named.to ?? undefined,
            value: d.answers,
            detail: s.students(d.students),
          };
        })}
      />
    </Panel>
  );
}

export function QuizzesPanel({ report, catalog }: { report: UsageReport; catalog: Catalog }) {
  return (
    <Panel title={s.quizzes.title} hint={s.quizzes.hint}>
      <RankList
        label={s.quizzes.list}
        empty={s.quizzes.empty}
        rows={report.quizzes.map((q) => {
          const named = quizNamed(catalog, q.quizId);
          return {
            key: q.quizId,
            name: named.name,
            where: named.detail ?? undefined,
            to: named.to ?? undefined,
            value: exact(q.roundsStarted),
            detail: s.quizzes.finished(exact(q.roundsFinished)),
          };
        })}
      />
    </Panel>
  );
}

export function NotesPanel({ report, catalog }: { report: UsageReport; catalog: Catalog }) {
  const notes = (report.opens?.top ?? []).filter((t) => t.kind === 'note');
  return (
    <Panel title={s.notes.title} hint={s.notes.hint}>
      <RankList
        label={s.notes.list}
        empty={s.notes.empty}
        rows={notes.map((n) => {
          const named = noteNamed(catalog, n.id);
          return {
            key: n.id,
            name: named.name,
            where: named.detail ?? undefined,
            to: named.to ?? undefined,
            value: n.opens,
          };
        })}
      />
    </Panel>
  );
}

export function AtlasPanel({ report }: { report: UsageReport }) {
  const atlas = report.atlas;
  return (
    <Panel title={s.atlas.title} hint={s.atlas.hint}>
      {atlas ? (
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-muted">
              <th scope="col" className="pb-2 text-left font-medium">
                <span className="sr-only">{s.atlas.title}</span>
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                {s.atlas.last7}
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                {s.atlas.last30}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(
              [
                ['searches', s.atlas.searches],
                ['platesOpened', s.atlas.plates],
                ['students', s.atlas.students],
              ] as const
            ).map(([key, name]) => (
              <tr key={key}>
                <th scope="row" className="py-2 text-left font-normal text-ink">
                  {name}
                </th>
                <td className="py-2 text-right font-semibold text-ink">
                  {NUMBER.format(atlas.last7[key])}
                </td>
                <td className="py-2 text-right font-semibold text-ink">
                  {NUMBER.format(atlas.last30[key])}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-muted">{s.atlas.none}</p>
      )}
    </Panel>
  );
}

const SHARE = new Intl.NumberFormat('es-CL', {
  style: 'percent',
  maximumFractionDigits: 0,
});

/** `accounts` is how many exist when the site is open to the domain, null while it is only for the invited. */
export function FunnelPanel({
  report,
  accounts,
}: {
  report: UsageReport;
  accounts: number | null;
}) {
  const signedIn = exact(report.invited.signedIn);
  const first = accounts ?? signedIn + exact(report.invited.never);
  const steps = [
    {
      key: 'first',
      name: accounts === null ? f.invited : f.accounts,
      value: first,
    },
    ...(accounts === null ? [{ key: 'in', name: f.signedIn, value: signedIn }] : []),
    {
      key: 'active',
      name: f.activated,
      value: exact(report.activation.activated),
    },
  ];
  return (
    <Panel title={f.title} hint={f.hint}>
      <RankList
        label={f.list}
        empty={f.empty}
        keepOrder
        rows={steps.map((x) => ({
          ...x,
          detail: first ? f.ofFirst(SHARE.format(x.value / first)) : undefined,
        }))}
      />
    </Panel>
  );
}
