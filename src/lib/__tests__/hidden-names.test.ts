import { describe, expect, it } from "vitest";
import { withoutModel } from "@/lib/fallback/asks";
import { maskPII } from "@/lib/pii/masker";
import { buildReview } from "@/lib/review";

/** Hiding a name protects a person. It must not change what the review finds. */
const found = (text: string) =>
  buildReview(text, withoutModel(text)).items.filter((i) => i.sourceQuote).map((i) => `${i.dimension}, ${i.status}${i.exclusionFlag ? ", flag" : ""}: ${i.sourceQuote}`);

describe("a hidden name", () => {
  it.each([
    "Asha Verma approves every page.",
    "Asha Verma will approve the designs.",
    "Asha Verma signs off.",
    "My husband Asha Verma will sign off.",
    "Asha Verma in marketing signs off the drafts.",
    "Asha Verma will send the photos by Monday.",
    "Asha Verma can provide the texts next week.",
    "Dr. Asha Verma has to approve the wording.",
    "It is done when Asha Verma approves it.",
    "Once Asha Verma has approved the proofs in writing we're done.",
    "It has to be approved by Asha Verma.",
    "Asha Verma has the logo and the photos.",
    "Asha Verma doesn't want a blog.",
    "Asha Verma already built the shop.",
    "Please don't call Asha Verma before Friday.",
    "Our designer Asha Verma makes the logo.",
    "Asha Verma needs a gallery too.",
  ])("does not change the review: %s", (line) => {
    const text = `Need a booking form for my salon. ${line}`;
    const hidden = maskPII(text, ["Asha Verma"]).masked;
    expect(hidden).toContain("[NAME_1]");
    expect(found(hidden)).toEqual(found(text).map((l) => l.replaceAll("Asha Verma", "[NAME_1]")));
  });

  it.each([
    ["Asha Verma in marketing signs off the drafts.", "Asha Verma in marketing signs off the drafts"],
    ["Sarah in customer support signs off.", "Sarah in customer support signs off"],
    ["My husband Asha Verma will sign off.", "My husband Asha Verma will sign off"],
  ])("quotes a name in full: %s", (line, quote) => {
    expect(found(`Need a booking form for my salon. ${line}`)).toContain(`responsibilities, Confirmed: ${quote}`);
  });

  it("keeps every quote at its place in the message, with more than nine names too", () => {
    const names = ["Asha", "Karen", "Omar", "Lena", "Ravi", "Mina", "Noor", "Paul", "Vera", "Zoe", "Ines"];
    const text = maskPII(`${names.slice(0, 10).join(", ")} say hi. Need a booking form. Ines approves every page.`, names).masked;
    const { items } = buildReview(text, withoutModel(text));
    const quotes = items.filter((i) => i.span);
    expect(quotes.map((i) => i.sourceQuote)).toContain("[NAME_11] approves every page");
    for (const i of quotes) expect(text.slice(...i.span!)).toBe(i.sourceQuote);
  });
  it("still proves a quote of the AI that has a label in it", () => {
    const text = "Need a booking form. [NAME_1] approves every page.";
    const { items } = buildReview(text, [{ dimension: "responsibilities", claim: "[NAME_1] approves", status: "Confirmed", sourceQuote: "[NAME_1] approves every page" }]);
    expect(items.find((i) => i.dimension === "responsibilities")).toMatchObject({ status: "Confirmed", sourceQuote: "[NAME_1] approves every page", label: "[NAME_1] approves every page" });
  });
  it("blocks a name nobody mentioned", () => {
    const text = "Need a booking form. [NAME_1] approves every page.";
    const { items } = buildReview(text, [{ dimension: "content", claim: "[NAME_2] sends photos", status: "Confirmed", sourceQuote: "[NAME_2] sends photos" }]);
    expect(items.find((i) => i.blockedClaim)?.blockedClaim).toBe("[NAME_2] sends photos");
  });
  it("leaves words alone that only look like a stand-in", () => {
    const text = "Need a Xnamebxx page. [NAME_1] approves every page.";
    for (const i of buildReview(text, withoutModel(text)).items.filter((i) => i.span)) expect(text.slice(...i.span!)).toBe(i.sourceQuote);
  });
});
