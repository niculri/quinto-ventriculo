// One invited person: the box to choose them, email, dates and note, and the buttons the viewer may use on them; a
// blocked one says so and is never named administrator.
import { formatDate, formatDateTime } from '../../../../shared/lib/dates';
import { button } from '../../../../shared/ui/styles';
import type { AccessInvite } from '../../api/repository';
import { inviteRowStrings } from './strings/InviteRow.strings';
import { ChooseBox } from './ChooseBox';

const secondary = `${button.base} ${button.secondary} px-3 py-1.5`;

export function InviteRow({
  invite: i,
  isOwner,
  youAreOwner,
  blocked,
  chosen,
  onChoose,
  busy,
  onRemove,
  onAppoint,
}: {
  invite: AccessInvite;
  isOwner: boolean;
  youAreOwner: boolean;
  blocked: boolean;
  chosen: boolean;
  onChoose: (on: boolean) => void;
  busy: boolean;
  onRemove: () => void;
  onAppoint: (admin: boolean) => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="pt-0.5">
          <ChooseBox
            label={inviteRowStrings.row.chooseLabel(i.email)}
            state={chosen ? 'all' : 'none'}
            onChange={onChoose}
            disabled={busy}
          />
        </span>
        <div className="min-w-0">
          <p className="font-mono text-sm break-all text-ink">{i.email}</p>
          <p className="mt-0.5 text-xs text-muted">
            {inviteRowStrings.row.invitedOn(formatDate(i.invitedAt))}
            {inviteRowStrings.sep}
            {i.hasAccount
              ? i.lastSeenAt
                ? inviteRowStrings.row.lastSignIn(formatDateTime(i.lastSeenAt))
                : inviteRowStrings.row.hasAccount
              : inviteRowStrings.row.noAccount}
            {i.note ? `${inviteRowStrings.sep}${i.note}` : ''}
          </p>
        </div>
      </div>
      <RowActions
        invite={i}
        isOwner={isOwner}
        youAreOwner={youAreOwner}
        blocked={blocked}
        onRemove={onRemove}
        onAppoint={onAppoint}
      />
    </li>
  );
}

/** An administrator's mark, which the site owner can take away; for anybody else, «Hacer administrador» (or «Bloqueada»)
 * and «Sacar». */
function RowActions({
  invite: i,
  isOwner,
  youAreOwner,
  blocked,
  onRemove,
  onAppoint,
}: {
  invite: AccessInvite;
  isOwner: boolean;
  youAreOwner: boolean;
  blocked: boolean;
  onRemove: () => void;
  onAppoint: (admin: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {i.admin ? (
        <>
          <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand">
            {isOwner ? inviteRowStrings.row.owner : inviteRowStrings.row.admin}
          </span>
          {youAreOwner && !isOwner ? (
            <button
              type="button"
              onClick={() => onAppoint(false)}
              aria-label={inviteRowStrings.row.unappointLabel(i.email)}
              className={secondary}
            >
              {inviteRowStrings.row.unappoint}
            </button>
          ) : null}
        </>
      ) : (
        <>
          {blocked ? (
            <span className="rounded-full bg-[#c2410c]/8 px-2.5 py-1 text-xs font-medium text-[#c2410c] dark:text-[#f0875a]">
              {inviteRowStrings.row.blocked}
            </span>
          ) : youAreOwner ? (
            <button
              type="button"
              onClick={() => onAppoint(true)}
              aria-label={inviteRowStrings.row.appointLabel(i.email)}
              className={secondary}
            >
              {inviteRowStrings.row.appoint}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onRemove}
            aria-label={inviteRowStrings.row.removeLabel(i.email)}
            className={secondary}
          >
            {inviteRowStrings.row.remove}
          </button>
        </>
      )}
    </div>
  );
}
