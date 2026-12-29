import { describe, expect, it } from "vitest";
import { scrambleFrame } from "@/lib/pii/scramble";

const FROM = "priya@salon.in";
const TO = "[EMAIL_1]";

describe("scrambleFrame", () => {
  it("starts at the old value and ends at the new one", () => {
    expect(scrambleFrame(FROM, TO, 0)).toBe(FROM);
    expect(scrambleFrame(FROM, TO, 1)).toBe(TO);
    expect(scrambleFrame(TO, FROM, 1.4)).toBe(FROM);
  });

  it("settles from the left and moves the length towards the target", () => {
    const half = scrambleFrame(FROM, TO, 0.5);
    expect(half.startsWith(TO.slice(0, 4))).toBe(true);
    expect(half).not.toBe(TO);
    expect(half.length).toBeLessThan(FROM.length);
    expect(half.length).toBeGreaterThan(TO.length);
  });

  it("is repeatable, so server and browser never disagree", () => {
    expect(scrambleFrame(FROM, TO, 0.3)).toBe(scrambleFrame(FROM, TO, 0.3));
  });

  it("never leaks the hidden value while hiding it", () => {
    for (let p = 0.1; p < 1; p += 0.1) expect(scrambleFrame(FROM, TO, p)).not.toContain("priya");
  });
});
