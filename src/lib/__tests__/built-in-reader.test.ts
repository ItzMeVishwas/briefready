import { describe, expect, it } from "vitest";
import type { DimensionId } from "@/lib/dimensions";
import { withoutModel } from "@/lib/fallback/asks";
import { buildReview } from "@/lib/review";

/** What the built-in rules find on their own, when no AI can be reached. */
const found = (text: string, dimension: DimensionId) =>
  buildReview(text, withoutModel(text)).items.filter((i) => i.dimension === dimension && i.status === "Confirmed").map((i) => i.sourceQuote);

describe("money the way people write it", () => {
  it.each([
    ["Modular kitchen please. 6 lakhs all in.", "6 lakhs"],
    ["Decor and lights, total 12 lakh.", "12 lakh"],
    ["Budget 22L incl. GST", "Budget 22L"],
    ["Budget strict 1.5 lakh", "1.5 lakh"],
    ["Our budget is 80,000 to 1 lakh.", "80,000 to 1 lakh"],
    ["Starting now, 12k per month.", "12k per month"],
    ["A tutor for my son. 500 per class", "500 per class"],
    ["20 hazaar budget", "20 hazaar"],
    ["Budget's 3,500.", "3,500"],
    ["fees upto 4000 per month ok", "4000 per month"],
    ["total 40000 tak", "total 40000"],
    ["Rs 15k/month", "Rs 15k/month"],
    ["$75 an episode", "$75 an episode"],
  ])("%s", (text, amount) => expect(found(text, "constraints").join(" | ")).toContain(amount));

  it.each(["We have 2 lakh users.", "About 300 orders per month.", "12k followers on Instagram", "A 5L water bottle label"])("is not every number: %s", (text) =>
    expect(found(text, "constraints")).toEqual([]));
});

describe("dates the way people write them", () => {
  it.each([
    ["Sales page please. Deadline is the 28th.", "the 28th"],
    ["Translate my CV. applying before 31st.", "before 31st"],
    ["Edit the episodes. Turnaround 48 hours.", "48 hours"],
    ["An app please. Demo in 3 weeks", "in 3 weeks"],
    ["A referral system by 1st of next month", "by 1st of next month"],
    ["The flyer has to go out within ten days.", "within ten days"],
  ])("%s", (text, date) => expect(found(text, "timeline").join(" | ")).toContain(date));
  it("leaves opening hours and lengths alone", () => expect(found("A 3 weeks old puppy. The course runs for 6 weeks.", "timeline")).toEqual([]));
});

describe("lists", () => {
  it.each<[string, string[]]>([
    ["Mobile app for our society. Modules: visitor entry, maintenance payment, notice board.", ["visitor entry", "maintenance payment", "notice board"]],
    ["Redo our website. Must have: sermon archive, event calendar, online giving.", ["sermon archive", "event calendar", "online giving"]],
    ["App for tiffin. Core is: order tiffin, pause tiffin.", ["order tiffin", "pause tiffin"]],
    ["App idea - split rent\n1. add flatmates\n2. add bills with photo\n3. settle by UPI", ["add flatmates", "add bills with photo", "settle by UPI"]],
    ["Office interior, Baner\n* reception desk\n* 16 workstations\n* pantry", ["reception desk", "16 workstations", "pantry"]],
  ])("%s", (text, things) => expect(found(text, "features")).toEqual(expect.arrayContaining(things)));

  it.each(["What we don't need: blog, forum, shop.", "We already have: logo, photos, texts.", "Not included\n- hosting\n- domain\n- copywriting", "My details: Priya, Pune, open 9 to 5."])("takes no wish from %s", (text) =>
    expect(found(text, "features")).toEqual([]));
});

describe("the thing itself, in other trades", () => {
  it.each([
    ["so basically i wanted a short video for our gym", "video"],
    ["can u do menu design for the cafe", "menu design"],
    ["can u make insta reels for my bakery, 2 per week", "insta reels"],
    ["Investor deck, 12 slides, by Friday.", "Investor deck"],
    ["Voiceover for explainer, 90 sec, female voice", "Voiceover"],
    ["Headshots for 22 staff at our Croydon office.", "Headshots"],
    ["Hi, we need four case studies written for our site.", "case studies"],
  ])("%s", (text, thing) => expect(found(text, "deliverables").join(" | ")).toContain(thing));
});

describe("a single word is not lifted out of its phrase", () => {
  it.each<[string, DimensionId, string]>([
    ["I search someone for make the translation of my menu.", "features", "search"],
    ["\u00a31,100 agreed on the phone.", "features", "phone"],
    ["We are a band and need a site. album drops 8/15", "deliverables", "album"],
    ["Reception with logo wall, and boxes with our logo", "deliverables", "logo"],
    ["I've got wireframes for a meditation app and need them in Figma.", "deliverables", "app"],
    ["We need a new one: services and a call button.", "features", "one"],
    ["Rewrite our menu. Need by noon tomorrow", "features", "by noon tomorrow"],
  ])("%s", (text, dimension, word) => expect(found(text, dimension).map((q) => q?.toLowerCase())).not.toContain(word));
});

describe("a chat copied from WhatsApp in the browser", () => {
  const chat = "[10:41 am, 03/02/2027] Meera: can u do menu design for the cafe\n[10:43 am, 03/02/2027] Meera: A4, printing we will manage\n[10:44 am, 03/02/2027] Ravi: ok, by 14 Feb";
  it("takes no date or promise out of the marks between the messages", () => {
    const quotes = buildReview(chat, withoutModel(chat)).items.map((i) => i.sourceQuote ?? "");
    expect(quotes.filter((q) => q.includes("10:4") || q.includes("03/02"))).toEqual([]);
    expect(quotes).toContain("14 Feb");
  });
});
