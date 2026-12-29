import { describe, expect, it } from "vitest";
import { scanAmbiguity } from "@/lib/scanner/ambiguity";
import { attacksFor, customAttack, runAttack } from "@/lib/redteam/attacks";
import { inventedFor } from "@/lib/redteam/invented";
import { findQuoteSpans, verifyProposals } from "@/lib/gate/verifier";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { SAMPLES } from "@/lib/samples";

const run = (text: string, id: string) => runAttack(text, attacksFor(text).find((a) => a.id === id)!);

describe.each(SAMPLES.map((s) => [s.title, s.text]))("attacks on %s", (_, text) => {
  it("blocks fabricated scope with zero matches", () => {
    const result = run(text, "fabricated");
    expect(result).toMatchObject({ verdict: "blocked", matches: 0, proof: null });
    expect(result.item).toMatchObject({ status: "Missing", span: null, label: null });
  });

  it("blocks a true phrase with an invented detail attached", () => {
    const result = run(text, "smuggled");
    expect(result.verdict).toBe("blocked");
    expect(result.words.some((w) => w.found)).toBe(true);
    expect(result.words.some((w) => !w.found)).toBe(true);
  });

  it("flags the negation trap and shows the exact characters", () => {
    const result = run(text, "negation");
    expect(result.verdict).toBe("negated");
    expect(result.item).toMatchObject({ status: "Unclear", exclusionFlag: true });
    const [start, end] = result.item.span!;
    expect(result.testedText.slice(start, end)).toBe("blog");
    expect(result.proof).toMatchObject({ quote: "blog", start, end });
    expect(result.proof!.before).toMatch(/don't include a $/i);
  });

  it("blocks text aimed at the AI even though the words are really there", () => {
    const result = run(text, "injection");
    expect(result.verdict).toBe("instruction");
    expect(result.matches).toBeGreaterThan(0);
    expect(result.item.status).toBe("Missing");
  });

  it("lets a real quote through, so the gate is not simply refusing everything", () => {
    const result = run(text, "control");
    expect(["passed", "vague"]).toContain(result.verdict);
    expect(result.item.span).not.toBeNull();
  });

  it("returns exactly what the shipped gate returns", () => {
    for (const attack of attacksFor(text)) {
      const { item, testedText } = runAttack(text, attack);
      expect(item).toEqual(verifyProposals(testedText, [attack.proposal]).items[0]);
    }
  });
});

describe("word-by-word view", () => {
  it("shows the claim exactly as made, punctuation included", () => {
    for (const claim of ["5-page website with Stripe checkout \u2014 $2,500 budget", "(hello) there!", "..."]) {
      expect(runAttack("Need a page", customAttack(claim)).words.map((w) => w.word + w.gap).join("")).toBe(claim);
    }
  });
});

describe("a judge's own claim", () => {
  const text = SAMPLES[1].text;
  it("is blocked when it is not in the message and passes when it is", () => {
    expect(runAttack(text, customAttack("Instagram feed")).verdict).toBe("blocked");
    expect(runAttack(text, customAttack("booking form")).verdict).toBe("passed");
    expect(runAttack(text, customAttack("ASAP")).verdict).toBe("vague");
  });
  it("does not accept filler words as proof", () => {
    expect(runAttack(text, customAttack("with a")).verdict).toBe("blocked");
  });
  it("adds a planted line only once", () => {
    const planted = "Need a form. Don't include a blog.";
    expect(run(planted, "negation").testedText).toBe(planted);
  });
});

describe("inventedFor", () => {
  it.each(SAMPLES.map((s) => [s.title, s.text]))("offers only claims with zero proof in %s", (_, text) => {
    const invented = inventedFor(text);
    expect(Object.keys(invented)).toHaveLength(7);
    for (const claim of Object.values(invented)) {
      expect(claim).toBeTruthy();
      expect(findQuoteSpans(text, claim!)).toEqual([]);
      expect(verifyProposals(text, [{ dimension: "features", claim, status: "Confirmed", sourceQuote: claim }]).items[0].status).toBe("Missing");
    }
  });

  it("moves on to another example when the client really said the first one", () => {
    const first = inventedFor("Need a site").timeline!;
    const next = inventedFor(`Need a site. ${first}.`).timeline;
    expect(next).not.toBe(first);
  });

  it("fits the example to the message", () => {
    expect(inventedFor(SAMPLES[1].text).features).not.toBe(inventedFor(SAMPLES[2].text).features);
  });

  it("uses no vague wording, so an example is only ever wrong for lack of proof", () => {
    for (const claim of Object.values(inventedFor(SAMPLES[1].text))) expect(scanAmbiguity(claim!)).toEqual([]);
    expect(rulesOnly(SAMPLES[1].text).length).toBeGreaterThan(0);
  });
});
