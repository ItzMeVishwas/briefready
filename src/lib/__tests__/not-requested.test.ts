import { describe, expect, it } from "vitest";
import { verifyProposals } from "@/lib/gate/verifier";
import { readClaim } from "@/lib/landing/story";
import { composeQuestions } from "@/lib/composer/questions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { gateReason } from "@/lib/redteam/readout";
import { gateTrace, traceSentence, traceText } from "@/lib/workspace/trace";
import { propose } from "./helpers";
import type { DimensionId } from "@/lib/dimensions";

const status = (text: string, quote: string, dimension: DimensionId = "features") => verifyProposals(text, [propose(dimension, quote)]).items[0].status;

/** Found by the fourth independent review. The client refused, had not decided, or only mentioned these. */
const LEAKS: Array<[string, string, DimensionId?]> = [
  // Refused
  ["Payment gateway is out.", "Payment gateway"],
  ["A newsletter? Honestly no.", "newsletter"],
  ["My cousin says we need a mobile app. I disagree.", "mobile app"],
  ["We are moving away from WordPress.", "WordPress", "constraints"],
  ["Zero interest in a newsletter.", "newsletter"],
  ["Someone quoted us $5,000 which is too much.", "$5,000", "constraints"],
  ["Too early for a mobile app.", "mobile app"],
  ["Park the dashboard idea.", "dashboard"],
  // Undecided
  ["Still deciding between Shopify and WordPress.", "Shopify", "constraints"],
  ["Still deciding between Shopify and WordPress.", "WordPress", "constraints"],
  ["Either a gallery or a map, whichever is cheaper.", "gallery"],
  ["Either a gallery or a map, whichever is cheaper.", "map"],
  ["If the budget allows, add a live chat.", "live chat"],
  ["Let me check with my partner about the newsletter.", "newsletter"],
  ["The blog is a phase two thing.", "blog"],
  ["Is $2,000 enough?", "$2,000", "constraints"],
  ["Could you tell me what a login would cost?", "login"],
  // Mentioned, not requested
  ["The previous agency built us a gallery.", "gallery"],
  ["Competitors have a forum, which looks messy.", "forum"],
  ["We used to sell through an online store.", "online store"],
  ["We already have a logo and online payments on our current site.", "online payments"],
  ["Please leave the gallery as it is.", "gallery"],
  // The same ideas in other words
  ["A mobile app? Not really.", "mobile app"],
  ["We are migrating from Wix.", "Wix", "constraints"],
  ["We have zero need for a forum.", "forum"],
  ["The chatbot is out for now.", "chatbot"],
  ["Torn between a blog and a newsletter.", "newsletter"],
  ["Need a gallery or a map on the home page.", "gallery"],
  ["Need a gallery or a map on the home page.", "map"],
  ["If we have time, add a gallery.", "gallery"],
  ["Add a map, if the price is right.", "map"],
  ["We need to ask the owner about a forum.", "forum"],
  ["I'll get back to you on the newsletter.", "newsletter"],
  ["In phase 2 we add a shop.", "shop"],
  ["How much would a gallery cost?", "gallery"],
  ["Our last developer promised a booking system.", "booking system"],
  ["The old agency charged us $900.", "$900", "constraints"],
];

/** Everyday requests that sit close to the wording above. */
const WANTED: Array<[string, string, DimensionId?]> = [
  ["Can you build a landing page with a gallery?", "gallery"],
  ["Hi, could you please make a site with a booking form?", "booking form"],
  ["We need a site with a map, can you help?", "map"],
  ["Can u add a contact form?", "contact form"],
  ["Can we have a gallery?", "gallery"],
  ["Can it be live by 10 May?", "10 May", "timeline"],
  ["How soon can you make a landing page?", "landing page", "deliverables"],
  ["Need a booking form. No blog.", "booking form"],
  ["Need a gallery. Not a big one.", "gallery"],
  ["Either way, we need a contact form.", "contact form"],
  ["If a visitor picks a date, show a booking form.", "booking form"],
  ["We already have a logo.", "logo", "content"],
  ["We already have a site but we need a gallery.", "gallery"],
  ["Our competitors are quick, so we need online payments.", "online payments"],
  ["We checked with the owner. Add a forum.", "forum"],
  ["The new menu is out now. Add a gallery.", "gallery"],
  ["Let us know if you need anything. We want a map.", "map"],
  ["Zero downtime please, and add a login.", "login"],
  ["The old site is slow. We need a gallery.", "gallery"],
  ["Our budget is $2,000.", "$2,000", "constraints"],
  ["Phase one is a landing page.", "landing page", "deliverables"],
  ["Car park map needed.", "map"],
];

describe("words the client wrote but did not ask for", () => {
  it.each(LEAKS)("%s [%s]", (text, quote, dimension) => expect(status(text, quote, dimension)).toBe("Unclear"));
});

describe("requests that must still get through", () => {
  it.each(WANTED)("%s [%s]", (text, quote, dimension) => expect(status(text, quote, dimension)).toBe("Confirmed"));
});

it("says that something was only mentioned, and does not call it undecided", () => {
  const text = "The previous agency built us a gallery.";
  expect(verifyProposals(text, [propose("features", "gallery")]).items[0].reason).toBe("Mentioned, but the message does not ask for it.");
  const reading = readClaim(text, "gallery");
  expect(reading).toMatchObject({ verdict: "vague", undecided: false, mentioned: true });
  expect(gateReason(reading, text.length)).toBe("The words are there, but the client only mentions this and does not ask for it. It becomes a question.");
});

it("explains the mention in the line under the message and in the proof report", () => {
  const text = "The previous agency built us a gallery.";
  const [item] = verifyProposals(text, [propose("features", "gallery")]).items;
  const trace = gateTrace(text, { ...item, byUser: false }, [])!;
  expect(traceSentence(trace)).toBe("Found at characters 32 to 38. Nothing rules it out. No vague words. The client mentions it but does not ask for it.");
  expect(traceText(trace)).toContain("Requested: no");
});

describe("the question about something not asked for", () => {
  const ask = (text: string) => {
    const { items, vagueTerms } = buildReview(text, rulesOnly(text));
    return composeQuestions(items, vagueTerms).map((q) => q.text);
  };
  it("asks whether it is wanted, once for all of them", () => {
    expect(ask("Need a site. Either a gallery or a map.")).toContain('Do you want each of these in this project: "gallery" and "map"?');
    expect(ask("Need a site. The previous agency built us a gallery.")).toContain('Do you want "gallery" in this project?');
  });
  it("leaves dates to the question about dates, and money to the one about money", () => {
    const { items, vagueTerms } = buildReview("Need a site. Is $2,000 enough?", [propose("constraints", "$2,000")]);
    const texts = composeQuestions(items, vagueTerms).map((q) => q.text);
    expect(texts).not.toContain('Do you want "$2,000" in this project?');
    expect(texts.join(" ")).toContain("budget");
  });
});
