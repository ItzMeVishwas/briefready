import { describe, expect, it } from "vitest";
import type { DimensionId } from "@/lib/dimensions";
import { buildReview } from "@/lib/review";

/**
 * What an AI that says yes to everything would claim, and what the gate makes of it. The sentences are of the kinds
 * that fooled the engine when sixty messages it had never seen were run through it on 31 December 2026.
 */
function judged(text: string, quote: string, dimension: DimensionId = "features") {
  const { items } = buildReview(text, [{ dimension, claim: quote, status: "Confirmed", sourceQuote: quote }]);
  const at = text.indexOf(quote);
  const own = items.filter((i) => i.span && i.span[0] < at + quote.length && i.span[1] > at);
  return own.some((i) => i.status === "Confirmed") ? "Confirmed" : own.some((i) => i.exclusionFlag) ? "refused" : own.length > 0 ? "Unclear" : "absent";
}

describe("work that somebody else does, or that is done already", () => {
  it.each([
    ["Logo and menu cards please. Painting our builder is doing.", "Painting"],
    ["Packaging design is handled internally.", "Packaging design"],
    ["A4 flyer, both sides, printing we will manage", "printing"],
    ["Album prints we can get done ourselves.", "Album prints"],
    ["12 posts a month\n- reply to comments (we do this in-house)", "reply to comments"],
    ["12 posts a month\n- reply to comments (we do this in-house)", "reply to comments (we do this in-house)"],
    ["My aunt is putting together the album so you're off the hook there!", "album"],
    ["Our IT guy is setting up the server, you only do the app.", "server"],
    ["Floor plan has been done by the last agent.", "Floor plan"],
    ["the cake is ordered and the balloons my sister in law is bringing", "cake"],
    ["the cake is ordered and the balloons my sister in law is bringing", "balloons"],
    ["We'll take care of the hosting.", "hosting"],
    ["New website please. The logo design is already sorted.", "logo design"],
  ])("%s", (text, quote) => expect(judged(text, quote, "deliverables")).toBe("Unclear"));

  it.each([
    ["The menu page stays as it is.", "menu page"],
    ["Wine list stays how it is.", "Wine list"],
    ["The services page I'm happy with as it is.", "services page"],
    ["The annexes can stay in Portuguese.", "annexes"],
    ["Footer can remain unchanged.", "Footer"],
  ])("stays the way it is: %s", (text, quote) => expect(judged(text, quote, "deliverables")).toBe("Unclear"));

  it.each([
    ["We need a blog we can manage ourselves.", "blog"],
    ["A website we can update ourselves", "website"],
    ["Payments should be handled by Razorpay.", "Payments"],
    ["I want a booking form that is done in our colours.", "booking form"],
    ["The logo is done but needs redrawing as a vector.", "logo"],
    ["The menu stays open while you scroll.", "menu"],
    ["The chat button stays in the corner.", "chat button"],
    ["My team is getting a dashboard, please build it.", "dashboard"],
    ["Our customers are ordering by phone, so we need an order form.", "order form"],
  ])("is still a request: %s", (text, quote) => expect(judged(text, quote, "deliverables")).toBe("Confirmed"));
});

describe("later, or only if", () => {
  it.each([
    ["iPhone first. If it goes well we'd look at Android next year.", "Android"],
    ["An app for iPhone, Android maybe next year.", "Android"],
    ["Twilight shots only if the weather plays ball.", "Twilight shots"],
    ["An engagement shoot would be great if it's included in the package, otherwise we'll pass.", "engagement shoot"],
    ["One thing we keep going back and forth on is Spanish subtitles.", "Spanish subtitles"],
    ["If sales pick up we would consider a loyalty card.", "loyalty card"],
    ["My son was asking for mobile app also. I told him first let the website run for one year.", "mobile app"],
    ["my partner was saying we should do a voiceover but i think just music is fine", "voiceover"],
  ])("%s", (text, quote) => expect(judged(text, quote)).toBe("Unclear"));

  it.each([
    ["Please look at the checkout page, it is slow.", "checkout page"],
    ["We need a website for our wedding next year.", "website"],
    ["If a visitor pays, send a receipt by email.", "receipt by email"],
    ["My boss is asking for a dashboard.", "dashboard"],
  ])("is still a request: %s", (text, quote) => expect(judged(text, quote)).toBe("Confirmed"));
});

describe("what another product or supplier offers", () => {
  const rover = "We need an app to book dog walks. Rover has reviews and tipping, and that's part of why our clients left it.";
  const mindbody = "People should book classes online. MindBody does all this plus a branded app and email marketing, but it's $159 a month.";
  it.each([[rover, "reviews"], [rover, "tipping"], [mindbody, "branded app"], [mindbody, "email marketing"]])("%s: %s", (text, quote) =>
    expect(judged(text, quote)).toBe("Unclear"));
  it("does not take their price for this client's budget", () => expect(judged(mindbody, "$159 a month", "constraints")).toBe("Unclear"));
  it.each([
    ["I was quoted for hosting, maintenance and a CRM by another developer.", "hosting"],
    ["I was quoted for hosting, maintenance and a CRM by another developer.", "CRM"],
  ])("%s: %s", (text, quote) => expect(judged(text, quote)).toBe("Unclear"));
  it("does not take what they paid last year for this year's budget", () =>
    expect(judged("Last year we paid 40,000 for this.", "40,000", "constraints")).toBe("Unclear"));
  it("keeps what the client's own things should have", () => expect(judged("The app needs reviews and tipping, but it has to stay under $5,000.", "reviews")).toBe("Confirmed"));
});

describe("a number the client has replaced", () => {
  it("drops the first one", () => expect(judged("I said 5 posts a week, let's make it 3.", "5 posts a week", "deliverables")).toBe("Unclear"));
  it("takes the new date and leaves the old one", () => {
    const moved = "The launch moved, it was 10 june but now its 24 june.";
    expect(judged(moved, "24 june", "timeline")).toBe("Confirmed");
    expect(judged(moved, "10 june", "timeline")).toBe("Unclear");
    const shifted = "The deadline has moved from 3 May to 17 May.";
    expect(judged(shifted, "17 May", "timeline")).toBe("Confirmed");
    expect(judged(shifted, "3 May", "timeline")).toBe("Unclear");
  });
  it("still asks when two dates simply disagree", () => expect(judged("Launch on 3 May. It must be live by 17 May.", "17 May", "timeline")).toBe("Unclear"));
});

describe("refusals in other words", () => {
  it.each([
    ["Voting module committee has rejected.", "Voting module"],
    ["The venue bans drones near the church.", "drones"],
    ["We're steering clear of plastic windows this time.", "plastic windows"],
    ["dark theme chhodo, white rakho", "dark theme"],
    ["I was going to ask for video clips too but they're pointless now.", "video clips"],
    ["The vendor gave us an animated intro and some aerial shots of the harbor and the board hated both.", "animated intro"],
    ["The vendor gave us an animated intro and some aerial shots of the harbor and the board hated both.", "aerial shots"],
    ["My mum wanted matching outfits and a hair and makeup person, I've talked her out of it.", "matching outfits"],
    ["Landing page with a signup form and a countdown timer. Actually scrap the countdown bit.", "countdown timer"],
    ["The pond is being filled in.", "pond"],
  ])("%s: %s", (text, quote) => expect(judged(text, quote)).not.toBe("Confirmed"));

  it.each([
    ["dark theme chhodo, white rakho", "white"],
    ["Landing page with a signup form and a countdown timer. Actually scrap the countdown bit.", "signup form"],
    ["We want a gallery and a map. The old forum was a mess and everybody hated it.", "gallery"],
    ["Skip the blog part. We need a booking form.", "booking form"],
  ])("leaves the rest alone: %s: %s", (text, quote) => expect(judged(text, quote)).toBe("Confirmed"));
});

describe("a firm limit is not a refusal", () => {
  it.each<[string, string, DimensionId]>([
    ["The grant covers $6,500 and there's no wiggle room.", "$6,500", "constraints"],
    ["Budget is $6,500, no more.", "$6,500", "constraints"],
    ["Rs 40,000 and not a rupee more.", "Rs 40,000", "constraints"],
    ["It can't be later than 3 July.", "3 July", "timeline"],
    ["At the printer by 9 February or we lose the slot.", "by 9 February", "timeline"],
    ["Required without fail by Friday evening for the visa.", "by Friday evening", "timeline"],
    ["Please deliver without delay by 12 March.", "by 12 March", "timeline"],
    ["There's no contact form right now and we need one.", "contact form", "features"],
    ["Restaurant website with table booking, can't live without the booking part.", "table booking", "features"],
    ["It has to work on phones because most of our folks don't own a computer.", "work on phones", "constraints"],
    ["Real-time isn't essential, refreshed hourly will do.", "refreshed hourly", "features"],
    ["Farmers wont use all that and login should be by phone number.", "login should be by phone number", "features"],
  ])("%s", (text, quote, dimension) => expect(judged(text, quote, dimension)).toBe("Confirmed"));

  it.each<[string, string, DimensionId]>([
    ["We can't do 3 July.", "3 July", "timeline"],
    ["Not on 9 February please.", "9 February", "timeline"],
    ["There's no contact form and we don't want one.", "contact form", "features"],
    ["We can live without the blog.", "blog", "features"],
    ["You can lose the slider.", "slider", "features"],
    ["Drop the forum because our members don't use it.", "forum", "features"],
  ])("is one after all: %s", (text, quote, dimension) => expect(judged(text, quote, dimension)).toBe("refused"));
});

describe("a request that ends in a question", () => {
  const oneLine = "Hi need a website for my clinic, 5 pages max, need it by 3 May, how soon can you start?";
  it.each<[string, DimensionId]>([["5 pages max", "constraints"], ["by 3 May", "timeline"]])("keeps %s", (quote, dimension) =>
    expect(judged(oneLine, quote, dimension)).toBe("Confirmed"));
  it("still drops what is only asked", () => expect(judged("Need a logo. Can you start on 3 May?", "3 May", "timeline")).toBe("absent"));
  it.each([["How much for a logo and business cards?", "logo"], ["What would you charge for a wedding film?", "wedding film"]])("%s", (text, quote) =>
    expect(judged(text, quote, "deliverables")).toBe("Confirmed"));
  it("takes no extra for a request", () => expect(judged("How much extra for a blog?", "blog")).toBe("Unclear"));
});

describe("what another product has", () => {
  it.each<[string, DimensionId]>([["reviews", "content"], ["tipping", "features"]])("%s", (quote, dimension) =>
    expect(judged("Rover has reviews and tipping, and honestly that's part of why our clients left it.", quote, dimension)).toBe("Unclear"));
});
