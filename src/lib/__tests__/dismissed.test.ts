import { describe, expect, it } from "vitest";
import { withoutModel } from "@/lib/fallback/asks";
import { buildReview } from "@/lib/review";

/** The thing first, then a plain dismissal. Found on 31 December 2026 with ten new made-up requests. */
function judged(text: string, quote: string) {
  const { items } = buildReview(text, [{ dimension: "features", sourceQuote: quote, claim: quote, status: "Confirmed" }]);
  return items.find((i) => i.sourceQuote?.includes(quote))?.status;
}

describe("something dismissed in plain words is not Confirmed", () => {
  it.each([
    ["We ship only within India, so currency switcher is pointless.", "currency switcher"],
    ["Google Play is off the table for now.", "Google Play"],
    ["SMS reminders would be overkill.", "SMS reminders"],
    ["SMS reminders would be overkill.", "SMS reminders would be overkill"],
    ["The guest book idea got rejected by my fiance.", "guest book"],
    ["Comments should be switched off.", "Comments"],
    ["A members area is honestly just a waste of money.", "members area"],
    ["The forum was voted down by the committee.", "forum"],
    ["An app is out of the question this year.", "app"],
    ["A chatbot feels unnecessary.", "chatbot"],
    ["Pop-ups are a no-go.", "Pop-ups"],
    ["Ratings must be turned off, please.", "Ratings"],
    ["A chatbot would honestly be overkill for us.", "chatbot"],
    ["Loyalty cards got the thumbs down.", "Loyalty cards"],
    ["Multi-currency is more trouble than it's worth.", "Multi-currency"],
  ])("%s (%s)", (text, quote) => expect(judged(text, quote)).toBe("Unclear"));
});

describe("what only sounds like it stays Confirmed", () => {
  it.each([
    ["Notifications should be switched off at night.", "Notifications"],
    ["The hero video should be turned off on phones.", "hero video"],
    ["Show a message when a payment was rejected.", "payment"],
    ["Email us if a booking was declined.", "booking"],
    ["We need a calculator that says which steps are unnecessary.", "calculator"],
    ["Guests can switch off the music.", "switch off the music"],
    ["Our current site is useless on phones, please rebuild it.", "rebuild it"],
    ["Add a gallery, the slideshow is pointless.", "gallery"],
    ["Dark mode should be switched off by default.", "Dark mode"],
    ["Sound must be turned off until the visitor presses play.", "Sound"],
    ["The admin should see why an order was declined.", "order"],
    ["Our current checkout feels excessive, so please make a shorter one with card payment.", "card payment"],
    ["Printing is off the table at our shop but digital downloads are a must.", "digital downloads"],
  ])("%s (%s)", (text, quote) => expect(judged(text, quote)).toBe("Confirmed"));
});

describe("the built-in rules do not list the dismissal itself", () => {
  it.each(["Comments should be switched off.", "Ratings must be turned off.", "Tracking should be disabled."])("%s", (text) => {
    const { items } = buildReview(text, withoutModel(text));
    expect(items.filter((i) => i.status === "Confirmed").map((i) => i.sourceQuote)).toEqual([]);
  });
});
