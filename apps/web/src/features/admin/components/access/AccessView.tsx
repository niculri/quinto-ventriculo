// «Acceso» once its report came: the accounts without an invitation (only with the site closed), who comes in, the
// form, the invited by list with the people chosen to move, the blocked, and the popups to remove and to name.
import { useState } from 'react';
import { Users } from 'lucide-react';
import { LiveToast } from '../../../../shared/ui/Toast';
import { card } from '../../../../shared/ui/styles';
import type { AccessReport } from '../../api/repository';
import { appointingKey, invitesByList, removalKey, withChosen } from '../../model/access';
import { useMoveBar } from '../../hooks/useMoveBar';
import type { Appointing, Removing } from '../../model/access';
import { accessViewStrings as s } from './strings/AccessView.strings';
import { AdminDialog } from './AdminDialog';
import { BlockedSection } from './BlockedSection';
import { InviteForm } from './InviteForm';
import { InviteList } from './InviteList';
import { MoveBar } from './MoveBar';
import { RemoveDialog } from './RemoveDialog';
import { Strays } from './Strays';

export function AccessView({ report }: { report: AccessReport }) {
  const [removing, setRemoving] = useState<Removing | null>(null);
  const [appointing, setAppointing] = useState<Appointing | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set());
  const bar = useMoveBar(report, chosen, () => setChosen(new Set()));
  const byList = invitesByList(report.invited);
  return (
    <>
      {report.accountsWithoutInvite.length && !report.openToDomain ? (
        <Strays report={report} />
      ) : null}
      <section aria-labelledby="who" className={`${card} mt-6 flex gap-3 px-4 py-4 sm:px-5`}>
        <Users className="mt-0.5 size-5 flex-none text-brand" aria-hidden="true" />
        <div className="min-w-0">
          <h3 id="who" className="font-semibold">
            {s.who.title}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {report.openToDomain
              ? s.who.open
              : s.who.invitedOnly(report.invited.length, report.lists.length)}
          </p>
        </div>
      </section>
      <InviteForm lists={report.lists.map((l) => l.list)} />
      <section aria-labelledby="invited" className="mt-8">
        <h3 id="invited" className="font-serif text-xl font-semibold">
          {s.invited.title}
        </h3>
        {byList.length ? <MoveBar bar={bar} /> : null}
        {byList.length ? (
          <div className="mt-4 space-y-4">
            {byList.map(([list, people]) => (
              <InviteList
                key={list}
                list={list}
                people={people}
                report={report}
                chosen={chosen}
                onChoose={(emails, on) => setChosen((c) => withChosen(c, emails, on))}
                busy={bar.busy}
                onRemove={setRemoving}
                onAppoint={setAppointing}
              />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-muted">{s.invited.none}</p>
        )}
      </section>
      <BlockedSection blocked={report.blocked} />
      {/* A new popup for each one: nothing of the one before stays (what was written, its answer). */}
      {removing ? (
        <RemoveDialog
          key={removalKey(removing)}
          target={removing}
          onClose={() => setRemoving(null)}
        />
      ) : null}
      {appointing ? (
        <AdminDialog
          key={appointingKey(appointing)}
          target={appointing}
          onClose={() => setAppointing(null)}
        />
      ) : null}
      <LiveToast message={bar.toast} />
    </>
  );
}
