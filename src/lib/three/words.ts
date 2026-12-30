/** A line that is too long for its place loses its last words, and says so. The first word always stays. */
export function shorten(text: string, fits: (part: string) => boolean): string {
  if (fits(text)) return text;
  const words = text.split(" ");
  for (let count = words.length - 1; count > 1; count--) {
    const part = `${words.slice(0, count).join(" ").replace(/[\s;,.:]+$/, "")}\u2026`;
    if (fits(part)) return part;
  }
  return words.length > 1 ? `${words[0].replace(/[;,.:]+$/, "")}\u2026` : text;
}

/**
 * How far into a line a part of it starts, measured back from where the part ends. A line begins with a capital the part
 * may not have, and that is wider: measured from the front, every letter after it would stand a little beside itself.
 */
export function partStart(line: string, part: string, width: (part: string) => number): number | null {
  const at = line.toLowerCase().indexOf(part.toLowerCase());
  return at < 0 ? null : width(line.slice(0, at + part.length)) - width(part);
}

/** Breaks a line into two rows of about the same width. One row if it has no space to break at. */
export function inTwo(text: string, width: (part: string) => number): string[] {
  let best: string[] = [text];
  let widest = Infinity;
  for (let at = text.indexOf(" "); at > 0; at = text.indexOf(" ", at + 1)) {
    const rows = [text.slice(0, at), text.slice(at + 1)];
    const wide = Math.max(...rows.map(width));
    if (wide < widest) [best, widest] = [rows, wide];
  }
  return best;
}
