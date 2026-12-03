// How many questions a round takes, which of the chosen ones and of which kind, and the time for each one (essays have
// none, and the line under it says so while a time is chosen).
import { COUNT_CHOICES, KIND_CHOICES, ONLY_CHOICES, SECONDS_CHOICES } from '@qv/quiz';
import type { KindChoice, Only, Preferences } from '@qv/quiz';
import { Select } from '../../../shared/ui/Select';
import { roundOptionsStrings as s } from './strings/RoundOptions.strings';

const COUNTS = COUNT_CHOICES.map((n) => ({ value: String(n), label: n ? String(n) : s.all }));
const ONLY = ONLY_CHOICES.map((value) => ({ value, label: s.onlyChoice[value] }));
const KINDS = KIND_CHOICES.map((value) => ({ value, label: s.kindChoice[value] }));
const SECONDS = SECONDS_CHOICES.map((n) => ({
  value: String(n),
  label: n ? s.secondsN(n) : s.noTime,
}));

export function RoundOptions({
  preferences: p,
  kinds,
  essays,
  onChoose,
}: {
  preferences: Preferences;
  /** The section has essays and questions with alternatives: the kind can be chosen. */
  kinds: boolean;
  /** The section has essays: they have no time. */
  essays: boolean;
  onChoose: (p: Preferences) => void;
}) {
  return (
    <>
      {/* The middle one is wider: «Las que fallé la última vez» fits whole. With the kind, two by two. */}
      <div
        className={`mt-6 grid gap-4 ${kinds ? 'sm:grid-cols-2' : 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)]'}`}
      >
        <div className="grid gap-1.5 text-sm font-medium">
          <span aria-hidden="true">{s.count}</span>
          <Select
            label={s.count}
            value={String(p.count)}
            options={COUNTS}
            onChange={(v) => onChoose({ ...p, count: Number(v) })}
          />
        </div>
        <div className="grid gap-1.5 text-sm font-medium">
          <span aria-hidden="true">{s.only}</span>
          <Select<Only>
            label={s.only}
            value={p.only}
            options={ONLY}
            onChange={(only) => onChoose({ ...p, only })}
          />
        </div>
        {kinds ? (
          <div className="grid gap-1.5 text-sm font-medium">
            <span aria-hidden="true">{s.kind}</span>
            <Select<KindChoice>
              label={s.kind}
              value={p.kind}
              options={KINDS}
              onChange={(kind) => onChoose({ ...p, kind })}
            />
          </div>
        ) : null}
        <div className="grid gap-1.5 text-sm font-medium">
          <span aria-hidden="true">{s.seconds}</span>
          <Select
            label={s.seconds}
            value={String(p.seconds)}
            options={SECONDS}
            onChange={(v) => onChoose({ ...p, seconds: Number(v) })}
          />
        </div>
      </div>
      {/* Its place is kept whether or not a time is chosen, so nothing under it moves. */}
      {essays ? (
        <p className={`mt-2 text-sm text-muted ${p.seconds ? '' : 'invisible'}`}>
          {s.essaysNoTime}
        </p>
      ) : null}
    </>
  );
}
