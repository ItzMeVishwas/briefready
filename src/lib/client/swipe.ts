/** How far a card has to be pulled to count, as a part of its width, and how fast a flick has to be in pixels a second. */
const FAR = 0.33;
const FAST = 420;
/** Less than this is a finger that slipped while it pressed something. */
const SLIP = 14;

/**
 * Where a swipe leads: 1 is the next card, -1 the one before, and 0 stays. A flick counts even when it is short. A
 * finger that turns back before it lets go has changed its mind, however far it went.
 */
export function swiped({ offset, velocity, width }: { offset: number; velocity: number; width: number }): -1 | 0 | 1 {
  if (Math.abs(offset) < SLIP) return 0;
  const flick = Math.abs(velocity) > FAST;
  if (flick && Math.sign(velocity) !== Math.sign(offset)) return 0;
  if (!flick && Math.abs(offset) < width * FAR) return 0;
  return offset < 0 ? 1 : -1;
}

/** How far something follows when it is pulled past its end, in pixels. It gives a little, then holds. */
const GIVE = 28;
export const pull = (past: number) => Math.sign(past) * GIVE * (1 - 1 / ((Math.abs(past) * 0.55) / GIVE + 1));
