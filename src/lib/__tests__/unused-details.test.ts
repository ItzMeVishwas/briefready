import { describe, expect, it } from "vitest";
import { maskPII } from "@/lib/pii/masker";
import { SAMPLES } from "@/lib/samples";
import { unusedDetails, unusedParts } from "@/lib/workspace/pick";
import { effectiveItems, type WorkspaceState } from "@/lib/workspace/state";
import { propose, reviewedState } from "./helpers";

const details = (state: WorkspaceState) => {
  const { text } = state.reviewed!;
  return unusedDetails(text, effectiveItems(state), maskPII(text, []).replacements).map((s) => text.slice(...s));
};

describe("a detail in a sentence that is only partly quoted", () => {
  it("is listed, so it cannot get lost", () => {
    const text = "I want a logo. 3 concepts, 2 revisions, final files in SVG and PNG.";
    expect(details(reviewedState(text, [propose("deliverables", "logo"), propose("deliverables", "final files in SVG and PNG")]))).toEqual(["3 concepts", "2 revisions"]);
  });

  it.each([
    ["We need a site with 40 product photos and two languages.", "site", ["40 product photos and two languages"]],
    ["Need a poster, A2 size, printed in PDF/X.", "poster", ["A2 size", "printed in PDF/X"]],
    ["Build the shop on example.com.", "shop", ["example.com"]],
  ])("finds the figures and formats in: %s", (text, quote, found) => expect(details(reviewedState(text, [propose("deliverables", quote)]))).toEqual(found));

  it("says nothing about small talk, greetings or a sentence no item quotes at all", () => {
    expect(details(reviewedState("Hey, we need a landing page for our salon, thanks so much. It has 4 rooms.", [propose("deliverables", "landing page")]))).toEqual([]);
  });

  it("never lists a phone number or an email as a detail", () => {
    expect(details(reviewedState("I need a site, call me on 98765 43210, or write to asha@example.com.", [propose("deliverables", "site")]))).toEqual([]);
  });

  it("is quiet on every sample the built-in rules read in full", () => {
    for (const sample of SAMPLES.slice(0, 2)) expect(details(reviewedState(sample.text))).toEqual([]);
  });

  it("stands with the unused sentences, in the order of the message", () => {
    const text = "Members can see their trainer. Logo with 2 revisions, please.";
    const state = reviewedState(text, [propose("deliverables", "Logo")]);
    expect(unusedParts(text, effectiveItems(state), []).map((s) => text.slice(...s))).toEqual(["Members can see their trainer.", "2 revisions"]);
  });
});
