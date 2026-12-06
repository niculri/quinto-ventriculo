// «Qué estás estudiando» under an assessment's cards: closed, the units that are on; open, all of them to turn on.
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useLocation } from 'react-router';
import type { Counts } from '@qv/srs';
import type { SeenCounts, StudyPlan } from '@qv/study';
import { UNIT_DEPTH } from '@qv/study';
import { CHOOSE_UNITS_HASH } from '../../../shared/lib/paths';
import { card, tapArea } from '../../../shared/ui/styles';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { SimpleDeckTree } from '../../decks/components/SimpleDeckTree';
import { unitsOf } from '../model/material';
import { chooseUnitsStrings as s } from './strings/ChooseUnits.strings';

export function ChooseUnits({
  node,
  counts,
  seen,
  plan,
}: {
  node: CourseDeckNode;
  counts: Map<string, Counts> | undefined;
  seen: SeenCounts | undefined;
  plan: StudyPlan;
}) {
  const { total, on } = unitsOf(node, plan);
  const choosing = useLocation().hash === `#${CHOOSE_UNITS_HASH}`;
  const [open, setOpen] = useState(choosing);
  if (!total) return null;
  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-ink ${tapArea}`}
      >
        <ChevronRight
          className={`size-4 transition-transform ${open ? 'rotate-90' : ''}`}
          aria-hidden="true"
        />
        {s.units.title}
        {on}
        {s.units.of}
        {total} {s.units.on(on)}
        {open ? null : <span className="text-brand">{s.units.choose}</span>}
      </button>
      {open || on > 0 ? (
        <div className={`${card} mt-2 p-3 sm:px-5`}>
          <SimpleDeckTree
            root={node}
            counts={counts}
            plan={plan}
            seen={seen}
            label={s.units.list(node.label)}
            upTo={UNIT_DEPTH}
            onlyOn={!open}
          />
        </div>
      ) : null}
    </div>
  );
}
