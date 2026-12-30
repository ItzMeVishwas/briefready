import { describe, expect, it } from "vitest";
import type { DimensionId } from "@/lib/dimensions";
import { buildReview } from "@/lib/review";
import { nothingFound } from "@/lib/workspace/readiness";

/** Hindi in Latin letters puts "nahi" after the thing it refuses. Found on 31 December 2026. */
const SHOP = "bhai mujhe apni dukaan ke liye website chahiye, 5 page, online payment nahi chahiye, budget 40k, 15 january tak";
function judged(text: string, dimension: DimensionId, quote: string) {
  const { items } = buildReview(text, [{ dimension, sourceQuote: quote, claim: quote, status: "Confirmed" }]);
  const item = items.find((i) => i.dimension === dimension && i.sourceQuote?.includes(quote))!;
  return item.exclusionFlag ? "refused" : item.status;
}

describe("what follows a Hinglish refusal is not refused with it", () => {
  it.each<[string, DimensionId, string]>([
    [SHOP, "constraints", "budget 40k"],
    [SHOP, "timeline", "15 january"],
    ["Blog nahi chahiye, contact form chahiye.", "features", "contact form"],
    ["Blog aur newsletter nahi chahiye, gallery aur map chahiye", "features", "map"],
    ["Blog mat dalna, gallery aur contact form zaroor chahiye", "features", "contact form"],
    ["Website chahiye lekin blog nhi chahiye, booking form chahiye", "features", "booking form"],
    ["Gallery chahiye, blog nahi chahiye", "features", "Gallery"],
    ["Mujhe website chahiye, abhi blog nahi chahiye.", "deliverables", "website"],
    ["Blog mat karna sir, budget 25k hai", "constraints", "budget 25k"],
    [SHOP, "deliverables", "5 page"],
    [SHOP, "deliverables", "website"],
    ["Logo hai, blog nahi chahiye", "content", "Logo"],
    ["Contact form banao, blog nahi chahiye", "features", "Contact form"],
  ])("%s (%s: %s)", (text, dimension, quote) => expect(judged(text, dimension, quote)).toBe("Confirmed"));
});

describe("the thing itself stays refused, wherever it stands", () => {
  it.each<[string, DimensionId, string]>([
    [SHOP, "features", "online payment"],
    ["Blog aur newsletter nahi chahiye, gallery aur map chahiye", "features", "newsletter"],
    ["Mujhe nahi chahiye blog.", "features", "blog"],
    ["Nahi chahiye blog, newsletter ya forum.", "features", "newsletter"],
    ["Website chahiye. Abhi nahi chahiye online payment", "features", "online payment"],
    ["Blog mat dalna, gallery aur contact form zaroor chahiye", "features", "Blog"],
    ["Online payment nhi chahiye", "features", "Online payment"],
    ["Mujhe nhi chahiye chatbot", "features", "chatbot"],
    ["Website chahiye. Blog, nahi chahiye.", "features", "Blog"],
    ["Blog bilkul nahi chahiye, gallery chahiye", "features", "Blog"],
    ["Chat widget mat lagana", "features", "Chat widget"],
    ["Blog, newsletter nahi chahiye", "features", "Blog"],
    ["Website chahiye. Blog, newsletter aur forum nahi chahiye.", "features", "Blog"],
    ["Gallery chahiye, blog, forum nhi chahiye", "features", "blog"],
  ])("%s (%s: %s)", (text, dimension, quote) => expect(judged(text, dimension, quote)).toBe("refused"));
});

describe("what is said when nothing was found", () => {
  it("says the message has no request only when an AI has read it", () => {
    expect(nothingFound("openai/gpt-oss-120b").title).toBe("There is no request in this message");
  });
  it("says the built-in rules found none, and why that may be wrong, when no AI has", () => {
    const { title, body } = nothingFound("rules-only");
    expect(title).toBe("The built-in rules found no request");
    expect(body).toMatch(/English/);
  });
});
