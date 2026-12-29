import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/samples";
import { scanAmbiguity } from "@/lib/scanner/ambiguity";

const terms = (text: string) => scanAmbiguity(text).map((t) => t.term);

describe("ambiguity scanner", () => {
  it.each([
    [0, ["modern", "quickly"]],
    [1, ["simple", "ASAP", "clean", "next week if possible"]],
    [2, ["before admissions open", "fresh", "user-friendly"]],
    [3, []],
  ])("finds exactly the benchmark phrases in sample %i", (index, expected) => {
    expect(terms(SAMPLES[index].text)).toEqual(expected);
  });

  it("returns offsets that slice back to the matched phrase", () => {
    for (const { text } of SAMPLES) {
      for (const t of scanAmbiguity(text)) expect(text.slice(t.start, t.end)).toBe(t.term);
    }
  });

  it.each([
    "soon", "basic", "nice", "sleek", "minimal", "fast", "cheap", "flexible",
    "as soon as possible", "sometime next month", "user friendly", "urgently",
  ])("catches the variant %s", (phrase) => {
    expect(terms(`We want it ${phrase} please`)).toEqual([phrase]);
  });

  it("keeps the longest phrase when matches overlap", () => {
    expect(terms("Launch as soon as possible, sometime next month if possible.")).toEqual([
      "as soon as possible",
      "sometime next month if possible",
    ]);
  });

  it("does not fire inside longer words", () => {
    expect(terms("Breakfast menu, niceties and a cleaner's cheapest rota")).toEqual([]);
  });

  it("matches across odd whitespace and reports original offsets", () => {
    const text = "Need it as  soon\u00a0as possible";
    const [t] = scanAmbiguity(text);
    expect(text.slice(t.start, t.end)).toBe("as  soon\u00a0as possible");
  });

  it("explains the clash when a soft date meets urgent wording", () => {
    const soft = scanAmbiguity(SAMPLES[1].text).find((t) => t.category === "soft-date");
    expect(soft?.risk).toContain("ASAP");
    expect(soft?.risk).toMatch(/rushed, unapproved launch/);
  });

  it("gives every term a non-empty delivery risk", () => {
    for (const { text } of SAMPLES)
      for (const t of scanAmbiguity(text)) expect(t.risk.length).toBeGreaterThan(20);
  });
});
