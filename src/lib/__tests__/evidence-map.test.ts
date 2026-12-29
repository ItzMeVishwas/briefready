import { describe, expect, it } from "vitest";
import { maskPII } from "@/lib/pii/masker";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { characterMatch, citedShare, segmentKind, segmentText } from "@/lib/workspace/segments";
import type { EffectiveItem } from "@/lib/workspace/state";
import type { Proposal } from "@/lib/schema";
import { propose } from "./helpers";

function cut(text: string, proposals: Proposal[], names: string[] = []) {
  const { items, vagueTerms } = buildReview(text, proposals);
  const own = items.map((i): EffectiveItem => ({ ...i, byUser: false }));
  return segmentText(text, own, vagueTerms, maskPII(text, names).replacements);
}
const join = (segments: Array<{ text: string }>) => segments.map((s) => s.text).join("");

describe("personal details in the message", () => {
  it("keeps each detail in one piece, even when a vague word sits inside it", () => {
    const text = "Mail hello@modern.com about a modern site";
    const segments = cut(text, []);
    const held = segments.filter((s) => s.pii);
    expect(held.map((s) => s.text)).toEqual(["hello@modern.com"]);
    expect(join(segments)).toBe(text);
  });

  it("keeps the highlight when a quote starts or ends inside a detail", () => {
    const text = "Priya Rao will send photos";
    const [first] = cut(text, [propose("responsibilities", "Rao will send photos")], ["Priya Rao"]);
    expect(first.pii?.token).toBe("[NAME_1]");
    expect(first.items).toHaveLength(1);
  });
});

describe("segmentKind", () => {
  it("names what each part of the message proves", () => {
    const segments = cut(SAMPLES[3].text, [propose("features", "booking form"), propose("features", "blog")]);
    const kind = (word: string) => segmentKind(segments.find((s) => s.text === word)!);
    expect(kind("booking form")).toBe("confirmed");
    expect(kind("blog")).toBe("excluded");
    expect(segmentKind(segments[0])).toBeNull();
  });

  it("marks vague wording as vague", () => {
    const segments = cut("Build a modern site", []);
    expect(segmentKind(segments.find((s) => s.text === "modern")!)).toBe("vague");
  });
});

describe("citedShare", () => {
  it("is the share of the message that some item quotes", () => {
    expect(citedShare(cut("booking form", [propose("features", "booking form")]))).toBe(100);
    expect(citedShare(cut("aaaa booking form", [propose("features", "booking form")]))).toBe(71);
    expect(citedShare([])).toBe(0);
  });
});

describe("characterMatch", () => {
  const [item] = buildReview("Need a booking form", [propose("features", "booking form")]).items.filter((i) => i.span);

  it("reports where the quote sits and how many characters agree", () => {
    expect(characterMatch("Need a booking form", item)).toEqual({ from: 8, to: 19, matched: 12, length: 12 });
  });

  it("counts characters that differ, rather than assuming a match", () => {
    expect(characterMatch("Need a booking farm", item)).toMatchObject({ matched: 11, length: 12 });
  });

  it("has nothing to report for an item without proof", () => {
    expect(characterMatch("Need", { span: null, sourceQuote: null })).toBeNull();
  });
});
