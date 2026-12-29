export interface Point {
  x: number;
  y: number;
}

const round = (n: number) => Math.round(n * 10) / 10;

/** An S-curve that leaves the quote and meets the item level, however close they are. */
export function tetherPath(from: Point, to: Point): string {
  const bend = Math.max(24, (to.x - from.x) / 2);
  const points = [from.x + bend, from.y, to.x - bend, to.y, to.x, to.y].map(round);
  return `M${round(from.x)} ${round(from.y)}C${points[0]} ${points[1]} ${points[2]} ${points[3]} ${points[4]} ${points[5]}`;
}

/** Where a tether end sits: the element's middle, or the pane edge nearest to it once it scrolls away. */
export function anchorY(
  element: { top: number; bottom: number },
  pane: { top: number; bottom: number },
): { y: number; visible: boolean } {
  const middle = (element.top + element.bottom) / 2;
  const y = Math.min(pane.bottom, Math.max(pane.top, middle));
  return { y, visible: y === middle };
}
