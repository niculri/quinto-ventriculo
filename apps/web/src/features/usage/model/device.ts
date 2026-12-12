// The kind of device of a usage event, from the screen's short side and the pointer: never the user agent.
import type { Device } from '@qv/schema/constants';

/** A screen narrower than this, used with the finger, is a phone's. */
const PHONE_MAX_PX = 600;

export function deviceOf(screen: { shortSide: number; coarsePointer: boolean }): Device {
  if (!screen.coarsePointer) return 'computer';
  return screen.shortSide < PHONE_MAX_PX ? 'phone' : 'tablet';
}
