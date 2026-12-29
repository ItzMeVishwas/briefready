const GLYPHS = "#%&*+=<>/\\{}?$01";

/**
 * One frame of the change from a value to its token, or back. Settles from the left.
 * Fixed glyphs, not random ones, keep it repeatable and safe to prerender.
 */
export function scrambleFrame(from: string, to: string, progress: number): string {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const length = Math.round(from.length + (to.length - from.length) * progress);
  const settled = Math.floor(to.length * progress);
  const step = Math.floor(progress * 12);
  const noise = Array.from({ length: Math.max(0, length - settled) }, (_, i) => GLYPHS[(i * 7 + step * 5) % GLYPHS.length]);
  return to.slice(0, settled) + noise.join("");
}
