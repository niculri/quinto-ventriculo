// The «Modo Anki» tab: the gymkana as an Anki deck, its switch (a unit of the assessment, like a week), studying
// it and its cards.
import { Link } from 'react-router';
import { activation } from '@qv/study';
import { paths } from '../../../shared/lib/paths';
import { Switch } from '../../../shared/ui/Switch';
import { button, card } from '../../../shared/ui/styles';
import { FROM_GYMKANA } from '../../catalog/model/gymkana';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { useSetActivation, useStudyPlan } from '../../progress/queries';
import { ankiBlockStrings as s } from './strings/AnkiBlock.strings';

export function AnkiBlock({ node }: { node: CourseDeckNode }) {
  const plan = useStudyPlan();
  const activate = useSetActivation();
  const on = plan.data ? activation([node], plan.data).on.has(node.id) : false;
  return (
    <div className={`${card} p-4 sm:p-6`}>
      <p className="text-sm text-muted">{s.text}</p>
      <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 text-sm font-medium">
        {s.on}
        <Switch
          label={s.on}
          checked={on}
          disabled={!plan.data}
          onChange={(active) => activate.mutate([{ deckId: node.id, active }])}
        />
      </label>
      {activate.isError ? (
        <p role="alert" className="mt-2 text-sm text-state-learn">
          {s.failed}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          to={paths.deckStudy(node.ref, FROM_GYMKANA)}
          className={`${button.base} ${button.primary}`}
        >
          {s.study}
        </Link>
        <Link
          to={paths.cards(node.ref, FROM_GYMKANA)}
          className={`${button.base} ${button.secondary}`}
        >
          {s.seeStations}
        </Link>
      </div>
    </div>
  );
}
