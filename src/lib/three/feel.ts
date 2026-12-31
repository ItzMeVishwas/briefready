/**
 * How the glass feels: a hit that travels through the stack, and a hand that turns it. Plain numbers, so both can be
 * tested without a picture.
 */

/**
 * How far a bar has moved up or down, `since` seconds after another bar was struck, `distance` bars away from it.
 * The struck bar gives way first, and its neighbours follow a moment later and less. It is a formula and not a
 * simulation, because the page's own scroll drives some hits, and those have to run backwards as well.
 */
export function ripple(since: number, distance: number): number {
  const at = since - distance * 0.05;
  return at <= 0 ? 0 : -0.075 * 0.6 ** distance * Math.sin(at * 17) * Math.exp(-at * 4.6);
}

/** Seconds between two bars when light runs up through a stack that closes. */
export const WAVE = 0.07;

/** The furthest the glass turns either way, in radians. Beyond it one would look at its back. */
export const FURTHEST = 0.85;
/** Radians for the first pixel a hand moves. Every further one turns it a little less. */
const PER_PIXEL = 0.0032;

const resist = (pixels: number) => (FURTHEST * pixels * PER_PIXEL) / (FURTHEST + Math.abs(pixels) * PER_PIXEL);
const pulledBy = (turn: number) => (FURTHEST * turn) / (PER_PIXEL * Math.max(0.02, FURTHEST - Math.abs(turn)));

export interface Hold {
  /** How far it is turned now, in radians. */
  readonly turn: number;
  /** How much the stack lags behind its own movement, from -1 to 1. */
  readonly lean: number;
  readonly held: boolean;
  /** A hand takes hold of it at a place across the page, in pixels. */
  take: (x: number) => void;
  move: (x: number) => void;
  release: () => void;
  /** Moves on by some seconds, and says whether anything is still moving. */
  step: (seconds: number) => boolean;
}

/** Glass on a pivot. It follows a hand closely, keeps its speed when it is let go, and swings back to its place. */
export function createHold(): Hold {
  let turn = 0;
  let speed = 0;
  let lean = 0;
  let held = false;
  let from = 0;
  let target = 0;
  return {
    get turn() { return turn; },
    get lean() { return lean; },
    get held() { return held; },
    take(x) {
      held = true;
      // It may still be swinging. The hand takes it where it is now.
      from = x - pulledBy(turn);
      target = turn;
      speed = 0;
    },
    move(x) {
      if (held) target = resist(x - from);
    },
    release() {
      held = false;
      target = 0;
    },
    step(seconds) {
      const parts = Math.max(1, Math.ceil(seconds * 120));
      const dt = seconds / parts;
      // In a hand it stops without swinging. On its own it passes its place once.
      const [pull, drag] = held ? [170, 26] : [34, 5.6];
      for (let i = 0; i < parts; i++) {
        speed += ((target - turn) * pull - speed * drag) * dt;
        turn += speed * dt;
        if (Math.abs(turn) > FURTHEST) {
          turn = Math.sign(turn) * FURTHEST;
          speed = 0;
        }
        lean += (Math.min(1, Math.max(-1, -speed * 0.3)) - lean) * (1 - Math.exp(-dt / 0.09));
      }
      if (Math.abs(target - turn) > 0.0008 || Math.abs(speed) > 0.004 || Math.abs(lean) > 0.002) return true;
      turn = target;
      speed = lean = 0;
      return false;
    },
  };
}

export interface Sway {
  /** How much the stack feels the scroll, from -1 to 1. Above 0 the page is scrolled down. */
  readonly now: number;
  /** The page has moved by so many window heights in so many seconds. Says whether anything is still moving. */
  step: (moved: number, seconds: number) => boolean;
}

/** How far a bar moves up or down with the scroll, counted from the top. Scrolled down, the bars come apart from the lowest one up. Scrolled up, they press together, and there is less room for that. */
export const spread = (sway: number, bar: number, bars = 7): number => (bars - 1 - bar) * sway * (sway > 0 ? 0.085 : 0.016);

/** A stack that stands on a page that moves. It gives way to the speed, and swings to rest once the page stands still. */
export function createSway(): Sway {
  let now = 0;
  let speed = 0;
  return {
    get now() { return now; },
    step(moved, seconds) {
      if (seconds <= 0) return now !== 0;
      const target = Math.tanh((moved / seconds) * 0.32);
      const parts = Math.max(1, Math.ceil(seconds * 120));
      const dt = seconds / parts;
      for (let i = 0; i < parts; i++) {
        speed += ((target - now) * 95 - speed * 11) * dt;
        now = Math.min(1, Math.max(-1, now + speed * dt));
      }
      if (moved !== 0 || Math.abs(now) > 0.0015 || Math.abs(speed) > 0.01) return true;
      now = speed = 0;
      return false;
    },
  };
}
