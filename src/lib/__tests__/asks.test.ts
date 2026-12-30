import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/samples";
import { asksByItem, effectiveItems, questionRows } from "@/lib/workspace/state";
import { apply, reviewedState } from "./helpers";

const salon = reviewedState(SAMPLES[1].text);
const itemOf = (find: string) => effectiveItems(salon).find((i) => i.sourceQuote === find || (!i.sourceQuote && i.dimension === find))!;

describe("the question beside each open item", () => {
  it("gives every open item its question, and a settled one none", () => {
    const asks = asksByItem(salon);
    expect(asks[itemOf("responsibilities").id]).toContain("Who on your side");
    expect(asks[itemOf("simple").id]).toContain('"simple"');
    expect(asks[itemOf("landing page").id]).toBeUndefined();
    expect(asks[itemOf("booking form").id]).toBeUndefined();
  });

  it("never shows one question twice, and keeps the later of the items that share it", () => {
    const asks = asksByItem(salon);
    const texts = Object.values(asks);
    expect(new Set(texts).size).toBe(texts.length);
    expect(asks[itemOf("ASAP").id]).toBeUndefined();
    expect(asks[itemOf("next week if possible").id]).toContain("launch date");
  });

  it("follows the reply: an edited question is shown as edited, a removed one is gone", () => {
    const row = questionRows(salon).find((q) => q.id === "responsibilities-missing")!;
    const id = itemOf("responsibilities").id;
    expect(asksByItem(apply(salon, { type: "editQuestion", id: row.id, text: "Who signs off?" }))[id]).toBe("Who signs off?");
    expect(asksByItem(apply(salon, { type: "removeQuestion", id: row.id }))[id]).toBeUndefined();
  });

  it("only shows questions that the reply has", () => {
    for (const { text } of SAMPLES) {
      const state = reviewedState(text);
      const texts = questionRows(state).map((q) => q.text);
      for (const ask of Object.values(asksByItem(state))) expect(texts).toContain(ask);
    }
  });

  it("is empty before a review", () => {
    expect(asksByItem({ ...salon, reviewed: null })).toEqual({});
  });
});
