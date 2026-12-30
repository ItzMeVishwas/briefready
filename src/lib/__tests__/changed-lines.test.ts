import { describe, expect, it } from "vitest";
import { changedLines } from "@/lib/workspace/changed-lines";

const lines = (timeline: string, features = "Booking form") => [{ id: "timeline", text: timeline }, { id: "features", text: features }];

describe("what changed in the brief while the reader was elsewhere", () => {
  it("is nothing when nothing changed", () => expect(changedLines(lines("To be confirmed"), lines("To be confirmed"))).toEqual([]));

  it("is every line a decision or an answer has rewritten", () => {
    expect(changedLines(lines("To be confirmed"), lines("14 February 2027"))).toEqual(["timeline"]);
    expect(changedLines(lines("To be confirmed"), lines("14 February 2027", "Booking form; Gallery"))).toEqual(["timeline", "features"]);
  });

  it("counts a line that was not there before, and not one that has gone", () => {
    expect(changedLines([{ id: "a", text: "x" }], [{ id: "b", text: "y" }])).toEqual(["b"]);
  });
});
