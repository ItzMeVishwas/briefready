import { describe, expect, it } from "vitest";
import { auditBrief, auditNote, auditText, MOST_AUDITED, type AuditLine } from "@/lib/audit/audit";
import { exampleBrief } from "@/lib/audit/example";
import { asksAbout, briefPrompt, questionFor, questionForAll } from "@/lib/audit/next";
import { SAMPLES } from "@/lib/samples";

const SALON = SAMPLES[1].text;
const NO_BLOG = SAMPLES[3].text;
const one = (message: string, line: string): AuditLine => {
  const { lines } = auditBrief(message, line);
  expect(lines).toHaveLength(1);
  return lines[0];
};

describe("one line of an AI's brief, held against the client's message", () => {
  it("finds a line the client wrote, and says where", () => {
    const line = one(SALON, "- Booking form");
    expect(line.verdict).toBe("found");
    const at = line.parts.find((p) => p.at)!.at!;
    expect(SALON.slice(...at)).toBe("booking form");
  });

  it.each([
    ["Online payments with Stripe", "none"],
    ["User accounts and password reset", "none"],
    ["Booking form with SMS reminders", "partly"],
    ["Mobile-friendly landing page", "scattered"],
    ["ASAP", "vague"],
    ["Launch date: to be confirmed", "open"],
    ["Budget: not specified", "open"],
    ["Timeline: TBD", "open"],
  ])("%s: %s", (line, verdict) => {
    expect(one(SALON, line).verdict).toBe(verdict);
  });

  it("names exactly the words the client never wrote", () => {
    expect(one(SALON, "Landing page with online payments and a gallery").missing).toEqual(["online payments and a gallery"]);
    expect(one(SALON, "Five pages with a booking form in three languages").missing).toEqual(["Five", "three languages"]);
    expect(one(SALON, "Booking form").missing).toEqual([]);
  });

  it("puts the line back together from its parts", () => {
    const text = "The landing page \u2014 clean, mobile-friendly & fast \u2014 with a booking form.";
    expect(one(SALON, text).parts.map((p) => p.text).join("")).toBe(text);
  });

  it("does not count the small words and the way briefs talk", () => {
    expect(one(SALON, "The client needs a landing page.").verdict).toBe("found");
    expect(one(SALON, "The project should include a booking form").verdict).toBe("found");
  });

  it("reads singular and plural, a hyphen, and a number in words as the same word", () => {
    expect(one("We need five course pages and testimonials.", "5 course page").verdict).toBe("found");
    expect(one("We need 5 course pages.", "Five course pages").verdict).toBe("found");
    expect(one(SALON, "Mobile friendly").verdict).toBe("found");
    expect(one("The budget is Rs 50000", "Budget: 50,000").verdict).toBe("found");
  });

  it("does not take one number for another", () => {
    expect(one("We need 15 pages", "5 pages").missing).toEqual(["5 pages"]);
    expect(one(SALON, "Timeline: 4 weeks").missing).toEqual(["4 weeks"]);
    expect(one("Budget is $15,000", "Budget: $5,000").verdict).toBe("none");
  });

  it("knows a page called About from the small word", () => {
    expect(one(SALON, "Home and About page").missing).toEqual(["Home and About"]);
    expect(one(SALON, "About page").missing).toEqual(["About"]);
    expect(one("We need 5 pages", "About 5 pages").verdict).toBe("found");
  });

  it("does not call the verb of an order made up", () => {
    expect(one(SALON, "Build a landing page").verdict).toBe("found");
    expect(one(SALON, "Create and develop a booking form").verdict).toBe("found");
  });

  it("does not treat words that only share a beginning as the same", () => {
    expect(one("Add a contact form", "Contactless payments").verdict).toBe("none");
  });
});

describe("what the client ruled out", () => {
  it("is caught when the AI put it back in", () => {
    const line = one(NO_BLOG, "Blog with categories and search");
    expect(line.verdict).toBe("refused");
    expect(line.refused).toBe("blog");
  });

  it("is only what the no is about, never the next thing the client gives", () => {
    const BAKERY = "Hi, I run a bakery. Need 4 product pages and a cake order form by 20 January. No online payment please, budget is 40,000.";
    const budget = one(BAKERY, "Budget: 40,000");
    expect(budget.verdict).toBe("vague");
    expect(budget.reason).toBe("Your client wrote this right after a \u201cno\u201d. Ask which of the two it is.");
    expect(one("We don't want a blog, we need a shop", "Shop").verdict).not.toBe("refused");
    expect(one("No blog but a newsletter", "Newsletter").verdict).not.toBe("refused");
    expect(one("No blog, online shop or forum please", "Shop").verdict).toBe("refused");

    const line = one(BAKERY, "Cake order form with online payment");
    expect(line.verdict).toBe("refused");
    expect(line.parts.filter((p) => p.at).map(({ text, refused }) => [text, refused])).toEqual([["Cake order form", false], ["online payment", true]]);
  });

  it("is fine when the AI also leaves it out", () => {
    expect(one(NO_BLOG, "No blog").verdict).toBe("found");
    expect(one(NO_BLOG, "Blog and newsletter are not included").verdict).not.toBe("refused");
    const { lines } = auditBrief(NO_BLOG, "## Out of scope\n- Blog\n- Newsletter\n\n## Scope\n- Newsletter signup");
    expect(lines.map((l) => l.verdict)).toEqual(["found", "found", "refused"]);
  });

  it("does not let the AI rule out what the client asked for", () => {
    const line = one(NO_BLOG, "No booking form");
    expect(line.verdict).toBe("none");
    expect(line.denied).toBe(true);
  });
});

describe("numbers nobody gave", () => {
  it("lists every amount, count and duration that is not in the message", () => {
    const { figures } = auditBrief(SALON, "Budget: $2,500\nTimeline: 4 weeks, with two review rounds\n5 pages\nBooking form\nLaunch next week");
    expect(figures).toEqual(["$2,500", "4 weeks", "two review rounds", "5 pages"]);
  });

  it("leaves out a number the client gave", () => {
    expect(auditBrief("We need 5 pages by 12 March, budget $2,500", "5 pages\nBudget of $2,500\nReady by 12 March").figures).toEqual([]);
  });

  it("does not read the numbers of a list as claims", () => {
    expect(auditBrief(SALON, "1. Landing page\n2. Booking form\n3) Mobile-friendly").figures).toEqual([]);
  });
});

describe("a whole brief as an AI chat hands it over", () => {
  const DRAFT = `Sure! Here's a project brief based on the message:

# Project Brief: Salon Website

## 1. Deliverables
- **Landing page** with hero, services and gallery
- Booking form

**Timeline:** 4 weeks
| Item | Detail |
|------|--------|
| Budget | $2,500 |

---
Let me know if you'd like any changes!`;
  const audit = auditBrief(SALON, DRAFT);

  it("finds nothing to judge in a greeting", () => {
    expect(auditBrief(SALON, "Hello! How can I help?").lines).toEqual([]);
    expect(one(SALON, "Thank you page after booking").verdict).toBe("partly");
    expect(auditBrief(SALON, "Thanks for sharing. What would you like to change?").lines).toEqual([]);
  });

  it("judges the claims and leaves headings, rules and small talk alone", () => {
    expect(audit.lines.map((l) => [l.section, l.label, l.text])).toEqual([
      [null, "Project Brief", "Salon Website"],
      ["Deliverables", null, "Landing page with hero, services and gallery"],
      ["Deliverables", null, "Booking form"],
      ["Deliverables", "Timeline", "4 weeks"],
      ["Deliverables", "Budget", "$2,500"],
    ]);
  });

  it("counts every line once", () => {
    expect(Object.values(audit.counts).reduce((a, b) => a + b, 0)).toBe(audit.lines.length);
    expect(audit.counts).toMatchObject({ found: 1, partly: 2, none: 2 });
  });

  it("judges two sentences on one line apart", () => {
    const { lines } = auditBrief(SALON, "We need a booking form. Payments go through Stripe.");
    expect(lines.map((l) => l.verdict)).toEqual(["found", "none"]);
  });

  it("is empty for nothing, and stops at its limit", () => {
    expect(auditBrief(SALON, "  \n\n---\n").lines).toEqual([]);
    const long = auditBrief(SALON, Array.from({ length: MOST_AUDITED + 40 }, (_, i) => `- Feature ${i} for payments`).join("\n"));
    expect(long.lines).toHaveLength(MOST_AUDITED);
    expect(long.left).toBe(40);
  });

  it("answers at once for the longest message and brief", () => {
    const message = "We need a landing page with a booking form and a gallery. ".repeat(100).slice(0, 6000);
    const started = performance.now();
    auditBrief(message, "- Booking form with a gallery and online payments in 4 weeks\n".repeat(200));
    expect(performance.now() - started).toBeLessThan(1500);
  });

  it("can be copied as plain text that says what was checked", () => {
    const text = auditText(audit);
    expect(text).toContain("Figures the client never gave: 4 weeks, $2,500");
    expect(text).toContain("Timeline: 4 weeks\n  None of this is in the message.");
    expect(text).toContain("Booking form");
    expect(text).not.toMatch(/Confirmed|score|\d+ ?%/i);
  });
});

describe("the brief we wrote as an example", () => {
  it.each(SAMPLES.map((s) => [s.title, s.text] as const))("%s: has words of the client and inventions in it", (_, text) => {
    const { counts, figures } = auditBrief(text, exampleBrief(text));
    expect(counts.found + counts.scattered + counts.vague + counts.partly).toBeGreaterThan(0);
    expect(counts.none).toBeGreaterThan(1);
    expect(figures.length).toBeGreaterThan(1);
  });

  it("puts back what the client ruled out", () => {
    expect(auditBrief(NO_BLOG, exampleBrief(NO_BLOG)).counts.refused).toBeGreaterThan(0);
  });

  it("works for a message we have never seen", () => {
    const { counts } = auditBrief("Please paint our delivery van with the shop logo before June.", exampleBrief("Please paint our delivery van with the shop logo before June."));
    expect(counts.none).toBeGreaterThan(1);
  });
});

describe("what happens next", () => {
  it("asks the client about a line, in the words of the AI", () => {
    expect(questionFor(one(SALON, "- Online payments with Stripe"))).toEqual({ priority: "P1", text: "Should this be part of the project: \u201cOnline payments with Stripe\u201d?" });
    expect(questionFor(one(SALON, "Timeline: 4 weeks"))).toEqual({ priority: "P2", text: "Is this right for the timeline: \u201c4 weeks\u201d?" });
  });

  it("asks nothing about a line that needs no answer", () => {
    expect(questionFor(one(SALON, "Booking form"))).toBeNull();
    expect(questionFor(one(SALON, "Budget: TBD"))).toBeNull();
    expect(questionFor(one(NO_BLOG, "Blog with categories"))).toBeNull();
  });

  it("asks about many lines in one question, so the client does not get a list of ten", () => {
    const lines = ["- Online payments with Stripe.", "- Booking form", "Timeline: 4 weeks", "- Automatic SMS reminders"].map((l) => one(SALON, l));
    const question = questionForAll(lines)!;
    expect(question).toEqual({
      priority: "P1",
      text: "These points are in our draft and not in your message: \u201cOnline payments with Stripe\u201d and \u201cAutomatic SMS reminders\u201d. Which of them are right?",
    });
    expect(lines.map((line) => asksAbout(question.text, line))).toEqual([true, false, false, true]);
    expect(questionForAll([lines[0]])).toEqual(questionFor(lines[0]));
  });

  it("never puts a price, a date or a count that the other AI made up into the question about all of them", () => {
    for (const { text } of SAMPLES) {
      const { lines, figures } = auditBrief(text, exampleBrief(text));
      const question = questionForAll(lines)?.text ?? "";
      for (const figure of figures) expect(question).not.toContain(figure);
      expect(question).not.toMatch(/[$\u20ac\u20b9]|\d/);
    }
    const lines = [one(SALON, "Budget: $2,500"), one(SALON, "Timeline: 4 weeks")];
    expect(questionForAll(lines)).toBeNull();
    // One at a time it is the user's own choice, with the figure in front of them.
    expect(questionFor(lines[0])?.text).toContain("$2,500");
    expect(questionForAll([lines[1]])).toBeNull();
  });

  it("gives another AI the message with the private details hidden", () => {
    const message = "Hi, I'm Asha, call 98765 43210. Need a landing page.";
    const prompt = briefPrompt(message, { on: true, names: ["Asha"] });
    expect(prompt).toContain("[NAME_1]");
    expect(prompt).not.toMatch(/Asha|98765/);
    expect(briefPrompt(message, { on: false, names: [] })).toContain("98765 43210");
  });

  it("reads a brief that came back with labels in place of names", () => {
    const message = "Hi, I'm Asha. Asha approves the design.";
    const audit = auditBrief(message, "[NAME_1] approves the design", { names: ["Asha"] });
    expect(audit.lines[0].verdict).toBe("found");
    expect(audit.lines[0].text).toBe("Asha approves the design");
  });
});

describe("a brief from another AI, written its own way", () => {
  const BAKERY = "Hi! I run a small bakery in Pune. I need a website with a menu page, photo gallery and contact form. We have photos already. No online ordering for now. Budget is around 25k. Can it be ready before Diwali?";
  const verdicts = (message: string, draft: string) => auditBrief(message, draft).lines.map(({ text, verdict }) => [text, verdict]);

  it.each([
    ["Budget is around 25k", "\u20b925,000"],
    ["Budget is around 25k", "25000"],
    ["Budget is around 25k", "Rs. 25,000"],
    ["We can pay \u20b91.5 lakh", "\u20b91,50,000"],
    ["We can pay 1,50,000", "1.5 lakhs"],
    ["We can pay 40 thousand", "40K"],
    ["We can pay $2.5k", "$2,500"],
    ["We can pay 2,500", "2500"],
  ])("knows one amount in two ways of writing it: %s, %s", (message, amount) => {
    const { lines, figures } = auditBrief(message, `Budget: ${amount}`);
    expect(figures).toEqual([]);
    expect(lines[0].verdict).toBe("found");
  });

  it.each([
    ["Budget is around 25k", "\u20b92,500"],
    ["Budget is around 25k", "25"],
    ["Budget is \u20b925,000", "$25,000"],
    ["We can pay 1.5 lakh", "15,000"],
    ["We can pay 1.5 lakh", "1.5"],
  ])("still catches an amount nobody gave: %s, %s", (message, amount) => {
    const { figures } = auditBrief(message, `Budget: ${amount}`);
    expect(figures).toEqual([amount]);
  });

  it.each([
    "- Out of scope\n  - Online ordering",
    "Out of scope: Online ordering",
    "## Out of scope\n- Online ordering",
    "\u274c Online ordering",
    "\u274c Online ordering (not needed)",
    "Online ordering is not required",
    "- Excluded: online ordering",
  ])("does not accuse a brief that says no where the client does: %s", (draft) => {
    const { lines } = auditBrief(BAKERY, draft);
    expect(lines.map(({ verdict }) => verdict)).toEqual(["found"]);
  });

  it("says that both leave it out, so nobody takes it for something the client wants", () => {
    const note = (draft: string) => auditNote(auditBrief(BAKERY, draft).lines[0]);
    expect(note("\u274c Online ordering")).toBe("Your client rules this out as well.");
    expect(note("No online ordering")).toBe("Your client rules this out as well.");
    expect(note("Menu page")).toBe("The client wrote these words.");
  });

  it.each([
    "Want people to order cakes online with a date picker, but we can't deliver outside Leeds.",
    "Please add a gallery, but I can't take new photos before May.",
    "We don't have a site yet, so we need a website with a map and live chat.",
    "No rush on the menu page.",
    "The old website is on Weebly, don't use anything from it.",
    "We have a Figma but it's outdated, please don't use it.",
    "My mum wanted matching outfits, I've talked her out of it.",
  ])("never holds the client's own sentence against a brief that repeats it: %s", (sentence) => {
    const [line] = auditBrief(`Hello there! ${sentence} Thanks a lot.`, sentence).lines;
    expect(["found", "vague"]).toContain(line.verdict);
    expect([line.denied, line.missing]).toEqual([false, []]);
  });

  it.each([
    ["The deck is due Monday 10am.", "Due Monday 10am"],
    ["The deck is due Monday 10am.", "Due: Monday 10 AM"],
    ["We open on 14th February.", "Launch: 14 February"],
    ["It has a 3D tour.", "3D tour"],
    ["Budget is 25000rs.", "Budget: ₹25,000"],
    ["Budget 2000usd max.", "Budget: $2,000"],
    ["Need it in 2weeks.", "Timeline: 2 weeks"],
    ["About 5pages.", "5 pages"],
    ["Reply within 24hrs.", "24 hours"],
  ])("does not cut a number from the letters that belong to it: %s, %s", (message, line) => {
    const { lines, figures } = auditBrief(message, line);
    expect(figures).toEqual([]);
    expect(lines[0].missing.join()).not.toMatch(/\d/);
  });

  it.each([
    ["a sentence", "Out of scope:\n- Mobile app\n- Parent portal\n\nContent will be provided by the school in Word files."],
    ["a sentence under a title", "## Out of scope\n\n- Mobile app\n- Parent portal\n\nContent will be provided by the school in Word files."],
    ["a named line", "Not required:\n- Mobile app\n- Parent portal\n\nContent: Content will be provided by the school in Word files."],
    ["a new title", "Out of scope:\n- Mobile app\n- Parent portal\n\n**Content**\nContent will be provided by the school in Word files."],
  ])("does not carry a list of what is left out into %s after it", (_, draft) => {
    const message = "We need a site for our school.\n\nNot required at this stage:\n- Mobile app\n- Parent portal\n\nContent will be provided by the school in Word files.";
    const { lines } = auditBrief(message, draft);
    expect(lines.map(({ text, verdict, denied }) => [text, verdict, denied])).toEqual([
      ["Mobile app", "found", false],
      ["Parent portal", "found", false],
      ["Content will be provided by the school in Word files.", "found", false],
    ]);
  });

  it("keeps a list together that has empty lines between its points", () => {
    const { lines } = auditBrief("We need a blog and a shop.", "Out of scope:\n\n- Blog\n\n- Shop");
    expect(lines.map(({ denied }) => denied)).toEqual([true, true]);
  });

  it("still holds it against a brief that keeps the wish and drops the no", () => {
    expect(auditBrief("Please add no gallery and skip the blog.", "Gallery and blog").lines[0].verdict).toBe("refused");
    expect(auditBrief(BAKERY, "Online ordering").lines[0].verdict).toBe("refused");
  });

  it("still says so when a brief rules out what the client never ruled out", () => {
    const [line] = auditBrief(BAKERY, "\u274c Photo gallery").lines;
    expect([line.verdict, line.denied]).toEqual(["none", true]);
  });

  it("does not take a refused thing for another one that shares a word with it", () => {
    const verdict = (line: string) => auditBrief(BAKERY, line).lines[0].verdict;
    expect(verdict("Online payments")).toBe("partly");
    expect(verdict("Online ordering system")).toBe("refused");
    expect(auditBrief("No online ordering or payments please.", "Online payments").lines[0].verdict).toBe("refused");
  });

  it("reads a point with points under it as their heading, and forgets it after them", () => {
    expect(verdicts(BAKERY, "- Pages\n  - Menu page\n- Out of scope\n  - Online ordering\n- Assets\n  - Photos\n- Contact form")).toEqual([
      ["Menu page", "found"], ["Online ordering", "found"], ["Photos", "found"], ["Contact form", "found"],
    ]);
  });

  it("still reads a point with points under it as a claim when it says something", () => {
    expect(verdicts(BAKERY, "- Online payments\n  - Contact form")).toEqual([["Online payments", "partly"], ["Contact form", "found"]]);
  });
});
