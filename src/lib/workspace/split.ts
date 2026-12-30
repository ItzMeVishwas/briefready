/** How much of the workspace the client's message takes, in percent. */
export const SPLIT = { min: 28, max: 58, start: 40, step: 2 } as const;

const clamp = (percent: number) => Math.min(SPLIT.max, Math.max(SPLIT.min, Math.round(percent * 10) / 10));

export const splitAt = (x: number, { left, width }: { left: number; width: number }) => clamp(((x - left) / width) * 100);

/** Where the divider goes for a key, or null when the key is not one of its own. */
export function splitAfterKey(split: number, key: string): number | null {
  if (key === "ArrowLeft") return clamp(split - SPLIT.step);
  if (key === "ArrowRight") return clamp(split + SPLIT.step);
  if (key === "Home") return SPLIT.min;
  if (key === "End") return SPLIT.max;
  return null;
}
