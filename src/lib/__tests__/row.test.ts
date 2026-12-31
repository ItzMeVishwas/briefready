import { describe, expect, it } from "vitest";
import { claimPlace, openRow } from "@/lib/three/row";

describe("the vague phrases that hang in one bar", () => {
  const end = (row: ReturnType<typeof openRow>, widths: number[]) => row.at.at(-1)! + widths.at(-1)! * row.fit;

  it("stand at their full size, one after the other, while there is room", () => {
    const row = openRow([1, 1], { from: 0, to: 4, gap: 0.1 });
    expect(row.fit).toBe(1);
    expect(row.at).toEqual([0, 1.1]);
  });

  it("shrink together, so that one is not large and the next one small", () => {
    const widths = [1.2, 3];
    const row = openRow(widths, { from: 0, to: 3.2, gap: 0.1 });
    expect(row.fit).toBeLessThan(1);
    expect(end(row, widths)).toBeCloseTo(3.2, 5);
    expect(row.at[1]).toBeCloseTo(1.2 * row.fit + 0.1, 5);
  });

  it("never shrink until nobody can read them", () => {
    expect(openRow([9], { from: 0, to: 1, gap: 0.1 }).fit).toBe(0.5);
  });

  it("has nothing to place in an empty bar", () => {
    expect(openRow([], { from: 0, to: 1, gap: 0.1 })).toEqual({ at: [], fit: 1 });
  });
});

describe("where a made-up claim hits a bar", () => {
  const room = { from: -1, to: 3, name: -1.2 };

  it("is at the start of the line, beside the name of the bar", () => {
    expect(claimPlace(2, room)).toEqual({ x: -1, fit: 1 });
  });

  it("never covers the name, however long the claim is", () => {
    for (let width = 0.5; width < 12; width += 0.25) {
      const { x, fit } = claimPlace(width, room);
      expect(x).toBeGreaterThanOrEqual(room.name);
      expect(fit).toBeGreaterThanOrEqual(0.6);
      expect(fit).toBeLessThanOrEqual(1);
    }
  });

  it("gets smaller before it reaches beyond the end of the bar", () => {
    const { x, fit } = claimPlace(5, room);
    expect(x + 5 * fit).toBeCloseTo(3, 5);
  });
});
