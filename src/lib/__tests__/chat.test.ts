import { describe, expect, it } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { chatSpeakers } from "@/lib/gate/chat";
import { verifyProposals } from "@/lib/gate/verifier";
import { buildReview } from "@/lib/review";
import type { Proposal } from "@/lib/schema";

const claim = (dimension: Proposal["dimension"], quote: string): Proposal => ({ dimension, claim: quote, status: "Confirmed", sourceQuote: quote });

const ANDROID = "30/12/2026, 10:15 am - Priya: Hi, we need a website with 5 pages\n30/12/2026, 10:20 am - Arjun: Any date in mind?\n31/12/2026, 9:02 am - Priya: Before 14 February";
const IPHONE = "[30/12/2026, 10:15:12] Priya: Hi, we need a website with 5 pages\n[31/12/2026, 09:02:40] Priya: Before 14 February";

describe("when a chat message was sent is not a date for the project", () => {
  it.each([["Android", ANDROID], ["iPhone", IPHONE]])("%s: the built-in rules find the deadline and not the stamp", (_, text) => {
    const dates = buildReview(text, rulesOnly(text)).items.filter((i) => i.dimension === "timeline" && i.span);
    expect(dates.map((i) => [i.sourceQuote, i.status])).toEqual([["14 February", "Confirmed"]]);
  });

  it("blocks a model that quotes the stamp, and says why", () => {
    const [item] = verifyProposals(ANDROID, [claim("timeline", "30/12/2026")]).items;
    expect(item).toMatchObject({ status: "Missing", span: null, reason: "Blocked: this is when a message was sent, not a date for the project." });
  });

  it("still takes a date the client writes, even the same one", () => {
    const text = `${ANDROID}\n31/12/2026, 9:05 am - Priya: The sale starts 31/12/2026, be ready then`;
    expect(verifyProposals(text, [claim("timeline", "31/12/2026")]).items[0].status).toBe("Confirmed");
  });

  it("leaves a line that only starts with a date alone", () => {
    expect(verifyProposals("30/12/2026 is our launch date", [claim("timeline", "30/12/2026")]).items[0].status).toBe("Confirmed");
  });
});

describe("noticing a chat between two people", () => {
  it.each([
    ["WhatsApp on Android", ANDROID, ["Priya", "Arjun"]],
    ["names alone", "Priya: we need a website\nMe: I can add a shop\nPriya: let me think", ["Priya", "Me"]],
    ["a phone number instead of a name", "30/12/2026, 10:15 - +91 98765 43210: hello\n30/12/2026, 10:16 - Me: hi", ["+91 98765 43210", "Me"]],
  ])("%s", (_, text, names) => expect(chatSpeakers(text)).toEqual(names));

  it.each([
    ["one person", IPHONE],
    ["a plain message", "Hey, need a landing page for my salon ASAP."],
    ["headings", "Pages: Home, About\nBudget: 40k\nDeadline: 14 March"],
    ["headings that repeat", "Page 1: Home\nPage 2: About"],
    ["an email", "From: Priya\nTo: Arjun\nSubject: Website\n\nWe need a website."],
  ])("stays quiet for %s", (_, text) => expect(chatSpeakers(text)).toEqual([]));
});
