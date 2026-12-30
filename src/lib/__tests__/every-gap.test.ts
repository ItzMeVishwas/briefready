import { describe, expect, it } from "vitest";
import { askOf } from "@/lib/answers/ask";
import { askedAbout } from "@/lib/composer/questions";
import type { DimensionId } from "@/lib/dimensions";
import { SAMPLES } from "@/lib/samples";
import type { Proposal } from "@/lib/schema";
import { scopeClarity } from "@/lib/workspace/clarity";
import { effectiveItems, type WorkspaceState } from "@/lib/workspace/state";
import { ADVERSARIAL_CASES } from "./fixtures/adversarial";
import real from "./fixtures/real-messages.json";
import recorded from "./fixtures/recorded-groq.json";
import { propose, reviewedState } from "./helpers";

const REAL = Object.entries(real as unknown as Record<string, { text: string; quotes: Array<[DimensionId, string]> }>);
const REVIEWS: Array<[string, WorkspaceState]> = [
  ...SAMPLES.map((s): [string, WorkspaceState] => [`${s.id}, rules`, reviewedState(s.text)]),
  ...(recorded as unknown as Array<{ sample: string; model: string; items: Proposal[] }>).map((r): [string, WorkspaceState] => [`${r.sample}, ${r.model}`, reviewedState(SAMPLES.find((s) => s.id === r.sample)!.text, r.items)]),
  ...REAL.flatMap(([name, { text, quotes }]): Array<[string, WorkspaceState]> => [
    [`${name}, rules`, reviewedState(text)],
    [`${name}, AI`, reviewedState(text, quotes.map(([d, q]) => propose(d, q)))],
  ]),
  ...ADVERSARIAL_CASES.map((c): [string, WorkspaceState] => [`${c.name}, rules`, reviewedState(c.text)]),
];
const questions = (state: WorkspaceState) => askedAbout(effectiveItems(state), state.reviewed!.response.vagueTerms);
const texts = (state: WorkspaceState) => questions(state).map((q) => q.text).join("\n");

describe("every gap becomes a question", () => {
  it.each(REVIEWS)("%s", (_, state) => {
    const asked = askOf(state)?.questions ?? [];
    for (const { id, state: open } of scopeClarity(state).parts) {
      if (open === "missing") expect(asked.map((q) => q.part), `nobody is asked about ${id}`).toContain(id);
    }
    // An open item counts as asked about when a question names it, or a longer quote around it.
    const items = effectiveItems(state);
    const named = questions(state).flatMap((q) => items.filter((i) => q.about.includes(i.id)));
    for (const item of items.filter((i) => i.status === "Unclear" && i.span)) {
      expect(named.some((n) => n.span && n.span[0] < item.span![1] && n.span[1] > item.span![0]), `nobody is asked about \u201c${item.sourceQuote}\u201d`).toBe(true);
    }
  });

  it("lets a client settle all seven parts of a logo job through the link", () => {
    const state = reviewedState("I want a logo.", [propose("deliverables", "logo")]);
    expect(new Set(askOf(state)!.questions.map((q) => q.part))).toEqual(new Set(["features", "content", "timeline", "responsibilities", "constraints", "done"]));
  });
});

describe("questions fit the kind of work", () => {
  const SITE = /launch|\blive\b|pages|on it, beyond reading/i;
  const only = (quote: string, text = quote) => reviewedState(text, [propose("deliverables", quote)]);

  it.each([
    "a logo", "banner for our shop", "flyer for our website launch", "photograph our wedding", "12 podcast episodes", "edit 8 YouTube videos", "translate our menu", "ten articles about tea", "a wooden table",
  ])("%s is not a website", (work) => expect(texts(only(work))).not.toMatch(SITE));

  it.each([["website for our shop", /Which pages/], ["online store", /Which pages/], ["landing page", /What date do you need this live/], ["booking app", /What should people be able to do on it/]])(
    "%s still gets the questions for one", (work, question) => expect(texts(only(work))).toMatch(question),
  );

  it("counts named pages as a website", () => {
    const state = reviewedState("Please keep it to one page. We need pages for About, Services, Pricing and Contact.", ["one page", "About", "Services", "Pricing", "Contact"].map((q) => propose("deliverables", q)));
    expect(texts(state)).toMatch(/What should people be able to do on it/);
    expect(texts(state)).toMatch(/Which text, photos and logo files/);
    expect(texts(state)).not.toMatch(/Which pages/);
  });

  it("asks a photographer's client about the pictures, and takes \u201ccan you photograph\u201d for a request", () => {
    const text = "Can you photograph our wedding on 14 June, 2pm to midnight? 400 edited pictures in an online gallery.";
    const state = reviewedState(text, [propose("deliverables", "photograph our wedding"), propose("deliverables", "online gallery"), propose("timeline", "14 June, 2pm to midnight")]);
    expect(effectiveItems(state).filter((i) => i.sourceQuote).map((i) => i.status)).toEqual(["Confirmed", "Confirmed", "Confirmed"]);
    expect(texts(state)).toMatch(/must be in the pictures/);
    expect(texts(state)).not.toMatch(SITE);
  });
});

describe("what the message already says is not asked again", () => {
  it.each(["My sister Priya gives the final OK", "Ramesh gives the go-ahead", "Our director has the last word", "Asha has to green-light it"])("knows who decides: %s", (words) => {
    const state = reviewedState(`I want a logo. ${words}.`, [propose("deliverables", "logo"), propose("responsibilities", words)]);
    expect(texts(state)).not.toMatch(/who signs it off/);
    expect(texts(state)).toMatch(/What will they check/);
  });

  it("takes the day that stands behind a soft date", () => {
    const text = "I want a logo. I need it before our stall opens on the 18th of January.";
    const state = reviewedState(text, [propose("deliverables", "logo"), propose("timeline", "before our stall opens on the 18th of January")]);
    expect(effectiveItems(state).find((i) => i.dimension === "timeline")!.status).toBe("Confirmed");
    expect(questions(state).map((q) => q.id)).not.toContain("timeline-unclear");
    expect(effectiveItems(reviewedState("I need it before our stall opens.", [propose("timeline", "before our stall opens")])).find((i) => i.dimension === "timeline")!.status).toBe("Unclear");
  });

  it.each(["Nothing cartoonish please", "nothing flashy"])("treats \u201c%s\u201d as something the client rules out", (words) => {
    const state = reviewedState(`I want a logo. ${words}.`, [propose("constraints", words)]);
    expect(effectiveItems(state).find((i) => i.sourceQuote)).toMatchObject({ status: "Unclear", exclusionFlag: true });
    expect(texts(state)).toMatch(/We will plan it that way/);
  });
  it.each(["Nothing else is needed", "Nothing fancy", "nothing is ready"])("does not flag \u201c%s\u201d", (words) => {
    expect(effectiveItems(reviewedState(`A logo. ${words}.`, [propose("constraints", words)])).some((i) => i.exclusionFlag)).toBe(false);
  });
});
