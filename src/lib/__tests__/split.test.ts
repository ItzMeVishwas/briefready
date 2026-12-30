import { describe, expect, it } from "vitest";
import { SPLIT, splitAfterKey, splitAt } from "@/lib/workspace/split";

describe("the divider between the message and the work", () => {
  it("follows the pointer", () => {
    expect(splitAt(500, { left: 0, width: 1000 })).toBe(50);
    expect(splitAt(460, { left: 60, width: 1000 })).toBe(40);
  });

  it("never squeezes either side out", () => {
    expect(splitAt(0, { left: 0, width: 1000 })).toBe(SPLIT.min);
    expect(splitAt(990, { left: 0, width: 1000 })).toBe(SPLIT.max);
  });

  it("moves with the arrow keys, and to its ends with Home and End", () => {
    expect(splitAfterKey(40, "ArrowRight")).toBe(42);
    expect(splitAfterKey(40, "ArrowLeft")).toBe(38);
    expect(splitAfterKey(SPLIT.max, "ArrowRight")).toBe(SPLIT.max);
    expect(splitAfterKey(40, "Home")).toBe(SPLIT.min);
    expect(splitAfterKey(40, "End")).toBe(SPLIT.max);
    expect(splitAfterKey(40, "a")).toBeNull();
  });
});
