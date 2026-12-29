const TALL = /[A-Z0-9bdfhklt'"\u201c\u201d$?!]/;

/** One tick for each character, as an SVG path. Spaces are short, capitals and tall letters are long. */
export function rulerPath(text: string, height: number): string {
  return Array.from(text, (char, i) => {
    const size = /\s/.test(char) ? 0.18 : TALL.test(char) ? 1 : 0.6;
    return `M${i + 0.5} ${height}v${-Math.round(height * size * 10) / 10}`;
  }).join("");
}
