import { describe, expect, it } from "vitest";
import { askOf } from "@/lib/answers/ask";
import { judgeAnswer } from "@/lib/answers/judge";
import { exclusionLine, formatBrief } from "@/lib/composer/brief";
import { briefMarkdown, jsonReceipt } from "@/lib/composer/exports";
import { withoutModel } from "@/lib/fallback/asks";
import { reviewOffline } from "@/lib/landing/story";
import { buildReview } from "@/lib/review";
import type { Proposal } from "@/lib/schema";
import { checkShared, sharedBrief } from "@/lib/share/shared-brief";
import { briefCitations } from "@/lib/workspace/readiness";
import { briefDocument, briefRows, checklistRows, effectiveItems, foundItems, reduce, type WorkspaceState } from "@/lib/workspace/state";
import { choicesFor, openPoints } from "@/lib/workspace/walkthrough";

/** Found by a reviewer who read the changes of 31 December 2026 and tried them against the version before. */
const claims = (text: string, ...quotes: Array<[Proposal["dimension"], string]>) =>
  buildReview(text, quotes.map(([dimension, q]) => ({ dimension, claim: q, status: "Confirmed", sourceQuote: q }))).items;
/** The way the app reads a message when no AI answers. */
const alone = (text: string) => buildReview(text, withoutModel(text)).items;
const row = (s: WorkspaceState, id: string) => briefRows(s).find((r) => r.id === id)!;
const settle = (s: WorkspaceState, words: string, excluded?: boolean) =>
  reduce(s, { type: "override", id: foundItems(s).find((i) => i.sourceQuote?.toLowerCase().includes(words))!.id, status: "Confirmed", ...(excluded !== undefined && { excluded }) });

describe("a refusal after \u201cmy office\u201d", () => {
  it.each([
    ["I need an app for my office no login needed.", "login"],
    ["Need a site for our office no blog please.", "blog"],
    ["Website for our home office no chatbot", "chatbot"],
  ])("%s", (text, quote) => {
    const item = claims(text, ["features", quote]).find((i) => i.sourceQuote?.includes(quote))!;
    expect(item).toMatchObject({ status: "Unclear", exclusionFlag: true });
  });
});

describe("when the job is done", () => {
  const done = (text: string) => alone(text).filter((i) => i.dimension === "done" && i.status === "Confirmed").map((i) => i.sourceQuote);
  it.each([
    "Need a new menu design. Let me know when you think it's finished.",
    "Need a new menu design. We can only pay you after the wedding season when we're done.",
    "Need a new menu design. Tell me once the first version of it is done.",
  ])("not in: %s", (text) => expect(done(text)).toEqual([]));
  it("still in the client's own finish line", () =>
    expect(done("Need a menu design. Once Karen has approved the proofs in writing we're done.")).toEqual(["Once Karen has approved the proofs in writing we're done"]));
});

describe("one thing named in the singular and the plural", () => {
  it.each([
    ["Need stickers for the jars. No sticker on the lid please.", "sticker"],
    ["Need a poster for the main gig. No posters for the after-party.", "posters"],
  ])("keeps the refusal in: %s", (text, quote) =>
    expect(alone(text).filter((i) => i.exclusionFlag).map((i) => i.sourceQuote?.toLowerCase())).toContain(quote));
  it("lists it once", () => {
    const things = alone("Flyers for our summer fair. We need a flyer and two posters.").filter((i) => /flyer/i.test(i.sourceQuote ?? ""));
    expect(things).toHaveLength(1);
    expect(things[0].dimension).toBe("deliverables");
  });
});

describe("what stays as it is", () => {
  it("is not proven by a plain refusal", () => {
    const state = reviewOffline("Need a booking form. Don't include a blog.");
    const typed = reduce(state, { type: "editBrief", id: "features", text: "Stays as it is: blog" });
    expect(row(typed, "features").own).toEqual(["Stays as it is: blog"]);
    const out = settle(state, "blog", true);
    const link = sharedBrief(out)!;
    const forged = { ...link, parts: link.parts.map((p) => ({ ...p, lines: p.lines.map((l) => ({ ...l, text: l.text.replace("Not included: ", "Stays as it is: ") })) })) };
    expect(checkShared(link).parts.flatMap((p) => p.lines).find((l) => /blog/i.test(l.text))!.proof).toBe("found");
    expect(checkShared(forged).parts.flatMap((p) => p.lines).find((l) => /blog/i.test(l.text))!.proof).toBe("not found");
  });
  it("counts for everything on the list", () => {
    let state = reviewOffline("Need a new site. Please don't touch the logo, colours and menu page.");
    for (const p of openPoints(state).filter((p) => p.kind === "exclusion")) state = reduce(state, choicesFor(p)[0].action!);
    const text = formatBrief(briefDocument(state));
    expect(text).toContain("Stays as it is:");
    expect(text).not.toContain("Not included:");
  });
  it("does not reach past the end of the list", () => {
    const [blog] = claims("Don't change the logo. No blog.", ["features", "blog"]).filter((i) => i.sourceQuote === "blog");
    expect(blog.reason).not.toBe("The client wants this to stay as it is.");
    const [forum] = claims("Please don't touch the logo, but skip the forum.", ["features", "forum"]).filter((i) => i.sourceQuote === "forum");
    expect(forum.reason).not.toBe("The client wants this to stay as it is.");
  });
  it("counts for words the user picked", () => {
    const text = "Need a new site. Don't change our old mascot.";
    const at = text.indexOf("mascot");
    const picked = reduce(reviewOffline(text), { type: "cite", dimension: "content", span: [at, at + 6] } as never);
    expect(effectiveItems(picked).find((i) => i.sourceQuote === "mascot")).toMatchObject({ stays: true });
  });
  it.each(["Please don't change the logo", "We don't want a blog", "I do not need a shop"])("prints %s as written", (words) => expect(exclusionLine(words)).toBe(words));
  it("does not take a hyphen for a no", () => expect(exclusionLine("No-code builder")).toBe("Not included: No-code builder"));
});

describe("marks on lines that are not the user's", () => {
  const state = reviewOffline("Need a booking form for my salon. Don't include a blog or newsletter.");
  it("does not call the client's line settled because a refusal beside it was", () => {
    const out = settle(state, "newsletter", true);
    const part = JSON.parse(jsonReceipt(out, null)).confirmedScope.find((p: { part: string }) => p.part === "Features");
    expect(part).toEqual({ part: "Features", lines: ["Booking form"], addedByYou: false });
    expect(briefMarkdown(out)).not.toContain("Booking form (settled by you)");
  });
  it.each(["We don't want a blog.", "Please no pop-ups.", "There is no parking at our shop."])("does not star a sentence copied whole: %s", (line) => {
    const typed = reduce(reviewOffline(`Need a site. ${line} Thanks`), { type: "editBrief", id: "constraints", text: line });
    expect(row(typed, "constraints").own).toEqual([]);
  });
  it.each([
    ["We don't want a gallery without captions.", "gallery without captions"],
    ["Please skip the page with no prices.", "page with no prices"],
  ])("stars part of a refusal, even when that part has a no of its own: %s", (message, line) => {
    const typed = reduce(reviewOffline(`Need a site. ${message} Thanks`), { type: "editBrief", id: "features", text: line });
    expect(row(typed, "features").own).toEqual([line]);
  });
  it("stars a task on the checklist only when the user added it", () => {
    const item = foundItems(state).find((i) => i.sourceQuote === "booking form")!;
    const back = reduce(reduce(state, { type: "editCheck", id: item.id, text: "Form" }), { type: "editCheck", id: item.id, text: "Booking form" });
    expect(briefDocument(back).checklist).toEqual([{ text: "Booking form", done: false, own: false }]);
  });
});

describe("a refusal taken back", () => {
  const state = reviewOffline("Need a booking form for my salon. Don't include a blog.");
  const blog = foundItems(state).find((i) => i.sourceQuote === "blog")!;
  it("is no proof once the client asks for it after all", () => {
    const later: WorkspaceState = { ...state, answers: [{ id: "a1", to: "out-of-scope", question: "Is it in or out?", text: "Include it", dimension: blog.dimension, choice: "in", item: blog.id } as never] };
    expect(foundItems(later).find((i) => i.id === blog.id)).toMatchObject({ status: "Confirmed", exclusionFlag: false });
    expect(briefCitations(later)[blog.dimension].map((c) => c.itemId)).not.toContain(blog.id);
  });
  it("reaches the client marked, when the user took it in", () => {
    const said = askOf(settle(state, "blog", false))!.said.map((s) => s.text);
    expect(said).toContain("Blog (added by the sender)");
    expect(said).toContain("Booking form");
  });
});

describe("\u201cinclude it\u201d on words that say no", () => {
  const text = "Need a site for my salon. No blog.";
  const items = claims(text, ["features", "No blog"]);
  const start = reviewOffline(text);
  const state: WorkspaceState = { ...start, reviewed: { ...start.reviewed!, response: { ...start.reviewed!.response, items } } };
  const point = openPoints(state).find((p) => p.quote === "No blog")!;
  it("asks for the words instead of writing the refusal down", () => {
    const include = choicesFor(point).find((c) => c.label === "Include it")!;
    expect(include).toMatchObject({ id: "write", action: null });
    const written = reduce(state, { type: "override", id: point.id, status: "Confirmed", label: "A blog with news" });
    expect(row(written, "features").text).toContain("A blog with news");
    expect(row(written, "features").text).not.toContain("Not included");
    expect(row(written, "features").own).toEqual(["A blog with news"]);
    expect(checklistRows(written).map((r) => r.text)).toContain("A blog with news");
  });
});

describe("small wordings", () => {
  it.each(["We're not doing enough business online.", "We are not doing a great job online.", "We're not doing our best on Instagram."])("%s refuses nothing", (line) =>
    expect(foundItems(reviewOffline(`Need a new site. ${line}`)).filter((i) => i.exclusionFlag)).toEqual([]));
  it("still hears what they are not offering", () =>
    expect(foundItems(reviewOffline("Need a new site. We're not offering delivery yet.")).some((i) => i.exclusionFlag)).toBe(true));
  it.each(["The logo has already been designed by my cousin.", "The logo has been designed already.", "Our logo was already made by a friend."])("%s is taken care of", (line) =>
    expect(claims(`We need a site. ${line}`, ["deliverables", "logo"]).find((i) => i.sourceQuote === "logo")!.status).toBe("Unclear"));
  it.each(["When Karen is happy", "when everyone is happy", "once Asha's happy"])("finished: %s", (text) => expect(judgeAnswer("done-missing", text).status).toBe("Unclear"));
  it.each(["no limit", "unlimited"])("how many: %s", (text) => expect(judgeAnswer("added-1", text, "How many rounds of changes should the price include?").status).toBe("Unclear"));
});
