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
