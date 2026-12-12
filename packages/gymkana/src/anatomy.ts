// The anatomical words the writing mode knows besides the gymkana's: none of them is a slip of another.
import { ANATOMY_WORDS } from './anatomyWords';

/** Each word and the entry it belongs to: words of one entry («lacrimal=lagrimal») are one word spelled two ways. */
const entries = new Map(
  ANATOMY_WORDS.trim()
    .split(/\s+/)
    .flatMap((entry) => entry.split('=').map((w) => [w, entry] as const)),
);

/** Whether `x` is an anatomical word and not `y` written another way («maxilar» is not «axilar»). */
export const anotherAnatomyWord = (x: string, y: string) => {
  const entry = entries.get(x);
  return entry !== undefined && entry !== entries.get(y);
};
