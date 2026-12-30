/** Each guess starts this much before its number comes up, and hits the glass this much after it. */
const LEAD = 0.42;
export const LANDS = 0.2;

/** Where the reader is among the guesses that fly at the brief, from how far the section has been scrolled, 0 to 1. */
export function trialAt(progress: number, count: number) {
  /** Counts the guesses, with everything between two of them. */
  const at = progress * (count + LEAD + 0.15) - LEAD;
  const index = Math.min(count - 1, Math.max(0, Math.floor(at + LEAD + 1e-9)));
  return { at, index, refused: at - index >= LANDS };
}

/** How far a guess has flown, 0 to 1, and how long ago it hit the glass, both counted in guesses. */
export const flightOf = (at: number, guess: number) => ({
  flown: Math.min(1, Math.max(0, (at - guess + LEAD) / (LEAD + LANDS))),
  since: at - guess - LANDS,
});
