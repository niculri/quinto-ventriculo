// The popups of «Bloqueadas»: blocking one email (what it does, then what was done) and unblocking one.
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Reserved } from '../../../../shared/ui/Reserved';
import { button } from '../../../../shared/ui/styles';
import type { BlockResult } from '../../api/repository';
import { useBlockEmails, useUnblockEmails } from '../../hooks/useAccess';
import { accessFailure } from '../../hooks/accessFailure';
import { accessFailureStrings } from '../../hooks/strings/accessFailure.strings';
import { blockDialogsStrings as s } from './strings/BlockDialogs.strings';
import { inviteResultDialogStrings } from './strings/InviteResultDialog.strings';
import { inviteRowStrings } from './strings/InviteRow.strings';
import { AccessDialog, DoneButton, Emails } from './AccessDialog';

export function BlockDialog({
  target,
  onClose,
  onBlocked,
}: {
  target: { email: string; reason: string | null };
  onClose: () => void;
  onBlocked: () => void;
}) {
  const block = useBlockEmails();
  const [done, setDone] = useState<BlockResult | null>(null);
  const busy = block.isPending;
  return (
    <AccessDialog
      open
      onClose={onClose}
      busy={busy}
      title={done ? s.block.done : s.block.title(target.email)}
    >
      {done ? (
        <BlockDone done={done} onClose={onClose} />
      ) : (
        <>
          <Dialog.Description asChild>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
              <li>{s.block.closes}</li>
              <li>{s.block.keeps}</li>
              {target.reason ? (
                <li className="break-words">{s.block.reason(target.reason)}</li>
              ) : null}
            </ul>
          </Dialog.Description>
          <Confirm
            error={block.isError ? accessFailure(block.error) : null}
            busy={busy}
            onCancel={onClose}
            cancel={s.block.cancel}
            working={s.block.blocking}
            confirm={s.block.confirm}
            onConfirm={() =>
              block.mutate(
                { emails: [target.email], reason: target.reason },
                {
                  onSuccess: (r) => {
                    setDone(r);
                    onBlocked();
                  },
                },
              )
            }
          />
        </>
      )}
    </AccessDialog>
  );
}

function BlockDone({ done, onClose }: { done: BlockResult; onClose: () => void }) {
  return (
    <>
      <Dialog.Description className="mt-2 text-sm text-muted">
        {s.block.blocked(done.blocked.length)}
        {s.block.and}
        {s.block.sessions(done.sessionsClosed)}
        {s.block.end}
      </Dialog.Description>
      <div className="mt-4 space-y-3 text-sm">
        <Emails title={s.block.were} emails={done.already} />
        <Emails title={s.block.kept} emails={done.keptAdmins} why={s.block.keptWhy} />
        {done.rejected.map((x) => (
          <p key={`${x.email}:${x.reason}`} className="text-muted">
            <span className="font-medium text-ink">{s.block.refused}</span>
            {inviteRowStrings.sep}
            <span className="font-mono break-all">
              {x.email || inviteResultDialogStrings.result.empty}
            </span>
            {inviteRowStrings.sep}
            {inviteResultDialogStrings.result.reasons[x.reason]}
          </p>
        ))}
      </div>
      <DoneButton onClick={onClose} />
    </>
  );
}

export function UnblockDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const unblock = useUnblockEmails();
  const busy = unblock.isPending;
  return (
    <AccessDialog open onClose={onClose} busy={busy} title={s.unblock.title(email)}>
      <Dialog.Description className="mt-3 text-sm leading-relaxed text-muted">
        {s.unblock.rule}
      </Dialog.Description>
      <Confirm
        error={unblock.isError ? accessFailure(unblock.error) : null}
        busy={busy}
        onCancel={onClose}
        cancel={s.unblock.cancel}
        working={s.unblock.unblocking}
        confirm={s.unblock.confirm}
        onConfirm={() => unblock.mutate([email], { onSuccess: onClose })}
      />
    </AccessDialog>
  );
}

/** The failure, if any, and «Cancelar» with the button that does it; its width does not change while it works. */
function Confirm({
  error,
  busy,
  onCancel,
  onConfirm,
  cancel,
  working,
  confirm,
}: {
  error: string | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  cancel: string;
  working: string;
  confirm: string;
}) {
  return (
    <>
      <Reserved longest={accessFailureStrings.genericFailure} className="mt-4 text-sm">
        {error !== null ? (
          <p role="alert" className="text-state-learn">
            {error}
          </p>
        ) : null}
      </Reserved>
      <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className={`${button.base} ${button.secondary}`}
        >
          {cancel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`${button.base} ${button.danger}`}
        >
          <span className="grid place-items-center">
            <span aria-hidden="true" className="invisible col-start-1 row-start-1">
              {working}
            </span>
            <span className="col-start-1 row-start-1">{busy ? working : confirm}</span>
          </span>
        </button>
      </div>
    </>
  );
}
