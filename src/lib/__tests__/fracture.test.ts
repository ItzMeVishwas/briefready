import { describe, expect, it } from "vitest";
import { fracture } from "@/lib/three/fracture";

const area = (shape: Array<[number, number]>) =>
  Math.abs(shape.reduce((sum, [x, y], i) => sum + x * shape[(i + 1) % shape.length][1] - shape[(i + 1) % shape.length][0] * y, 0)) / 2;

describe("a pane that breaks", () => {
  it.each([[3.4, 0.9, 1.7, 0.45], [1.2, 0.5, 0.1, 0.4], [3, 1, 2.9, 0.05]])("%d by %d, struck at %d, %d, loses nothing and gains nothing", (width, height, x, y) => {
    const pieces = fracture(width, height, [x, y]);
    expect(pieces.reduce((sum, piece) => sum + area(piece), 0)).toBeCloseTo(width * height, 4);
    for (const [px, py] of pieces.flat()) {
      expect(px).toBeGreaterThanOrEqual(-1e-9);
      expect(px).toBeLessThanOrEqual(width + 1e-9);
      expect(py).toBeGreaterThanOrEqual(-1e-9);
      expect(py).toBeLessThanOrEqual(height + 1e-9);
    }
  });

  it("breaks into small pieces where it was struck and large ones far away", () => {
    const pieces = fracture(3.4, 0.9, [1.7, 0.45]).map((piece) => {
      const [x, y] = [0, 1].map((k) => piece.reduce((sum, p) => sum + p[k], 0) / piece.length);
      return { far: Math.hypot(x - 1.7, y - 0.45), area: area(piece) };
    });
    const mean = (list: typeof pieces) => list.reduce((sum, p) => sum + p.area, 0) / list.length;
    expect(mean(pieces.filter((p) => p.far < 0.25))).toBeLessThan(mean(pieces.filter((p) => p.far > 0.8)) / 2);
  });

  it("breaks the same way every time", () => {
    expect(fracture(2, 0.7, [1, 0.3])).toEqual(fracture(2, 0.7, [1, 0.3]));
  });
});
