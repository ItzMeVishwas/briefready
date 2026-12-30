import { describe, expect, it } from "vitest";
import { boxesOf, linesOf, sweep, type Glyph } from "../landing/sweep";

/** Ten letters a line, each 10 wide and 20 high. */
const glyphs = (count: number): Glyph[] =>
  Array.from({ length: count }, (_, i) => ({ left: (i % 10) * 10, right: (i % 10) * 10 + 10, top: Math.floor(i / 10) * 30, bottom: Math.floor(i / 10) * 30 + 20 }));

describe("the way a claim takes over the message", () => {
  it("finds the lines the message was broken into", () => {
    expect(linesOf(glyphs(25))).toEqual([
      { left: 0, right: 100, top: 0, bottom: 20 },
      { left: 0, right: 100, top: 30, bottom: 50 },
      { left: 0, right: 50, top: 60, bottom: 80 },
    ]);
  });

  it("covers words that run over a line end with one box for each line", () => {
    expect(boxesOf(glyphs(25), [7, 13])).toEqual([
      { from: 7, to: 10, left: 70, right: 100, top: 0, bottom: 20 },
      { from: 10, to: 13, left: 0, right: 30, top: 30, bottom: 50 },
    ]);
  });

  it("gives a space at a line end, which has no width, no box of its own", () => {
    const row = glyphs(12);
    row[10] = { left: 100, right: 100, top: 0, bottom: 20 };
    expect(boxesOf(row, [8, 12]).map(({ from, to }) => [from, to])).toEqual([[8, 11], [11, 12]]);
    expect(boxesOf(row, [10, 11])).toEqual([]);
  });

  it("reads every line up to the match, and stops on it", () => {
    const path = sweep(linesOf(glyphs(30)), { left: 40, top: 30 }, 20);
    expect(path.points).toEqual([[0, 0], [80, 0], [0, 30], [40, 30]]);
    expect(path.times[0]).toBe(0);
    expect(path.times.at(-1)).toBe(1);
    expect([...path.times]).toEqual([...path.times].sort((a, b) => a - b));
  });

  it("reads the whole message when there is no match", () => {
    expect(sweep(linesOf(glyphs(25)), null, 20).points).toEqual([[0, 0], [80, 0], [0, 30], [80, 30], [0, 60], [30, 60]]);
  });

  it("never runs past the left edge when the claim is wider than a line", () => {
    expect(sweep(linesOf(glyphs(15)), null, 400).points.every(([x]) => x === 0)).toBe(true);
  });

  it("takes longer for more lines, but never long enough to wait for", () => {
    const seconds = (count: number) => sweep(linesOf(glyphs(count)), null, 20).seconds;
    expect(seconds(10)).toBeLessThan(seconds(30));
    expect(seconds(200)).toBeLessThanOrEqual(1.6);
  });
});
