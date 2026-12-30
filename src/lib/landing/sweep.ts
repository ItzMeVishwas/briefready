/** Where one character of the message stands. */
export interface Glyph {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** A run of characters on one line. */
export interface Box extends Glyph {
  from: number;
  to: number;
}

/** The line breaks are the browser's, so they are read back from where the letters ended up. */
const runs = (glyphs: Glyph[], [from, to]: readonly [number, number]): Box[] => {
  const out: Box[] = [];
  for (let i = from; i < to; i++) {
    const { left, right, top, bottom } = glyphs[i];
    const last = out.at(-1);
    // Half a line apart is another line. A letter in another font may stand a little higher or lower.
    if (last && Math.abs(top - last.top) < (bottom - top) / 2) {
      last.to = i + 1;
      last.right = Math.max(last.right, right);
    } else out.push({ from: i, to: i + 1, left, right, top, bottom });
  }
  return out;
};

export const linesOf = (glyphs: Glyph[]): Glyph[] =>
  runs(glyphs, [0, glyphs.length]).map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));

/** One box for each line the words are on. */
export const boxesOf = (glyphs: Glyph[], span: readonly [number, number]): Box[] =>
  runs(glyphs, span).filter(({ left, right }) => right > left);

/** Reads line after line from the start, and stops where the words are. Without a match it reads to the end. */
export function sweep(lines: Glyph[], match: { left: number; top: number } | null, width: number) {
  const points: Array<[number, number]> = [];
  for (const line of lines) {
    points.push([line.left, line.top]);
    const here = match && Math.abs(match.top - line.top) < (line.bottom - line.top) / 2;
    points.push([here ? match.left : Math.max(line.left, line.right - width), line.top]);
    if (here) break;
  }
  // Going back to the start of a line takes a fixed, short time, like a carriage return.
  const back = 60;
  const costs = points.map(([x], i) => (i === 0 ? 0 : i % 2 ? Math.max(40, Math.abs(x - points[i - 1][0])) : back));
  const total = costs.reduce((sum, cost) => sum + cost, 0) || 1;
  let gone = 0;
  const times = costs.map((cost) => (gone += cost) / total);
  times[times.length - 1] = 1;
  return { points, times, seconds: Math.min(1.6, 0.25 + 0.32 * (points.length / 2)) };
}
