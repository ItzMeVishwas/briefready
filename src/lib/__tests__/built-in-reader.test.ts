import { describe, expect, it } from "vitest";
import type { DimensionId } from "@/lib/dimensions";
import { composeQuestions } from "@/lib/composer/questions";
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

describe("who does what", () => {
  it.each([
    ["Eight case studies, based on a call which our editors will schedule.", "our editors will schedule"],
    ["A dashboard please. Our office manager sets up the server.", "Our office manager sets up the server"],
    ["A leaflet. Text will be provided by Dr. Rao.", "Text will be provided by Dr. Rao"],
    ["Three reels a week, I'll film them on my phone and you edit.", "I'll film them on my phone"],
    ["Show notes for a weekly show. I record and upload myself.", "I record and upload myself"],
    ["Garden plans please. We'd do the planting ourselves.", "We'd do the planting ourselves"],
  ])("%s", (text, who) => expect(found(text, "responsibilities").join(" | ")).toContain(who));
  it.each(["We can take orders online today.", "I can pay $500.", "We'll see.", "People should be able to book it themselves."])("takes no promise from %s", (text) =>
    expect(found(text, "responsibilities")).toEqual([]));
});

describe("what is there already", () => {
  it.each([
    ["Cut it to ten minutes. Footage is on a Drive link.", "Footage is on a Drive link"],
    ["Rewrite our menu. Doc attached.", "Doc attached"],
    ["Investor deck. Content is 90% there in a Google Doc.", "Content is 90% there in a Google Doc"],
    ["A brochure. Photos are ready.", "Photos are ready"],
  ])("%s", (text, what) => expect(found(text, "content").join(" | ")).toContain(what));
  it("does not take what is missing for ready", () => expect(found("A brochure. Photos are not ready.", "content")).toEqual([]));
});

describe("sizes, counts and formats", () => {
  it.each([
    ["Flyer for our fair, A5, double sided.", "A5, double sided"],
    ["Subtitles for our videos. SRT files.", "SRT files"],
    ["A sales page, roughly 1,500 words.", "roughly 1,500 words"],
    ["Investor deck, 12 slides, by 4 May.", "12 slides"],
    ["Voiceover, 90 sec, female voice. 2 revisions.", "2 revisions"],
    ["Brochure. Delivery as print-ready PDF.", "print-ready PDF"],
  ])("%s", (text, size) => expect(found(text, "constraints").join(" | ")).toContain(size));
  it.each([["Translate our menu, French to English and Spanish.", "French to English and Spanish"], ["Invitation with text in Urdu and English.", "in Urdu and English"]])("%s", (text, languages) =>
    expect(found(text, "features").join(" | ")).toContain(languages));
  it("does not count what the client already does", () => expect(found("We have been here 12 years and served 4,000 people.", "constraints")).toEqual([]));
});

describe("how it is finished", () => {
  it.each([
    ["Investor deck. Approved when both founders say yes.", "Approved when both founders say yes"],
    ["Sales page. It's good to go once I've read it aloud.", "good to go once I've read it aloud"],
  ])("%s", (text, done) => expect(found(text, "done").join(" | ")).toContain(done));
});

describe("things on paper", () => {
  it.each([["How much for a logo and business cards?", ["logo", "business cards"]], ["I need a logo. Also stickers for the van.", ["logo", "stickers"]], ["Letterhead and visiting cards please.", ["Letterhead", "visiting cards"]]] as Array<[string, string[]]>)("%s", (text, things) =>
    expect(found(text, "deliverables")).toEqual(expect.arrayContaining(things)));
});

describe("a clinic's long email", () => {
  const PAGES = "We think we need these pages: Home, About the Team (we are six physios plus reception), Treatments, Prices, and Contact.";
  it("keeps a page name with its brackets, and files pages as pages", () => {
    expect(found(PAGES, "deliverables")).toEqual(expect.arrayContaining(["Home", "About the Team (we are six physios plus reception)", "Treatments", "Prices", "Contact"]));
    expect(found(PAGES, "features")).toEqual([]);
  });
  it("does not ask which pages the website has", () => {
    const text = `Here is what we have in mind for the new website. ${PAGES}`;
    const { items, vagueTerms } = buildReview(text, withoutModel(text));
    expect(composeQuestions(items, vagueTerms).map((q) => q.text).join(" ")).not.toContain("Which pages");
  });
  it.each<[string, DimensionId]>([
    ["Two rounds should be plenty.", "features"],
    ["It needs to link to that rather than being a separate system.", "features"],
    ["Each treatment should have its own page.", "features"],
    ["Thanks for the call on Tuesday.", "timeline"],
    ["It was good to meet you on Friday.", "timeline"],
    ["We had a photographer in last autumn.", "deliverables"],
  ])("takes no wish from: %s", (text, dimension) => expect(found(text, dimension)).toEqual([]));
  it.each<[string, DimensionId, string]>([
    ["We need it on Tuesday.", "timeline", "on Tuesday"],
    ["Can we have a photographer on Friday?", "deliverables", "photographer"],
    ["I will collect feedback from the team and send you one list per round.", "responsibilities", "I will collect feedback from the team"],
  ])("still takes: %s", (text, dimension, words) => expect(found(text, dimension).join(" | ")).toContain(words));
});
