import { describe, expect, it } from "vitest";
import { filterCommands } from "@/lib/workspace/commands";

const COMMANDS = [
  { id: "a", label: "Review Salon WhatsApp", keywords: "sample case 2" },
  { id: "b", label: "Turn on X-Ray", keywords: "highlight risk" },
  { id: "c", label: "Copy Brief", keywords: "" },
];
const ids = (q: string) => filterCommands(COMMANDS, q).map((c) => c.id);

describe("filterCommands", () => {
  it("lists everything for an empty search", () => expect(ids("  ")).toEqual(["a", "b", "c"]));
  it("matches words in any order, in labels and keywords", () => {
    expect(ids("whatsapp review")).toEqual(["a"]);
    expect(ids("CASE 2")).toEqual(["a"]);
  });
  it("ignores hyphens, so xray finds X-Ray", () => {
    expect(ids("xray")).toEqual(["b"]);
    expect(ids("x-ray")).toEqual(["b"]);
  });
  it("puts label matches before keyword matches", () => {
    const both = [{ id: "k", label: "Other", keywords: "copy" }, ...COMMANDS];
    expect(filterCommands(both, "copy").map((c) => c.id)).toEqual(["c", "k"]);
  });
  it("returns nothing when nothing fits", () => expect(ids("invoice")).toEqual([]));
});
