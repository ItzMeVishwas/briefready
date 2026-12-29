import { describe, expect, it } from "vitest";
import { DIMENSION_IDS } from "@/lib/dimensions";
import { findQuoteSpans } from "@/lib/gate/verifier";
import { FIGURES } from "@/lib/landing/figures";
import { rulerPath } from "@/lib/landing/ruler";
import {
  GATE_SAMPLE, HERO_INVENTED, messagePieces, PII_LINE, piiStory, readClaim, STORY_SAMPLE, storyRows, topQuestions,
} from "@/lib/landing/story";
import { inventedFor } from "@/lib/redteam/invented";
import { ADVERSARIAL_CASES } from "./fixtures/adversarial";

const { text } = STORY_SAMPLE;
const rows = storyRows(text);

describe("landing page proof", () => {
  it("covers the seven dimensions in order", () => {
    expect(rows.map((r) => r.id)).toEqual([...DIMENSION_IDS]);
  });

  it("quotes only words that sit at the stated characters", () => {
    const quotes = rows.flatMap((r) => [...r.confirmed, ...r.unclear]);
    expect(quotes.length).toBeGreaterThan(4);
    for (const q of quotes) expect(text.slice(q.from - 1, q.to)).toBe(q.text);
  });

  it("calls something invented only when the message has no trace of it", () => {
    for (const { invented } of rows) if (invented) expect(findQuoteSpans(text, invented)).toEqual([]);
    const full = Object.values(inventedFor(text)).join("\n");
    for (const claim of HERO_INVENTED) {
      expect(findQuoteSpans(text, claim)).toEqual([]);
      expect(full).toContain(claim);
    }
  });

  it("ranks one question for each priority", () => {
    expect(topQuestions(text).map((q) => q.priority)).toEqual(["P1", "P2", "P3"]);
  });

  it("states the size of the adversarial suite correctly", () => {
    expect(FIGURES.adversarialCases).toBe(ADVERSARIAL_CASES.length);
  });

  it("shows a masked line with no personal detail left in it", () => {
    const { masked, replacements } = piiStory();
    expect(masked).toBe("Ask [NAME_1], [PHONE_1]");
    for (const r of replacements) {
      expect(masked).not.toContain(r.value);
      expect(PII_LINE.slice(r.start, r.end)).toBe(r.value);
    }
  });
});

describe("message pieces in the hero", () => {
  const pieces = messagePieces(text, rows);

  it("rebuilds the whole message in order, with nothing added or lost", () => {
    expect(pieces.map((p) => p.text).join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
    for (const { text: piece, from } of pieces) expect(text.slice(from - 1, from - 1 + piece.length)).toBe(piece);
  });

  it("keeps each quoted phrase in one piece", () => {
    const quoted = pieces.filter((p) => p.quoted).map((p) => p.text);
    expect(quoted).toContain("next week if possible");
    expect(quoted).toHaveLength(rows.flatMap((r) => [...r.confirmed, ...r.unclear]).length);
  });
});

describe("live gate on the landing page", () => {
  const read = (claim: string) => readClaim(GATE_SAMPLE.text, claim);

  it("passes the client's own words", () => {
    const { verdict, span } = read("booking form");
    expect(verdict).toBe("passed");
    expect(GATE_SAMPLE.text.slice(...span!)).toBe("booking form");
  });

  it("flags words the client ruled out, inside the stretch it searched", () => {
    const { verdict, window } = read("blog");
    expect(verdict).toBe("negated");
    expect(GATE_SAMPLE.text.slice(...window!)).toContain("Don't");
  });

  it.each(["online payments", "zzz", "five pages", "?"])("blocks %s", (claim) => {
    expect(read(claim)).toMatchObject({ verdict: "blocked", matches: 0, span: null, window: null });
  });
});

it("draws one tick for each character", () => {
  expect(rulerPath("Ab c", 10).match(/M/g)).toHaveLength(4);
});
