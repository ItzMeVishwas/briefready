import { describe, expect, it } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import type { Proposal } from "@/lib/schema";
import {
  briefDocument, briefRows, checklistRows, effectiveItems, initialState, parseSaved, questionRows, reduce,
  type Action, type WorkspaceState,
} from "@/lib/workspace/state";
import { propose } from "./helpers";

function reviewed(text: string, proposals: Proposal[] = rulesOnly(text)): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, proposals);
  const telemetry = { engine: "test", vagueCount: vagueTerms.length, cached: false, latencyMs: 1, ...counts };
  return reduce(initialState, { type: "reviewed", text, response: { items, vagueTerms, telemetry } });
}
const apply = (state: WorkspaceState, ...actions: Action[]) => actions.reduce(reduce, state);
const itemId = (s: WorkspaceState, quote: string) => effectiveItems(s).find((i) => i.sourceQuote === quote)!.id;
const brief = (s: WorkspaceState, id: string) => briefRows(s).find((r) => r.id === id)!;

describe("status overrides", () => {
  it("moves a user-confirmed item into the brief, tagged as the user's", () => {
    const s = reviewed(SAMPLES[1].text);
    expect(brief(s, "timeline").text).toBe("To be confirmed");
    const next = reduce(s, { type: "override", id: itemId(s, "ASAP"), status: "Confirmed" });
    expect(brief(next, "timeline")).toMatchObject({ text: "ASAP", byUser: true });
    expect(effectiveItems(next).find((i) => i.label === "ASAP")).toMatchObject({ byUser: true });
  });

  it("removes a downgraded item from the brief and checklist and asks about it", () => {
    const s = reviewed(SAMPLES[1].text);
    const next = reduce(s, { type: "override", id: itemId(s, "booking form"), status: "Unclear" });
    expect(brief(next, "features").text).toBe("To be confirmed");
    expect(checklistRows(next).map((r) => r.text)).not.toContain("Booking form");
    expect(questionRows(next).some((q) => q.text.includes('"booking form"'))).toBe(true);
  });

  it("drops the tag when the user returns to the original status", () => {
    const s = reviewed(SAMPLES[1].text);
    const id = itemId(s, "booking form");
    const next = apply(s, { type: "override", id, status: "Unclear" }, { type: "override", id, status: "Confirmed" });
    expect(effectiveItems(next).find((i) => i.id === id)?.byUser).toBe(false);
  });

  it("takes a user's own words when they confirm something the message never said", () => {
    const s = reviewed(SAMPLES[0].text);
    const id = effectiveItems(s).find((i) => i.dimension === "responsibilities")!.id;
    const next = reduce(s, { type: "override", id, status: "Confirmed", label: "Priya approves the design" });
    expect(brief(next, "responsibilities")).toMatchObject({ text: "Priya approves the design", byUser: true });
  });

  it("never confirms an empty item", () => {
    const s = reviewed(SAMPLES[0].text);
    const id = effectiveItems(s).find((i) => i.dimension === "responsibilities")!.id;
    for (const label of [undefined, "  "]) {
      const next = reduce(s, { type: "override", id, status: "Confirmed", label });
      expect(effectiveItems(next).find((i) => i.id === id)?.status).toBe("Missing");
    }
  });

  it("writes a confirmed exclusion as an exclusion, and never as a deliverable", () => {
    const s = reviewed(SAMPLES[3].text, [propose("features", "blog")]);
    const out = reduce(s, { type: "override", id: itemId(s, "blog"), status: "Confirmed", excluded: true });
    expect(brief(out, "features").text).toBe("Not included: Blog");
    expect(checklistRows(out)).toEqual([]);
    const included = reduce(s, { type: "override", id: itemId(s, "blog"), status: "Confirmed", excluded: false });
    expect(brief(included, "features").text).toBe("Blog");
    expect(checklistRows(included).map((r) => r.text)).toEqual(["Blog"]);
  });
});

describe("editing", () => {
  it("tags an edited brief field and restores it when cleared", () => {
    const s = reviewed(SAMPLES[1].text);
    const edited = reduce(s, { type: "editBrief", id: "timeline", text: "Launch 12 January" });
    expect(brief(edited, "timeline")).toMatchObject({ text: "Launch 12 January", byUser: true });
    expect(brief(reduce(edited, { type: "editBrief", id: "timeline", text: " " }), "timeline")).toMatchObject({
      text: "To be confirmed", byUser: false,
    });
  });

  it("does not tag a field saved without changes", () => {
    const s = reviewed(SAMPLES[1].text);
    expect(brief(reduce(s, { type: "editBrief", id: "features", text: "Booking form" }), "features").byUser).toBe(false);
  });

  it("checks, edits, removes and adds checklist items", () => {
    const s = reviewed(SAMPLES[1].text);
    const [first, second] = checklistRows(s);
    const next = apply(
      s,
      { type: "toggleCheck", id: first.id },
      { type: "editCheck", id: first.id, text: "One landing page" },
      { type: "removeCheck", id: second.id },
      { type: "addCheck", text: "Google Maps embed" },
      { type: "addCheck", text: "   " },
    );
    expect(checklistRows(next)).toEqual([
      { id: first.id, text: "One landing page", done: true, byUser: true },
      { id: expect.any(String), text: "Google Maps embed", done: false, byUser: true },
    ]);
  });

  it("edits, removes and adds questions inside their priority", () => {
    const s = reviewed(SAMPLES[1].text);
    const p2 = questionRows(s).find((q) => q.priority === "P2")!;
    const p3 = questionRows(s).filter((q) => q.priority === "P3");
    const next = apply(
      s,
      { type: "editQuestion", id: p2.id, text: "Is 12 January fixed?" },
      ...p3.map((q): Action => ({ type: "removeQuestion", id: q.id })),
      { type: "addQuestion", priority: "P1", text: "Do you own the domain?" },
    );
    const rows = questionRows(next);
    expect(rows.find((q) => q.id === p2.id)).toMatchObject({ text: "Is 12 January fixed?", byUser: true });
    expect(rows.some((q) => q.priority === "P3")).toBe(false);
    expect(rows.map((q) => q.priority)).toEqual(rows.map((q) => q.priority).sort());
    expect(rows.find((q) => q.text === "Do you own the domain?")).toMatchObject({ priority: "P1", byUser: true });
  });

  it("keeps a question the user rewrote even after its topic is settled", () => {
    const s = reviewed(SAMPLES[1].text);
    const q = questionRows(s).find((x) => x.id === "timeline-unclear")!;
    const next = apply(
      s,
      { type: "editQuestion", id: q.id, text: "Which Friday?" },
      { type: "override", id: itemId(s, "ASAP"), status: "Confirmed" },
      { type: "override", id: itemId(s, "next week if possible"), status: "Confirmed" },
    );
    expect(questionRows(next).map((x) => x.text)).toContain("Which Friday?");
  });

  it("starts clean after a new review", () => {
    const s = reduce(reviewed(SAMPLES[1].text), { type: "editBrief", id: "timeline", text: "Old note" });
    const { items, vagueTerms, ...counts } = buildReview("Need a logo", rulesOnly("Need a logo"));
    const next = reduce(s, {
      type: "reviewed", text: "Need a logo",
      response: { items, vagueTerms, telemetry: { engine: "t", vagueCount: 0, cached: false, latencyMs: 0, ...counts } },
    });
    expect(brief(next, "timeline").text).toBe("To be confirmed");
  });
});

describe("undoing a removal", () => {
  it("brings back the last removed deliverable and keeps every other edit", () => {
    const s = apply(reviewed(SAMPLES[1].text), { type: "addCheck", text: "Logo file" });
    const before = checklistRows(s);
    const removed = apply(s, { type: "removeCheck", id: before[0].id }, { type: "removeCheck", id: before[1].id }, { type: "editBrief", id: "timeline", text: "12 March" });
    const once = reduce(removed, { type: "undoRemoveCheck" });
    expect(checklistRows(once).map((r) => r.text)).toEqual([before[1].text, "Logo file"]);
    expect(brief(once, "timeline").text).toBe("12 March");
    expect(checklistRows(reduce(once, { type: "undoRemoveCheck" }))).toEqual(before);
  });

  it("brings back the last removed question", () => {
    const s = reviewed(SAMPLES[1].text);
    const before = questionRows(s);
    const removed = reduce(s, { type: "removeQuestion", id: before[2].id });
    expect(questionRows(removed)).toHaveLength(before.length - 1);
    expect(questionRows(reduce(removed, { type: "undoRemoveQuestion" }))).toEqual(before);
  });
});

describe("copy and persistence", () => {
  it("copies exactly what is on screen, with unclear points kept apart", () => {
    const s = reduce(reviewed(SAMPLES[1].text), { type: "addCheck", text: "Logo file" });
    const doc = briefDocument(s);
    expect(doc.fields).toHaveLength(7);
    expect(doc.checklist.map((c) => c.text)).toContain("Logo file");
    expect(doc.openPoints.join()).toContain("ASAP");
    expect(doc.fields.map((f) => f.text).join()).not.toContain("ASAP");
  });

  it("round-trips through JSON and rejects damaged or foreign data", () => {
    const s = reduce(reviewed(SAMPLES[1].text), { type: "addName", name: "Asha" });
    expect(parseSaved(JSON.stringify(s))).toEqual(s);
    for (const bad of [null, "", "{", "[]", '{"draft":5}', JSON.stringify({ ...s, reviewed: { text: "x" } })])
      expect(parseSaved(bad)).toBeNull();
  });

  it("clears everything, including names", () => {
    const s = apply(reviewed(SAMPLES[1].text), { type: "addName", name: "Asha" }, { type: "clear" });
    expect(s).toEqual(initialState);
  });

  it("keeps names unique and trimmed", () => {
    const s = apply(initialState, { type: "addName", name: " Asha " }, { type: "addName", name: "asha" }, { type: "addName", name: "x" });
    expect(s.names).toEqual(["Asha"]);
  });
});
