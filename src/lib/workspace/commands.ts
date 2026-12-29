export interface Searchable {
  label: string;
  keywords: string;
}

const plain = (value: string) => value.toLowerCase().replace(/-/g, "");

/** Every typed word must appear. Matches in the label come before matches in the keywords. */
export function filterCommands<T extends Searchable>(commands: T[], query: string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const hits = (value: string) => words.every((w) => plain(value).includes(w));
  const byLabel = commands.filter((c) => hits(c.label));
  const byKeyword = commands.filter((c) => !byLabel.includes(c) && hits(`${c.label} ${c.keywords}`));
  return [...byLabel, ...byKeyword];
}
