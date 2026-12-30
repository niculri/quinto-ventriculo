// Anki's shortcuts on the study screen: space or Enter shows the answer and answers «Bien», the numbers answer, and
// Ctrl+Z, Ctrl+Y (or Ctrl+Shift+Z), Ctrl+1–7 and - = @ ! undo, redo, flag, bury and suspend; F toggles fullscreen.
import { useEffect, useEffectEvent } from 'react';
import type { Rating } from '@qv/srs';
import type { HideAction } from '@qv/study';
import type { StudyActions } from './useStudySession';
import { keyOrigin, pressesControl, typedInto } from './keyOrigin';

const HIDE_KEYS: Record<string, HideAction> = {
  '-': 'bury_card',
  '=': 'bury_note',
  '@': 'suspend_card',
  '!': 'suspend_note',
};

const SIMPLE_HIDE_KEYS: Record<string, HideAction> = { '-': 'bury_card', '@': 'suspend_card' };

// Undo, redo, a flag, or burying and suspending: whether the key was one of them.
function command(e: KeyboardEvent, act: StudyActions, full: boolean): boolean {
  const mod = e.ctrlKey || e.metaKey;
  const hideKeys = full ? HIDE_KEYS : SIMPLE_HIDE_KEYS;
  const lower = e.key.toLowerCase();
  if (mod && lower === 'z') {
    e.preventDefault();
    if (e.shiftKey) act.redo();
    else act.undo();
  } else if (mod && lower === 'y') {
    e.preventDefault();
    act.redo();
  } else if (mod && /^[1-7]$/.test(e.key) && full) {
    e.preventDefault();
    act.flag(Number(e.key));
  } else if (Object.hasOwn(hideKeys, e.key) && !e.metaKey && (!e.ctrlKey || e.altKey)) {
    // By the character: on Spanish keyboards «@» is Alt+2 (Mac) or AltGr (Ctrl+Alt on Windows). Ctrl
    // alone is left to the browser (Ctrl+- and Ctrl+= are its zoom).
    act.hide(hideKeys[e.key]!);
  } else {
    return false;
  }
  return true;
}

function answer(
  e: KeyboardEvent,
  act: StudyActions,
  revealed: boolean,
  reveals: boolean,
  fourButtons: boolean,
) {
  if (reveals) {
    e.preventDefault();
    if (!revealed) act.reveal();
    else act.answer(3);
  } else if (fourButtons && /^[1-4]$/.test(e.key) && revealed) {
    e.preventDefault();
    act.answer(Number(e.key) as Rating);
  } else if (!fourButtons && /^[12]$/.test(e.key) && revealed) {
    e.preventDefault();
    act.answer(e.key === '1' ? 1 : 3);
  }
}

export function useStudyShortcuts(
  act: StudyActions,
  revealed: boolean,
  full: boolean,
  fourButtons: boolean,
  onToggleFullscreen?: () => void,
) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const origin = keyOrigin(e);
    if (typedInto(origin)) return;
    const mod = e.ctrlKey || e.metaKey;
    const reveals =
      (e.key === ' ' || e.key === 'Enter') && !pressesControl(origin) && !mod && !e.altKey;
    // A key held down repeats: it must not answer, bury or undo card after card.
    if (e.repeat) {
      if (reveals) e.preventDefault();
      return;
    }
    if (command(e, act, full) || mod || e.altKey) return;
    if (e.key.toLowerCase() === 'f' && onToggleFullscreen) {
      e.preventDefault();
      onToggleFullscreen();
      return;
    }
    answer(e, act, revealed, reveals, fourButtons);
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
