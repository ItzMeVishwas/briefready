const LABEL = /\[NAME_(\d+)\]/g;
const STAND_IN = /xname([a-j]+)xx/gi;
const LETTERS = "abcdefghij";

const readable = (text: string) => text.replace(LABEL, (_, n: string) => `Xname${[...n].map((digit) => LETTERS[+digit]).join("")}xx`);
const labelled = (text: string) => text.replace(STAND_IN, (_, n: string) => `[NAME_${[...n.toLowerCase()].map((letter) => LETTERS.indexOf(letter)).join("")}]`);

/**
 * The rules know a person by a word with a capital letter, and "[NAME_1] signs off" has none. So they read a name of
 * the same length in its place, which leaves every position as it was, and the label comes back in what they found.
 * `read` gets the readable message and a way to make its own quotes readable. What it returns has to be plain data.
 */
export function withReadableNames<T>(text: string, read: (text: string, readable: (quote: string) => string) => T): T {
  if (text.search(LABEL) < 0 || text.search(STAND_IN) >= 0) return read(text, (quote) => quote);
  return JSON.parse(labelled(JSON.stringify(read(readable(text), readable)))) as T;
}
