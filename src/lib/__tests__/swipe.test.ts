import { describe, expect, it } from "vitest";
import { pull, swiped } from "@/lib/client/swipe";

describe("a card that is swiped", () => {
  it("goes on when it was pulled far enough, whichever way it was slow", () => {
    expect(swiped({ offset: -150, velocity: 0, width: 360 })).toBe(1);
    expect(swiped({ offset: 150, velocity: 0, width: 360 })).toBe(-1);
  });

  it("stays when it was only nudged", () => {
    expect(swiped({ offset: -40, velocity: -60, width: 360 })).toBe(0);
    expect(swiped({ offset: 0, velocity: 0, width: 360 })).toBe(0);
  });

  it("goes on after a short, quick flick", () => {
    expect(swiped({ offset: -30, velocity: -700, width: 360 })).toBe(1);
    expect(swiped({ offset: 30, velocity: 700, width: 360 })).toBe(-1);
  });

  it("stays when the finger came back at the end, because that is a change of mind", () => {
    expect(swiped({ offset: -200, velocity: 500, width: 360 })).toBe(0);
    expect(swiped({ offset: -20, velocity: 700, width: 360 })).toBe(0);
  });

  it("does not take a tap that slipped for a flick", () => {
    expect(swiped({ offset: -6, velocity: -900, width: 360 })).toBe(0);
  });
});

describe("pulling something past its end", () => {
  it("follows less and less, and never runs away", () => {
    expect(pull(0)).toBe(0);
    expect(pull(10)).toBeGreaterThan(3);
    expect(pull(10)).toBeLessThan(10);
    expect(pull(40) - pull(30)).toBeLessThan(pull(20) - pull(10));
    expect(pull(5000)).toBeLessThan(28);
  });

  it("works the same in both directions", () => expect(pull(-25)).toBe(-pull(25)));
});
