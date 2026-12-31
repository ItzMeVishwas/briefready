import { describe, expect, it } from "vitest";
import { judgeAnswer } from "@/lib/answers/judge";
import { askOf } from "@/lib/answers/ask";
import { briefSoFar, thingKey } from "@/lib/answers/draft";
import { formatBrief } from "@/lib/composer/brief";
import { askedAbout } from "@/lib/composer/questions";
import { withoutModel } from "@/lib/fallback/asks";
import { reviewOffline } from "@/lib/landing/story";
import { inventedFor } from "@/lib/redteam/invented";
import { buildReview } from "@/lib/review";
import { checkShared, sharedBrief } from "@/lib/share/shared-brief";
import { DIMENSION_IDS } from "@/lib/dimensions";
import { briefCitations, readiness } from "@/lib/workspace/readiness";
import { briefDocument, briefRows, checklistRows, foundItems, reduce } from "@/lib/workspace/state";
import { choicesFor, openPoints } from "@/lib/workspace/walkthrough";

/** All of these came up when a second visitor used the app with messages of their own, on 31 December 2026. */
const claimed = (text: string, quote: string, dimension: "responsibilities" | "deliverables" = "responsibilities") =>
  buildReview(text, [{ dimension, claim: quote, status: "Confirmed", sourceQuote: quote }]).items.find((i) => i.sourceQuote?.includes(quote))!;

describe("\u201cno\u201d can be short for number", () => {
  it.each([
    ["Need a site. My husband Arjun will sign off, his no is 98450 11223.", "Arjun will sign off"],
    ["Need a menu design. My brother Kiran will approve it, his no is [PHONE_1].", "Kiran will approve it"],
    ["Need a logo. Asha approves everything, her no. 98450 11223", "Asha approves everything"],
    ["Need a logo. Asha approves everything, no: +91 98450 11223", "Asha approves everything"],
    ["Need a logo, call my office, no - 080 2222 3333, Asha approves everything", "Asha approves everything"],
  ])("%s", (text, quote) => expect(claimed(text, quote)).toMatchObject({ status: "Confirmed", exclusionFlag: false }));
  it.each([
    ["Need a site, no blog.", "blog"],
    ["Need a site. No 24/7 support chat.", "support chat"],
    ["Need a site. No 3 page brochure this time.", "3 page brochure"],
    ["Need a site. A forum, no. 98450 11223 is my number.", "forum"],
  ])("and still refuses in %s", (text, quote) => expect(claimed(text, quote).status).toBe("Unclear"));
});

describe("somebody made it already", () => {
  it.each([
    ["We need a site. My cousin did our logo already.", "logo"],
    ["We need a site. Our designer already made the logo.", "logo"],
    ["We need a site. My sister has already written all the text.", "text"],
  ])("%s", (text, quote) => expect(claimed(text, quote, "deliverables").status).toBe("Unclear"));
  it.each([
    ["We need a site. My cousin did our logo already but it needs redrawing.", "logo"],
    ["We need a site. My cousin made me realise we need a logo.", "logo"],
  ])("but it is still to do in %s", (text, quote) => expect(claimed(text, quote, "deliverables").status).toBe("Confirmed"));
});

describe("answers that say nothing one could check", () => {
  it.each(["When he likes it", "when its good", "when hes happy", "once she likes it", "when they are happy with it", "when my wife likes it", "when it's all good"])("finished: %s", (text) =>
    expect(judgeAnswer("done-missing", text).status).toBe("Unclear"));
  it.each(["when Arjun has tested an order and it arrives", "when he likes the three test prints", "when its live and the form sends an email"])("finished: %s is enough", (text) =>
    expect(judgeAnswer("done-missing", text).status).toBe("Confirmed"));
  it.each(["whatever works", "as many as needed", "as much as it takes", "whatever is needed", "anything is fine", "whatever is best", "as many as you want"])("%s", (text) => {
    expect(judgeAnswer("content-missing", text).status).toBe("Unclear");
    expect(judgeAnswer("added-1", text, "How many rounds of changes should the price include?").status).toBe("Unclear");
  });
  it("keeps a full answer that only uses such words on the way", () =>
    expect(judgeAnswer("content-missing", "The logo and 40 photos are ready, use as many as needed").status).toBe("Confirmed"));
});

describe("the hint under an answer fits the question", () => {
  it("asks for a number of rounds", () => {
    const { nudge } = judgeAnswer("added-1", "a few", "How many rounds of changes should the price include?");
    expect(nudge).toMatch(/how many/i);
    expect(nudge).not.toContain("left out");
  });
  it("asks which brands", () => {
    const { nudge } = judgeAnswer("style-vague", "something like the big brands", 'You asked for "pop". Can you share two or three examples that get this right?');
    expect(nudge).not.toContain("left out");
    expect(nudge).toMatch(/which/i);
  });
});

const VANS = "Please design the graphics for our vans. We need a flyer by 15 January 2027. Don't change the logo. Our budget is \u00a31,200.";
describe("what the client wants kept", () => {
  const state = reviewOffline(VANS);
  const point = openPoints(state).find((p) => p.quote === "logo")!;
  it("offers to keep it, and does not ask whether it is in or out", () => {
    expect(point.stays).toBe(true);
    const keep = choicesFor(point)[0];
    expect(keep.label).toBe("Keep it as it is");
    expect(keep.means).not.toContain("not included");
  });
  it("says so in the brief, on the copied brief and on the link", () => {
    const kept = reduce(state, choicesFor(point)[0].action!);
    const text = formatBrief(briefDocument(kept));
    expect(text).toContain("Stays as it is: Logo");
    expect(text).not.toContain("Not included: Logo");
    expect(text).not.toContain("*  ");
    expect(briefDocument(kept).fields.flatMap((f) => f.own ?? [])).toEqual([]);
    expect(checklistRows(kept).map((r) => r.text)).not.toContain("Logo");
    const { parts } = checkShared(sharedBrief(kept)!);
    const line = parts.flatMap((p) => p.lines).find((l) => l.text === "Stays as it is: Logo")!;
    expect(line.proof).not.toBeNull();
  });
  it("says so while the client answers as well", () => {
    const ask = askOf(state)!;
    const q = ask.questions.find((x) => x.id === "not-ours")!;
    const lines = Object.values(briefSoFar(ask, { [thingKey(q.id, 0)]: "out" }).lines).flat().map((l) => l.text);
    expect(lines).toContain("Stays as it is: logo");
  });
});

describe("whose words they are", () => {
  const text = "We need a website with 6 pages maybe. My husband Arjun will sign off. Budget is $2,000.";
  const state = reviewOffline(text);
  it("does not call the client's own words yours when you take them as written", () => {
    const open = foundItems(state).find((i) => i.sourceQuote?.includes("6 pages"))!;
    const taken = reduce(state, { type: "override", id: open.id, status: "Confirmed" });
    expect(briefRows(taken).find((r) => r.id === open.dimension)).toMatchObject({ byUser: true, own: [] });
    expect(briefDocument(taken).checklist.find((c) => c.text.includes("6 pages"))!.own).toBe(false);
  });
  it("keeps the proof of a line when another line is written below it", () => {
    const row = briefRows(state).find((r) => r.id === "responsibilities")!;
    const [proof] = briefCitations(state).responsibilities;
    expect(proof).toBeDefined();
    const more = reduce(state, { type: "editBrief", id: "responsibilities", text: `I send a draft every Friday\n${row.text}` });
    expect(briefCitations(more).responsibilities).toEqual([{ ...proof, line: 1 }]);
    expect(briefRows(more).find((r) => r.id === "responsibilities")!.own).toEqual(["I send a draft every Friday"]);
    const rewritten = reduce(state, { type: "editBrief", id: "responsibilities", text: "Arjun decides" });
    expect(briefCitations(rewritten).responsibilities).toEqual([]);
  });
});

describe("a full count without an AI", () => {
  it("promises less, because the built-in rules can miss a detail", () => {
    const written = DIMENSION_IDS.reduce((s, id) => reduce(s, { type: "editBrief", id, text: `Agreed ${id}` }), reviewOffline(VANS));
    expect(readiness(written)).toMatchObject({ ready: true, byRules: true });
  });
});

describe("made-up details fit the job", () => {
  it("does not make up a website for a van", () => {
    const guesses = Object.values(inventedFor(VANS)).join(" ");
    expect(guesses).not.toMatch(/\b(?:pages?|site|WordPress|live chat|dashboard|mobile check|hosts?)\b/i);
    expect(Object.values(inventedFor(VANS)).every(Boolean)).toBe(true);
  });
  it("still does for a website", () => expect(inventedFor("Build a modern website quickly").deliverables).toContain("Five pages"));
});

describe("the built-in rules read a careful email", () => {
  const text = "We would like you to design the livery for our 3 vans. Two rounds of changes should be plenty. Once Karen has approved the proofs in writing we're done.";
  const { items, vagueTerms } = buildReview(text, withoutModel(text));
  it.each([["deliverables", "livery"], ["constraints", "Two rounds of changes"], ["done", "Once Karen has approved the proofs in writing we're done"]])("%s: %s", (dimension, words) => {
    const item = items.find((i) => i.dimension === dimension && i.sourceQuote?.includes(words));
    expect(item?.status).toBe("Confirmed");
  });
  it("hears what is not on offer for now", () => {
    const { items } = buildReview("Need a site. we're not doing delivery for now, only pickup.", withoutModel("Need a site. we're not doing delivery for now, only pickup."));
    expect(items.find((i) => i.sourceQuote === "delivery")).toMatchObject({ exclusionFlag: true, status: "Unclear" });
  });
  it("does not ask again when it is finished", () => expect(askedAbout(items, vagueTerms).map((q) => q.id)).not.toContain("done-missing"));
});
