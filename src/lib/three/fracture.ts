type Point = [number, number];

/** A fixed scatter, so a pane breaks the same way every time. */
export const chance = (i: number) => {
  const n = Math.sin(i * 91.7 + 47.3) * 43758.5453;
  return n - Math.floor(n);
};

const SPOKES = 13;
/** How far from the blow the cracks between the spokes run. The last one is past every corner. */
const RINGS = [0, 0.13, 0.34, 0.7, 1.25, 2.1];

/** Cuts away the part of a shape on the far side of a line. `inside` is how far a point is on the near side. */
function clip(shape: Point[], inside: (p: Point) => number): Point[] {
  return shape.flatMap((at, i) => {
    const before = shape[(i + shape.length - 1) % shape.length];
    const [a, b] = [inside(before), inside(at)];
    const cross: Point[] = (a < 0) === (b < 0) ? [] : [[before[0] + ((at[0] - before[0]) * a) / (a - b), before[1] + ((at[1] - before[1]) * a) / (a - b)]];
    return b < 0 ? cross : [...cross, at];
  });
}

/** Breaks a pane the way glass breaks: cracks run out from where it was struck, and others join them in rings. */
export function fracture(width: number, height: number, [hitX, hitY]: Point): Point[][] {
  const angles = Array.from({ length: SPOKES }, (_, k) => ((k + (chance(k) - 0.5) * 0.55) / SPOKES) * Math.PI * 2);
  const corner = (k: number, ring: number): Point => {
    const spoke = k % SPOKES;
    const far = ring === RINGS.length ? (width + height) * 2 : RINGS[ring] * (1 + (chance(spoke * 7 + ring * 31 + 5) - 0.5) * 0.36);
    return [hitX + Math.cos(angles[spoke]) * far, hitY + Math.sin(angles[spoke]) * far];
  };
  const pieces: Point[][] = [];
  for (let ring = 0; ring < RINGS.length; ring++) {
    for (let k = 0; k < SPOKES; k++) {
      const whole: Point[] = ring === 0 ? [corner(k, 0), corner(k, 1), corner(k + 1, 1)] : [corner(k, ring), corner(k, ring + 1), corner(k + 1, ring + 1), corner(k + 1, ring)];
      const piece = [(p: Point) => p[0], (p: Point) => width - p[0], (p: Point) => p[1], (p: Point) => height - p[1]].reduce(clip, whole);
      if (piece.length > 2) pieces.push(piece);
    }
  }
  return pieces;
}
