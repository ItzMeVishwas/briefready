import { describe, expect, it } from "vitest";
import { composeQuestions } from "@/lib/composer/questions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { scanAmbiguity } from "@/lib/scanner/ambiguity";
import type { Proposal } from "@/lib/schema";

/** The kind of message a visitor types for themselves, which an independent review found the rules misread. */
const TEXT =
  "Hi, I need a menu page for my cafe with online ordering. I will send photos and the logo. My budget is around $1,200. Please finish it by 15 March. No rush on the menu page.";
const find = (text: string, proposals = rulesOnly(text)) =>
  buildReview(text, proposals).items.map((i) => [i.dimension, i.status, i.sourceQuote]);
const says = (text: string, proposals?: Proposal[]) => {
  const { items, vagueTerms } = buildReview(text, proposals ?? rulesOnly(text));
  return composeQuestions(items, vagueTerms).map((q) => q.text).join(" ");
};

describe("no rush", () => {
  it.each(["No rush on this", "There is no hurry, not in a hurry at all", "It's not urgent", "Don't rush it", "no need to rush"])("does not read %s as urgent", (text) => {
    expect(scanAmbiguity(text).filter((t) => t.category === "urgency")).toEqual([]);
  });
  it("still reads real urgency", () => {
    expect(scanAmbiguity("We are in a rush, need it asap. No, urgent!").map((t) => t.term)).toEqual(["rush", "asap", "urgent"]);
  });
  it("does not rule out the thing it is said about", () => {
    const { items } = buildReview("Need a menu page. No rush on the contact page.", rulesOnly("Need a menu page. No rush on the contact page."));
    expect(items.filter((i) => i.exclusionFlag)).toEqual([]);
  });
  it("still rules out what follows a real no", () => {
    const text = "No rush, but no blog";
    expect(buildReview(text, rulesOnly(text)).items.find((i) => i.sourceQuote === "blog")).toMatchObject({ status: "Unclear", exclusionFlag: true });
  });
  it("never quotes rush back at the client, whoever proposed the items", () => {
    expect(says(TEXT)).not.toMatch(/rush/i);
    expect(says(TEXT, [])).not.toMatch(/rush/i);
  });
});

describe("built-in rules on an everyday message", () => {
  const found = find(TEXT);
  it("files a logo the client will send as their material, not as work to deliver", () => {
    expect(found).toContainEqual(["content", "Confirmed", "logo"]);
    expect(found).not.toContainEqual(["deliverables", "Confirmed", "logo"]);
  });
  it("still delivers a logo the client asks for", () => {
    expect(find("Need a logo and a website")).toContainEqual(["deliverables", "Confirmed", "logo"]);
  });
  it("quotes the photos without the words around them", () => {
    expect(found).toContainEqual(["content", "Confirmed", "photos"]);
  });
  it("keeps the word that makes a budget approximate, and both ends of a range", () => {
    expect(found).toContainEqual(["constraints", "Confirmed", "around $1,200"]);
    expect(find("Budget $1,000 to $1,500 for a website")).toContainEqual(["constraints", "Confirmed", "$1,000 to $1,500"]);
    expect(find("Budget is Rs 60,000-75,000")).toContainEqual(["constraints", "Confirmed", "Rs 60,000-75,000"]);
  });
  it("finds online ordering", () => {
    expect(found).toContainEqual(["features", "Confirmed", "online ordering"]);
  });
});

describe("more everyday messages", () => {
  it.each(["We run a small bakery", "I own a small family business", "We are a small team"])("does not read %s as a vague size for the work", (text) => {
    expect(scanAmbiguity(text)).toEqual([]);
  });
  it.each(["Need a small website", "Just a small landing page", "Something small to start", "Keep it small"])("still questions the size in %s", (text) => {
    expect(scanAmbiguity(text).map((t) => t.term)).toContain("small");
  });
  it("does not ask which pages a logo has, or what people do on a brochure", () => {
    const asked = says("Please make a logo and a brochure for our clinic.");
    expect(asked).not.toMatch(/Which pages should|be able to do on it/);
  });
  it("still asks both about a site ordered with a logo, naming only the site", () => {
    const asked = says("Need a logo and a website.");
    expect(asked).toContain('Which pages should "website" include?');
    expect(asked).toContain("be able to do on it");
  });
  it("keeps the words that make an amount a ceiling", () => {
    expect(find("We can't spend more than $800.")).toContainEqual(["constraints", "Confirmed", "can't spend more than $800"]);
    expect(find("No more than $800 please.")).toContainEqual(["constraints", "Confirmed", "No more than $800"]);
  });
  it.each(["We'll supply the photos", "We’ll supply the photos"])("hears a promise in %s", (text) => {
    expect(find(text).filter(([d]) => d === "responsibilities")).toEqual([["responsibilities", "Confirmed", text]]);
  });
  it("finds a log in written as two words, and photos without the verb before them", () => {
    expect(find("Members should log in")).toContainEqual(["features", "Confirmed", "log in"]);
    expect(find("I want to upload photos")).toContainEqual(["content", "Confirmed", "photos"]);
  });
});
