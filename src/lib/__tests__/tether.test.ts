import { describe, expect, it } from "vitest";
import { anchorY, tetherPath } from "@/lib/workspace/tether";

describe("tetherPath", () => {
  it("runs from the quote to the item with level ends", () => {
    expect(tetherPath({ x: 100, y: 50 }, { x: 300, y: 250 })).toBe("M100 50C200 50 200 250 300 250");
  });
  it("rounds to a tenth of a pixel", () => {
    expect(tetherPath({ x: 0.123, y: 1 }, { x: 10.05, y: 2.26 })).toMatch(/^M0\.1 1C/);
  });
  it("keeps a visible curve when the ends are close together", () => {
    const [, bend] = tetherPath({ x: 100, y: 0 }, { x: 110, y: 200 }).match(/C(\S+)/)!;
    expect(Number(bend)).toBeGreaterThanOrEqual(124);
  });
});

describe("anchorY", () => {
  const pane = { top: 100, bottom: 500 };
  it("uses the middle of a visible element", () => {
    expect(anchorY({ top: 200, bottom: 220 }, pane)).toEqual({ y: 210, visible: true });
  });
  it("stops at the pane edge when the element is scrolled away", () => {
    expect(anchorY({ top: 20, bottom: 40 }, pane)).toEqual({ y: 100, visible: false });
    expect(anchorY({ top: 700, bottom: 720 }, pane)).toEqual({ y: 500, visible: false });
  });
});
