import { describe, expect, it } from "vitest";
import { flightOf, trialAt } from "@/lib/landing/trial";

const COUNT = 7;
const steps = Array.from({ length: 1001 }, (_, i) => trialAt(i / 1000, COUNT));

describe("the guesses that fly at the brief", () => {
  it("starts with nothing refused and ends with everything refused", () => {
    expect(steps[0]).toMatchObject({ index: 0, refused: false });
    expect(flightOf(steps[0].at, 0).flown).toBeCloseTo(0);
    expect(steps.at(-1)).toMatchObject({ index: COUNT - 1, refused: true });
  });

  it("brings up every guess in order, and each one flies before it is refused", () => {
    const told = steps.map(({ index, refused }) => `${index}${refused ? "x" : ""}`).filter((name, i, all) => name !== all[i - 1]);
    expect(told).toEqual(Array.from({ length: COUNT }, (_, i) => [`${i}`, `${i}x`]).flat());
  });

  it("refuses a guess at the moment it reaches the glass", () => {
    for (const { at, index, refused } of steps) {
      const { flown, since } = flightOf(at, index);
      expect(refused).toBe(since >= 0);
      if (since >= 0) expect(flown).toBeCloseTo(1);
      else expect(flown).toBeLessThan(1);
    }
  });
});
