/** Where words go in a bar of glass. Plain numbers in units of the scene, so it can be tested without a picture. */

/** The smallest the words get, as a part of their full size, before they are allowed to run on. */
const SMALLEST = 0.5;
const SMALLEST_CLAIM = 0.6;

/** The phrases that hang in one bar, one after the other. If they need more room than there is, all of them shrink alike. */
export function openRow(widths: number[], { from, to, gap }: { from: number; to: number; gap: number }): { at: number[]; fit: number } {
  if (widths.length === 0) return { at: [], fit: 1 };
  const words = widths.reduce((sum, width) => sum + width, 0);
  const fit = Math.min(1, Math.max(SMALLEST, (to - from - gap * (widths.length - 1)) / words));
  let x = from;
  const at = widths.map((width) => {
    const here = x;
    x += width * fit + gap;
    return here;
  });
  return { at, fit };
}

/** A claim lands where the words of a bar begin, so the name of the bar stays readable. A long one is drawn smaller, and only then moves up to the name. */
export function claimPlace(width: number, { from, to, name }: { from: number; to: number; name: number }): { x: number; fit: number } {
  const fit = Math.min(1, Math.max(SMALLEST_CLAIM, (to - from) / width));
  return { x: Math.max(name, Math.min(from, to - width * fit)), fit };
}
