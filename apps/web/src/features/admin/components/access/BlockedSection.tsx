// «Bloqueadas»: blocking an account by email with an optional reason, the accounts on the list and unblocking them.
import { useId, useState } from 'react';
import { Ban } from 'lucide-react';
import { formatDate } from '../../../../shared/lib/dates';
import { button, card } from '../../../../shared/ui/styles';
import { normalizeEmail } from '../../api/repository';
import type { AccessBlocked } from '../../api/repository';
import { blockedSectionStrings as s } from './strings/BlockedSection.strings';
import { inviteRowStrings } from './strings/InviteRow.strings';
import { BlockDialog, UnblockDialog } from './BlockDialogs';

const field =
  'mt-1.5 h-11 w-full rounded-lg border border-border bg-bg px-3 text-base text-ink sm:h-10 sm:text-sm';

export function BlockedSection({ blocked }: { blocked: AccessBlocked[] }) {
  const id = useId();
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [blocking, setBlocking] = useState<{ email: string; reason: string | null } | null>(null);
  const [unblocking, setUnblocking] = useState<string | null>(null);
  const clean = normalizeEmail(email);
  return (
    <section aria-labelledby={`${id}-title`} className="mt-8">
      <h3 id={`${id}-title`} className="font-serif text-xl font-semibold">
        {s.title}
      </h3>
      <p className="mt-1 text-sm text-muted">{s.lead}</p>
      <form
        className={`${card} mt-3 grid gap-3 px-4 py-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:px-5`}
        onSubmit={(e) => {
          e.preventDefault();
          if (clean) setBlocking({ email: clean, reason: reason.trim() || null });
        }}
      >
        <div className="min-w-0">
          <label htmlFor={`${id}-email`} className="text-sm font-medium">
            {s.email}
          </label>
          <input
            id={`${id}-email`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className={`${field} font-mono`}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-reason`} className="text-sm font-medium">
            {s.reason} <span className="font-normal text-muted">{s.optional}</span>
          </label>
          <input
            id={`${id}-reason`}
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            autoComplete="off"
            className={field}
          />
        </div>
        <button
          type="submit"
          disabled={!clean}
          className={`${button.base} ${button.danger} justify-self-end`}
        >
          <Ban className="size-4" aria-hidden="true" />
          {s.block}
        </button>
      </form>
      {blocked.length ? (
        <ul className={`${card} mt-4 divide-y divide-border`}>
          {blocked.map((b) => (
            <BlockedRow key={b.email} blocked={b} onUnblock={() => setUnblocking(b.email)} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-muted">{s.none}</p>
      )}
      {/* A new popup for each one: nothing of the one before stays (its answer). */}
      {blocking ? (
        <BlockDialog
          key={blocking.email}
          target={blocking}
          onClose={() => setBlocking(null)}
          onBlocked={() => {
            setEmail('');
            setReason('');
          }}
        />
      ) : null}
      {unblocking ? (
        <UnblockDialog key={unblocking} email={unblocking} onClose={() => setUnblocking(null)} />
      ) : null}
    </section>
  );
}

function BlockedRow({ blocked: b, onUnblock }: { blocked: AccessBlocked; onUnblock: () => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      <div className="min-w-0">
        <p className="font-mono text-sm break-all text-ink">{b.email}</p>
        <p className="mt-0.5 text-xs break-words text-muted">
          {s.blockedOn(formatDate(b.blockedAt))}
          {s.by(b.blockedBy)}
          {inviteRowStrings.sep}
          {b.hasAccount ? s.hasAccount : s.noAccount}
          {b.reason ? `${inviteRowStrings.sep}${b.reason}` : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={onUnblock}
        aria-label={s.unblockLabel(b.email)}
        className={`${button.base} ${button.secondary} px-3 py-1.5`}
      >
        {s.unblock}
      </button>
    </li>
  );
}
