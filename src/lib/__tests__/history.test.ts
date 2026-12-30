import { describe, expect, it } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { describeEntry, HISTORY_LIMIT, openEntry, parseHistory, remember, type HistoryEntry } from "@/lib/workspace/history";
import { initialState, reduce, type WorkspaceState } from "@/lib/workspace/state";

const NOW = Date.UTC(2026, 11, 30, 9, 0);
function review(text: string, from: WorkspaceState = initialState): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
  const telemetry = { engine: "rules-only", ...counts, vagueCount: vagueTerms.length, cached: false, latencyMs: 1 };
  return reduce({ ...from, draft: text }, { type: "reviewed", text, response: { items, vagueTerms, telemetry } });
}
const texts = Array.from({ length: 7 }, (_, i) => `Need a landing page number ${i + 1}`);
const filled = texts.reduce<HistoryEntry[]>((list, text, i) => remember(list, review(text), NOW + i, true), []);

describe("the last reviews", () => {
  it("keeps five, newest first", () => {
    expect(HISTORY_LIMIT).toBe(5);
    expect(filled.map((e) => e.reviewed.text)).toEqual(texts.slice(2).reverse());
  });

  it("keeps one entry for a message, and moves it to the top when it is reviewed again", () => {
    const again = remember(filled, review(texts[3]), NOW + 60_000, true);
    expect(again).toHaveLength(5);
    expect(again[0].reviewed.text).toBe(texts[3]);
    expect(again[0].at).toBe(NOW + 60_000);
  });

  it("follows edits without changing the order or the time", () => {
    const edited = reduce(review(texts[3]), { type: "editBrief", id: "timeline", text: "1 March" });
    const list = remember(filled, edited, NOW + 60_000, false);
    expect(list.map((e) => e.reviewed.text)).toEqual(filled.map((e) => e.reviewed.text));
    const entry = list.find((e) => e.reviewed.text === texts[3])!;
    expect(entry.briefEdits.timeline).toBe("1 March");
    expect(entry.at).toBe(NOW + 3);
  });

  it("has nothing to keep before a review", () => {
    expect(remember(filled, { ...initialState, draft: "half a message" }, NOW, false)).toBe(filled);
  });

  it("opens a review with its edits, and leaves today's settings alone", () => {
    const edited = reduce(review(texts[0], { ...initialState, names: ["Old Name"] }), { type: "addCheck", text: "Logo" });
    const [entry] = remember([], edited, NOW, true);
    const now: WorkspaceState = { ...review(texts[1]), piiOn: false, names: ["Asha"], format: "chat", tone: "direct" };
    const opened = openEntry(now, entry);
    expect(opened).toMatchObject({ draft: texts[0], piiOn: false, names: ["Asha"], format: "chat", tone: "direct" });
    expect(opened.reviewed!.text).toBe(texts[0]);
    expect(opened.checklist.added.map((a) => a.text)).toEqual(["Logo"]);
  });

  it("does not store the names the user hides", () => {
    const [entry] = remember([], review("Need a logo", { ...initialState, names: ["Secret Client"] }), NOW, true);
    expect(JSON.stringify(entry)).not.toContain("Secret Client");
  });

  it("reads back what it saved, and ignores anything broken", () => {
    expect(parseHistory(JSON.stringify(filled))).toEqual(filled);
    for (const bad of [null, "", "{", "{}", "[1]", JSON.stringify([{ at: 1 }])]) expect(parseHistory(bad)).toEqual([]);
    expect(parseHistory(JSON.stringify([{ at: 1 }, filled[0]]))).toEqual([filled[0]]);
    expect(parseHistory(JSON.stringify([...filled, ...filled]))).toHaveLength(5);
  });

  it("describes a review by its first words, its result and its age", () => {
    const [entry] = remember([], review("Need a landing page\nwith a booking form ASAP"), NOW, true);
    expect(describeEntry(entry, NOW + 5 * 60_000)).toEqual({ title: "Need a landing page with a booking form ASAP", note: "2 Confirmed, 1 Unclear, 5 min ago" });
    expect(describeEntry(entry, NOW + 10_000).note).toContain("just now");
    expect(describeEntry(entry, NOW + 3 * 3_600_000).note).toContain("3 h ago");
    expect(describeEntry(entry, NOW + 50 * 3_600_000).note).toContain("2 days ago");
  });

  it("hides personal details in the title while PII Guard is on", () => {
    const [entry] = remember([], review("Mail ana@salon.test about a logo"), NOW, true);
    expect(describeEntry(entry, NOW, { piiOn: true, names: [] }).title).toBe("Mail [EMAIL_1] about a logo");
    expect(describeEntry(entry, NOW, { piiOn: false, names: [] }).title).toContain("ana@salon.test");
  });
});
