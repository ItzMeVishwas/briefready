/** Everything here is in window pixels, as `getBoundingClientRect` gives them. */
export interface Size {
  width: number;
  height: number;
}
export interface Place {
  left: number;
  top: number;
}
export type Box = Place & Size;

/** The room kept between the card and the part it is about, and between the card and the edge of the window. */
export const CARD_GAP = 20;
export const EDGE = 12;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * Beside the lit part where there is room, else under or over it, so the card never hides what it talks about. On a
 * window too narrow for that it lies along the bottom, or along the top when the lit part is down there.
 */
export function placeCard(target: Box | null, card: Size, view: Size): Place {
  const maxLeft = view.width - EDGE - card.width;
  const maxTop = view.height - EDGE - card.height;
  if (!target) return { left: Math.max(EDGE, (view.width - card.width) / 2), top: Math.max(EDGE, maxTop) };

  const right = target.left + target.width;
  const bottom = target.top + target.height;
  const narrow = view.width < card.width * 2;
  if (!narrow) {
    const top = clamp(target.top + target.height / 2 - card.height / 2, EDGE, maxTop);
    if (right + CARD_GAP <= maxLeft) return { left: right + CARD_GAP, top };
    if (target.left - CARD_GAP - card.width >= EDGE) return { left: target.left - CARD_GAP - card.width, top };
    const left = clamp(target.left + target.width / 2 - card.width / 2, EDGE, maxLeft);
    if (bottom + CARD_GAP <= maxTop) return { left, top: bottom + CARD_GAP };
    if (target.top - CARD_GAP - card.height >= EDGE) return { left, top: target.top - CARD_GAP - card.height };
    return { left: maxLeft, top: maxTop };
  }
  const roomBelow = view.height - bottom;
  return { left: EDGE, top: roomBelow < card.height + EDGE && target.top >= card.height + EDGE ? EDGE : Math.max(EDGE, maxTop) };
}

/** One frame around several parts. */
export function unite(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((b) => b.left));
  const top = Math.min(...boxes.map((b) => b.top));
  return {
    left,
    top,
    width: Math.max(...boxes.map((b) => b.left + b.width)) - left,
    height: Math.max(...boxes.map((b) => b.top + b.height)) - top,
  };
}

const mix = (from: number, to: number, at: number) => from + (to - from) * at;
export const mixBox = (from: Box, to: Box, at: number): Box => ({
  left: mix(from.left, to.left, at),
  top: mix(from.top, to.top, at),
  width: mix(from.width, to.width, at),
  height: mix(from.height, to.height, at),
});

/** Whether a part can be seen where it is. One taller than the window counts as seen once its top is. */
export function inView({ top, height }: Box, view: Size): boolean {
  return top >= 0 && (top + height <= view.height || (height > view.height * 0.6 && top < view.height * 0.4));
}
