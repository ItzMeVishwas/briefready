import { describe, expect, it } from "vitest";
import { askOf } from "@/lib/answers/ask";
import { judgeAnswer } from "@/lib/answers/judge";
import { replyText } from "@/lib/answers/link";
import { briefHtml, formatBrief } from "@/lib/composer/brief";
import { briefMarkdown } from "@/lib/composer/exports";
import { proofReport } from "@/lib/composer/proof-report";
import { withoutModel } from "@/lib/fallback/asks";
import { reviewOffline } from "@/lib/landing/story";
import { buildReview } from "@/lib/review";
import { checkShared, sharedBrief } from "@/lib/share/shared-brief";
import { briefDocument, checklistRows, questionRows, reduce, type WorkspaceState } from "@/lib/workspace/state";
import { choicesFor, neither, openPoints } from "@/lib/workspace/walkthrough";

/** Somebody who builds exhibition stands, on a lying tablet, and then without a mouse. 31 December 2026. */
const alone = (text: string) => buildReview(text, withoutModel(text)).items;
const saidIn = (s: WorkspaceState, part: string) => askOf(s)!.said.filter((l) => l.part === part).map((l) => l.text);
const edit = (s: WorkspaceState, id: string, text: string) => reduce(s, { type: "editBrief", id, text } as never);

describe("one brief, the same everywhere", () => {
  const state = reviewOffline("Need a booking form and a gallery for my salon. Make it modern.");
  it("shows the client what the user corrected", () => {
    const before = saidIn(state, "features");
    expect(before).toContain("Booking form");
    const after = saidIn(edit(state, "features", "Booking form with deposit payment\nGallery"), "features");
    expect(after).toEqual(["Booking form with deposit payment (added by the sender)", "Gallery"]);
  });
  it("shows nothing for a part the user took back", () => expect(saidIn(edit(state, "features", "To be confirmed"), "features")).toEqual([]));
  it("still fits into a link when somebody writes a lot", () => {
    const long = edit(state, "features", Array.from({ length: 120 }, (_, i) => `Line ${i} ${"x".repeat(1_600)}`).join("\n"));
    expect(askOf(long)!.said.length).toBeLessThanOrEqual(80);
    expect(Math.max(...askOf(long)!.said.map((l) => l.text.length))).toBeLessThanOrEqual(1_500);
  });
  it("words the checklist as the brief does", () => {
    const changed = edit(state, "features", "Booking form with deposit payment\nGallery");
    expect(checklistRows(changed).map((r) => r.text)).toEqual(["Booking form with deposit payment", "Gallery"]);
    expect(checklistRows(edit(state, "features", "Gallery")).map((r) => r.text)).toEqual(["Gallery"]);
    // More lines than before: nobody can tell which of them is which.
    expect(checklistRows(edit(state, "features", "Booking form\nGallery\nMap")).map((r) => r.text)).toEqual(["Booking form", "Gallery"]);
    expect(checklistRows(edit(state, "features", "Everything we talked about")).map((r) => r.text)).toEqual(["Booking form", "Gallery"]);
  });
  it("leaves a task alone that was worded on the checklist itself", () => {
    const form = checklistRows(state).find((r) => r.text === "Booking form")!;
    const both = edit(reduce(state, { type: "editCheck", id: form.id, text: "Form" }), "features", "Booking form with deposit payment\nGallery");
    expect(checklistRows(both).map((r) => r.text)).toEqual(["Form", "Gallery"]);
  });
});

describe("a line copied from the message into the brief", () => {
  const state = reviewOffline("Need a booking form for my salon. Sarah in marketing signs off the artwork. No blog please.");
  it("is proven in the link too", () => {
    const typed = edit(state, "responsibilities", "Sarah in marketing signs off the artwork\nI send weekly updates");
    const lines = checkShared(sharedBrief(typed)!).parts.find((p) => p.id === "responsibilities")!.lines;
    expect(lines.map((l) => l.proof)).toEqual(["found", "sender"]);
  });
  it("is not proven when the client refused it", () => {
    const typed = edit(state, "features", "Booking form\nBlog");
    const lines = checkShared(sharedBrief(typed)!).parts.find((p) => p.id === "features")!.lines;
    expect(lines.map((l) => l.proof)).toEqual(["found", "sender"]);
  });
  it("says that a line by hand can be the client's point in other words", () =>
    expect(formatBrief(briefDocument(edit(state, "features", "Form for bookings")))).toMatch(/does not say them\. Some may be the client's points in other words\.$/));
});

describe("a word the user left off", () => {
  const start = reviewOffline("Need a booking form for my salon. Don't include a blog or newsletter.");
  const blog = openPoints(start).find((p) => p.kind === "exclusion")!;
  const state = reduce(start, neither(blog)[0].action!);
  it("is still in the message, and the proof report says who left it off", () => {
    const report = proofReport(state, null);
    expect(report).toContain("- “blog”, characters 51 to 54. You left it off the brief.");
    expect(report.split("### Deliverables / Pages")[1].split("###")[0]).not.toContain("Not in the message");
  });
  it("is no gap in the client's message in the exports", () => {
    expect(briefMarkdown(state)).toContain("- **Deliverables / Pages:** left off by you");
    expect(briefMarkdown(state)).toContain("- **Timeline / Dates:** not in the message");
  });
});

describe("neither in nor out", () => {
  const state = reviewOffline("Need a booking form for my salon. Don't include a blog.");
  const point = openPoints(state).find((p) => p.kind === "exclusion")!;
  const [drop] = neither(point);
  it("can be left off the brief", () => {
    expect(drop).toMatchObject({ id: "drop", label: "Neither, leave it off the brief" });
    const off = reduce(state, drop.action!);
    expect(formatBrief(briefDocument(off)).toLowerCase()).not.toContain("blog");
    expect(questionRows(off).map((q) => q.text).join(" ")).not.toContain("blog");
    expect(openPoints(off).find((p) => p.id === point.id)?.decision).toBe("settled");
  });
  it("is offered only where the question is in or out", () => {
    expect(choicesFor(point).map((c) => c.id)).not.toContain("drop");
    for (const p of openPoints(state).filter((p) => p.kind !== "exclusion")) expect(neither(p)).toEqual([]);
  });
});

describe("a message about a stand, read without an AI", () => {
  const text = `As discussed on the phone, we want an exhibition stand for the Northern Food Show. It needs to be 6m x 3m with a tasting counter.
We don't want any video screens this time, last year they were a nightmare.
We will send you the product photos and the new logo by the end of January. Sarah in marketing signs off the artwork, not me.`;
  const items = alone(text);
  const quotes = (d: string) => items.filter((i) => i.dimension === d && i.sourceQuote).map((i) => i.sourceQuote);
  it("files the stand as the thing to make", () => expect(quotes("deliverables")).toEqual(["exhibition stand"]));
  it("does not ask about a remark", () => expect(items.some((i) => /nightmare/.test(i.sourceQuote ?? ""))).toBe(false));
  it("quotes whole sentences about who does what", () => {
    expect(quotes("responsibilities")).toContain("We will send you the product photos and the new logo by the end of January");
    expect(quotes("responsibilities")).toContain("Sarah in marketing signs off the artwork");
  });
  it("leaves a feature a feature when the thing to make has a name", () =>
    expect(alone("Need a website for my salon. We want a loyalty card.").filter((i) => i.dimension === "deliverables").map((i) => i.sourceQuote)).toEqual(["website"]));
});

describe("answers", () => {
  it("lists what the client is not sure about", () => {
    const text = replyText({ ref: "x", answers: [{ id: "a", question: "Which pages?", text: "Home", thing: null, choice: null }] }, "https://x.test/#a1.abcdefgh", ["How will you pay?"]);
    expect(text).toContain("Not sure yet:\n- How will you pay?");
    expect(text.indexOf("Not sure yet")).toBeLessThan(text.indexOf("https://"));
    expect(replyText({ ref: "x", answers: [{ id: "a", question: "Q", text: "A", thing: null, choice: null }] }, null)).not.toContain("Not sure yet");
  });
  it.each(["asap", "ASAP please", "as soon as possible"])("%s is no answer to what should be made", (text) => {
    const verdict = judgeAnswer("deliverables-missing", text, "What exactly should we make or do for you?");
    expect(verdict).toMatchObject({ status: "Unclear" });
    expect(verdict.nudge).toContain("about something else");
  });
});

describe("the brief on the clipboard", () => {
  const state = reviewOffline("Need a booking form & a gallery for my salon. Don't include a blog.");
  const html = briefHtml(briefDocument(state));
  it("has headings and lists for an email", () => {
    expect(html).toContain("<h2>Project brief</h2>");
    expect(html).toMatch(/<li>Booking form<\/li>/);
    expect(html).not.toMatch(/\*\*|##|- \[/);
  });
  it("carries nothing the client typed as markup", () => {
    const typed = briefHtml(briefDocument(edit(state, "features", `<img src=x onerror="alert(1)"> & more`)));
    expect(typed).not.toContain("<img");
    expect(typed).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; more");
  });
  it("says the same as the text", () => {
    const words = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/[#*\[\]-]|\bx\b/g, " ").replace(/\s+/g, " ").trim();
    expect(words(html)).toBe(words(formatBrief(briefDocument(state))));
  });
});

