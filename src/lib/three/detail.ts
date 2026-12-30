/** Slower than about 30 frames a second. */
const SLOW = 34;
/** So slow that waiting for a fair sample would take seconds. */
const STUCK = 70;
const FAST = 22;
const SAMPLE = 45;
/** The least detail the glass may be drawn at, as a part of the screen's own sharpness. */
export const LEAST = 0.5;

export interface Detail {
  /** 1 is as sharp as the screen. */
  readonly now: number;
  /** Takes the milliseconds one frame needed while the scene was moving. */
  took: (gap: number) => void;
}

/**
 * On a weak graphics card the glass gives up detail to keep moving. Only the glass: the words on it are drawn apart,
 * and stay as sharp as the screen. A page is also slow while it loads, so lost detail is won back once, and only once,
 * or a card that is just too weak would swing between sharp and smooth forever.
 */
export function createDetail(): Detail {
  let now = 1;
  let frames = 0;
  let slow = 0;
  let stuck = 0;
  let fast = 0;
  let retried = false;
  const change = (next: number) => {
    now = next;
    frames = slow = stuck = fast = 0;
  };
  return {
    get now() {
      return now;
    },
    took(gap) {
      frames++;
      if (gap > SLOW) slow++;
      stuck = gap > STUCK ? stuck + 1 : 0;
      fast = gap < FAST ? fast + 1 : 0;
      if (stuck >= 8) return change(Math.max(LEAST, now * 0.6));
      if (now < 1 && !retried && fast >= 150) {
        retried = true;
        return change(1);
      }
      if (frames < SAMPLE) return;
      if (slow > SAMPLE / 2) change(Math.max(LEAST, now * 0.7));
      else frames = slow = 0;
    },
  };
}
