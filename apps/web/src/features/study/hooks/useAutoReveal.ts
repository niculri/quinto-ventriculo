// Persists the optional auto-reveal countdown (seconds) for Anki and gymkana study sessions (D9).
import { useState } from 'react';

const KEY = 'qv:auto-reveal-seconds';
export const AUTO_REVEAL_OPTIONS = [0, 10, 15, 20, 30, 45, 60] as const;
export type AutoRevealSeconds = (typeof AUTO_REVEAL_OPTIONS)[number];

function readStored(): AutoRevealSeconds {
  try {
    const raw = Number(localStorage.getItem(KEY));
    if (AUTO_REVEAL_OPTIONS.includes(raw as AutoRevealSeconds)) {
      return raw as AutoRevealSeconds;
    }
  } catch {
    // storage unavailable
  }
  return 0;
}

export function useAutoReveal() {
  const [value, setValue] = useState<AutoRevealSeconds>(readStored);
  const setSeconds = (next: AutoRevealSeconds) => {
    setValue(next);
    try {
      if (next === 0) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, String(next));
    } catch {
      // storage unavailable
    }
  };
  return { seconds: value, setSeconds };
}
