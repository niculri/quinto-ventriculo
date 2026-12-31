// B12 interaction signals in Admin → Usage: top tracked buttons, study/quiz funnels, and friction points.
import type { FunnelStep, UsageSignals } from '@qv/schema';
import { Panel } from '../dashboard/Panel';
import { RankList } from '../dashboard/RankList';
import { signalsPanelsStrings as s } from './strings/SignalsPanels.strings';

const SHARE = new Intl.NumberFormat('es-CL', { style: 'percent', maximumFractionDigits: 0 });
const EMPTY: UsageSignals = { clicks: [], funnels: [], friction: [] };

const STUDY_STEPS: readonly FunnelStep[] = ['study.open', 'study.answer', 'study.done'];
const QUIZ_STEPS: readonly FunnelStep[] = ['quiz.open', 'quiz.start', 'quiz.answer', 'quiz.done'];

function funnelRows(steps: readonly FunnelStep[], counts: ReadonlyMap<FunnelStep, number>) {
  const first = counts.get(steps[0]!) ?? 0;
  return steps.map((step) => {
    const value = counts.get(step) ?? 0;
    return {
      key: step,
      name: s.funnelLabels[step],
      value,
      detail: first > 0 ? s.funnels.ofFirst(SHARE.format(value / first)) : undefined,
    };
  });
}

export function SignalsPanels({ signals }: { signals: UsageSignals | undefined }) {
  const data = signals ?? EMPTY;
  const funnelMap = new Map(data.funnels.map((f) => [f.step, f.count]));
  const hasFunnel = data.funnels.some((f) => f.count > 0);
  const funnelList = hasFunnel
    ? [...funnelRows(STUDY_STEPS, funnelMap), ...funnelRows(QUIZ_STEPS, funnelMap)]
    : [];

  return (
    <>
      <Panel title={s.clicks.title} hint={s.clicks.hint}>
        <RankList
          label={s.clicks.list}
          empty={s.clicks.empty}
          rows={data.clicks.slice(0, 10).map((c) => ({
            key: c.action,
            name: s.clickLabels[c.action],
            value: c.count,
          }))}
        />
      </Panel>
      <Panel title={s.funnels.title} hint={s.funnels.hint}>
        <RankList label={s.funnels.list} empty={s.funnels.empty} keepOrder rows={funnelList} />
      </Panel>
      <Panel title={s.friction.title} hint={s.friction.hint}>
        <RankList
          label={s.friction.list}
          empty={s.friction.empty}
          rows={data.friction.slice(0, 10).map((f) => ({
            key: `${f.issue}:${f.page}`,
            name: s.frictionLabels[f.issue],
            detail: f.page,
            value: f.count,
          }))}
        />
      </Panel>
    </>
  );
}
