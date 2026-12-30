import { describe, expect, it } from "vitest";
import { maskPII, unmaskSpan, unmaskText } from "@/lib/pii/masker";

describe("PII guard", () => {
  it.each([
    "asha@example.com", "first.last+tag@mail.example.co.in",
    "+91 98765 43210", "98765 43210", "9876543210", "098765 43210",
    "(555) 123-4567", "555-123-4567", "+1 555.123.4567", "+44 20 7946 0958", "020 7946 0958",
    "0044 20 7946 0958",
  ])("masks %s", (value) => {
    const { masked, replacements } = maskPII(`Reach me at ${value} today`, []);
    expect(masked).toMatch(/^Reach me at \[(EMAIL|PHONE)_1\] today$/);
    expect(replacements[0].value).toBe(value);
  });

  it.each([
    "2026-01-15", "15/01/2026", "Budget 50,000", "500-1000 words", "Rs 150000", "10 pages by 12.30",
    "between 50000 60000", "order 123456789012345678901",
  ])("leaves %s alone", (text) => {
    expect(maskPII(text, []).masked).toBe(text);
  });

  it("masks custom names case-insensitively, whole words only, longest first", () => {
    const { masked } = maskPII("Glow Salon by asha. ASHA runs Glow, not Ashanti.", ["Asha", "Glow", "Glow Salon"]);
    expect(masked).toBe("[NAME_1] by [NAME_2]. [NAME_2] runs [NAME_3], not Ashanti.");
  });

  it("does not split a name that sits inside an email address", () => {
    expect(maskPII("asha@example.com is Asha", ["Asha"]).masked).toBe("[EMAIL_1] is [NAME_1]");
  });

  it("treats regex characters in names literally", () => {
    expect(maskPII("Ask A.B. (Pvt) or AxB", ["A.B. (Pvt)"]).masked).toBe("Ask [NAME_1] or AxB");
  });

  it("maps every untouched word back exactly, with tokens shorter and longer than the value", () => {
    const text = "Al wants a gallery. Mail a.very.long.address@subdomain.example.com, then a booking form, call +91 98765 43210 re logo";
    const mask = maskPII(text, ["Al"]);
    expect(mask.masked).not.toMatch(/example\.com|98765|\bAl\b/);
    for (const word of ["gallery", "booking form", "logo", "wants"]) {
      const s = mask.masked.indexOf(word);
      expect(unmaskSpan([s, s + word.length], mask.replacements)).toEqual([
        text.indexOf(word), text.indexOf(word) + word.length,
      ]);
    }
  });

  it("expands a span that starts, ends or sits inside a token to the whole value", () => {
    const text = "Hi Al bye";
    const { masked, replacements } = maskPII(text, ["Al"]);
    expect(masked).toBe("Hi [NAME_1] bye");
    for (const span of [[3, 11], [5, 8], [4, 11], [3, 9]] as [number, number][])
      expect(unmaskSpan(span, replacements)).toEqual([3, 5]);
    expect(unmaskSpan([0, masked.length], replacements)).toEqual([0, text.length]);
  });

  it("restores tokens in text, including token 10 versus token 1", () => {
    const names = Array.from({ length: 11 }, (_, i) => `Person${String.fromCharCode(65 + i)}`);
    const text = names.join(" ");
    const { masked, replacements } = maskPII(text, names);
    expect(unmaskText(masked, replacements)).toBe(text);
  });

  it.each(["Budget Rs 60000-75000", "Budget: 60000-75000", "budget is around 60000-75000", "Around \u20b960000-75000 total", "It is 60000-75000 rupees"])("does not take a price range for a phone number: %s", (text) => {
    expect(maskPII(text, []).masked).toBe(text);
  });

  it("still hides a phone number that follows a price", () => {
    expect(maskPII("Budget Rs 60000, call 98765 43210", []).masked).toBe("Budget Rs 60000, call [PHONE_1]");
  });

  it("never reuses a token the client typed literally", () => {
    const { masked } = maskPII("[EMAIL_1] is a label, mail a@b.co", []);
    expect(masked).toBe("[EMAIL_1] is a label, mail [EMAIL_2]");
  });
});

/** Found by a code review on 31 December 2026: rules that catch more numbers must leave these alone. */
describe("figures that only look like a phone number", () => {
  it.each([
    "Need a website. Budget \u20b9 60000  75000, launch 3 May.",
    "Budget \u20b9\u096c\u0966\u0966\u0966\u0966-\u096d\u096b\u0966\u0966\u0966",
    "7500 500 250 leaflets",
    "Banner sizes 90 1200 1800 px",
    "Sizes 9000 600 300 mm",
    "Rs 9500 000 000",
    "Sizes: 300  250  1200",
    "Open 0900  1700  2100",
  ])("%s", (text) => expect(maskPII(text, []).masked).toBe(text));

  it.each(["9876 543 210", "98 7654 3210", "98765  43210", "800 250 1200", "0207 946 0958", "\u096f\u096e\u096d\u096c\u096b \u096a\u0969\u0968\u0967\u0966"])("still hides %s", (number) =>
    expect(maskPII(`Call me on ${number} please`, []).masked).toBe("Call me on [PHONE_1] please"));
});
