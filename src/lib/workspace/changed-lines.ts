export interface Line {
  id: string;
  text: string;
}

/** The lines that read differently from what the reader last saw. People miss a change that happens out of their sight. */
export function changedLines(before: Line[], now: Line[]): string[] {
  const seen = new Map(before.map(({ id, text }) => [id, text]));
  return now.filter(({ id, text }) => seen.get(id) !== text).map(({ id }) => id);
}
