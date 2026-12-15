// «Mi avance» of the curriculum: on unless turned off in this browser.
import { useState } from 'react';
import { storageKeys } from '../../../shared/lib/storage';

const OFF_KEY = storageKeys.curriculumProgressOff;

export function useShowProgress() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(OFF_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const update = (next: boolean) => {
    setOn(next);
    try {
      if (next) localStorage.removeItem(OFF_KEY);
      else localStorage.setItem(OFF_KEY, '1');
    } catch {
      // blocked storage: for this visit
    }
  };
  return [on, update] as const;
}
