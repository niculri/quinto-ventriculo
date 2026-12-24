// The dialogs and the field to name, rename and remove a deck options preset.
import { useId, useState } from 'react';
import type { SyntheticEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, Pencil, X } from 'lucide-react';
import { button, card } from '../../../../shared/ui/styles';
import { DimBackdrop } from '../../../../shared/ui/Dialog';
import { presetDialogsStrings as n } from './strings/PresetDialogs.strings';

const frame =
  'fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface p-5 shadow-soft';
const field =
  'w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand';

/** What is wrong with a name, or null. */
export type NameCheck = (name: string) => string | null;

export function PresetNameDialog({
  title,
  initial,
  check,
  onCancel,
  onSubmit,
}: {
  title: string;
  initial: string;
  check: NameCheck;
  onCancel: () => void;
  onSubmit: (name: string) => void;
}) {
  const id = useId();
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    const clean = name.trim();
    const wrong = check(clean);
    if (wrong) setProblem(wrong);
    else onSubmit(clean);
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onCancel()}>
      <Dialog.Portal>
        <DimBackdrop />
        <Dialog.Content className={frame} aria-describedby={undefined}>
          <Dialog.Title className="font-semibold">{title}</Dialog.Title>
          <form onSubmit={submit} className="mt-3">
            <label htmlFor={id} className="text-sm font-medium">
              {n.names.field}
            </label>
            <input
              id={id}
              value={name}
              autoFocus
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                setName(e.target.value);
                setProblem(null);
              }}
              maxLength={80}
              className={`${field} mt-1`}
            />
            <p role="alert" className="mt-1 min-h-5 text-xs text-state-learn">
              {problem}
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className={`${button.base} ${button.secondary}`}
              >
                {n.names.cancel}
              </button>
              <button type="submit" className={`${button.base} ${button.primary}`}>
                {n.names.create}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function RemovePresetDialog({
  name,
  users,
  onCancel,
  onConfirm,
}: {
  name: string;
  users: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onCancel()}>
      <Dialog.Portal>
        <DimBackdrop />
        <Dialog.Content className={frame}>
          <Dialog.Title className="font-semibold">{n.names.removeTitle(name)}</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">
            {n.names.removeUsers(users)}
          </Dialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className={`${button.base} ${button.secondary}`}
            >
              {n.names.cancel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`${button.base} ${button.primary}`}
            >
              {n.names.remove}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const ICON_BUTTON = `${button.base} ${button.secondary} flex-none px-2.5`;

/** The caller gives it a `key` per configuration, so that changing to another one starts over. */
export function PresetNameField({
  name,
  editable,
  check,
  onRename,
}: {
  name: string;
  editable: boolean;
  check: NameCheck;
  onRename: (name: string) => void;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);
  const [problem, setProblem] = useState<string | null>(null);
  const cancel = () => {
    setEditing(false);
    setText(name);
    setProblem(null);
  };
  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    const clean = text.trim();
    const wrong = clean === name ? null : check(clean);
    if (wrong) setProblem(wrong);
    else if (clean === name) cancel();
    else {
      setEditing(false);
      setProblem(null);
      onRename(clean);
    }
  };
  return (
    <form onSubmit={submit} className={`${card} mt-3 px-4 py-3 sm:px-6`}>
      <div className="flex items-center gap-2 text-sm">
        <label htmlFor={id} className="flex-none font-medium">
          {n.names.field}
        </label>
        <input
          id={id}
          value={text}
          readOnly={!editing}
          autoFocus={editing}
          maxLength={80}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && editing) cancel();
          }}
          className={`min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm outline-none ${
            editing
              ? 'border-border bg-surface focus:border-brand'
              : 'border-transparent bg-surface-2 text-muted'
          }`}
        />
        {editing ? (
          <>
            <button type="submit" aria-label={n.names.saveName} className={ICON_BUTTON}>
              <Check className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={n.names.cancel}
              onClick={cancel}
              className={ICON_BUTTON}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </>
        ) : (
          <button
            type="button"
            aria-label={n.names.edit}
            title={n.names.editTitle(editable)}
            disabled={!editable}
            onClick={() => setEditing(true)}
            className={`${ICON_BUTTON} disabled:cursor-default disabled:opacity-50`}
          >
            <Pencil className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <p role="alert" className={`mt-1 text-meta ${problem ? 'text-state-learn' : 'text-muted'}`}>
        {problem ?? n.names.help(editable)}
      </p>
    </form>
  );
}
