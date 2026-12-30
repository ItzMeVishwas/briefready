import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/samples";
import { impactOf, scanAmbiguity } from "@/lib/scanner/ambiguity";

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

  it("reads chat spelling, a budget with no figure and a relative weekday", () => {
    expect(terms("need it fasttt, budget is really tight, finish by next Friday or asapp")).toEqual(["fasttt", "budget is really tight", "next Friday", "asapp"]);
    expect(terms("Fastfood menu, budget 5000, open this Friday")).toEqual([]);
  });

  it("tags each term with what it costs the freelancer", () => {
    const tags = (text: string) => { const found = scanAmbiguity(text); return found.map((t) => impactOf(t, found)); };
    expect(tags("Something modern, simple and cheap")).toEqual(["Endless Revisions", "Unbounded Effort", "Blocks Quote"]);
    expect(tags("Launch next week")).toEqual(["No Launch Date"]);
    expect(tags("Launch next week, asap")).toEqual(["Deadline Clash", "Deadline Clash"]);
  });

  it("does not call the day some photos arrive a launch date", () => {
    const [term] = scanAmbiguity("I'll send the photos next week");
    expect(impactOf(term, [term])).toBe("Late Material");
    expect(term.risk).toBe("Not a fixed date. Risk: the work waits for material nobody can plan around.");
    const both = scanAmbiguity("I'll send the photos next week. Launch next month.");
    expect(both.map((t) => impactOf(t, both))).toEqual(["Late Material", "No Launch Date"]);
  });

  it("gives every term a non-empty delivery risk", () => {
    for (const { text } of SAMPLES)
      for (const t of scanAmbiguity(text)) expect(t.risk.length).toBeGreaterThan(20);
  });
});
