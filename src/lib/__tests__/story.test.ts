import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DIMENSION_IDS } from "@/lib/dimensions";
import { findQuoteSpans } from "@/lib/gate/verifier";
import { FIGURES, LINKS } from "@/lib/landing/figures";
import { rulerPath } from "@/lib/landing/ruler";
import {
  GATE_SAMPLE, HERO_INVENTED, heroPhrases, messagePieces, PII_LINE, piiStory, railOf, readClaim, rewriteLine, sharedStory, STORY_SAMPLE, storyRows, topQuestions,
} from "@/lib/landing/story";
import { inventedFor } from "@/lib/redteam/invented";
import { checkShared } from "@/lib/share/shared-brief";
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

describe("where a claim flies in the hero", () => {
  const rail = (claim: string) => railOf(rows, readClaim(text, claim), claim);

  it("goes to the part that quotes those words", () => {
    expect(rail("booking form")).toBe(1);
    expect(rail("next week")).toBe(3);
  });

  it("goes to a part that is still open when the client never wrote it", () => {
    for (const claim of ["Online payments", "Budget of $9,000", "x"]) {
      const { confirmed, unclear } = rows[rail(claim)];
      expect([...confirmed, ...unclear], claim).toEqual([]);
    }
  });

  it("sends each of our own guesses to the part it is about", () => {
    const guesses = heroPhrases(rows, HERO_INVENTED).filter((p) => p.kind === "invented");
    expect(guesses.map((g) => [g.text, DIMENSION_IDS[g.rail]])).toEqual([
      ["Five pages", "deliverables"], ["Online payments", "features"], ["Budget of $2,500", "constraints"],
    ]);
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

describe("the brief a visitor may tamper with", () => {
  const shared = sharedStory();
  const lines = (b: typeof shared) => checkShared(b).parts.flatMap((p) => p.lines);

  it("starts out proven, line by line", () => {
    expect(lines(shared).length).toBeGreaterThanOrEqual(3);
    expect(lines(shared).every((l) => l.proof === "found")).toBe(true);
  });

  it("fails on the changed line only", () => {
    const changed = rewriteLine(shared, 1, "Online payments");
    expect(lines(changed).map((l) => l.proof)).toEqual(lines(shared).map((_, i) => (i === 1 ? "not found" : "found")));
    expect(rewriteLine(changed, 1, lines(shared)[1].text)).toEqual(shared);
  });
});

describe("the figures on the landing page", () => {
  const readme = readFileSync("README.md", "utf8");

  it("quotes the same test as the README, and hides none of it", () => {
    const { messages, total, confirmed, misled, facts, held, skipped } = FIGURES.traps;
    expect(misled + facts).toBe(confirmed);
    expect(confirmed + held + skipped).toBe(total);
    expect(readme).toContain(`${messages} new messages`);
    expect(readme).toContain(`**With the real models, ${confirmed} of the ${total} came out \`Confirmed\`.** ${held} were held at \`Unclear\`, and ${skipped} were not proposed at all.`);
    expect(readme).toContain(`In ${facts} of those ${confirmed} the line itself says`);
    expect(readme).toContain(`The other ${misled} read as work`);
  });

  it("links to places that exist", () => {
    expect(readme).toContain("## Known limits");
    for (const path of ["AI_DISCLOSURE.md", "README.md", "src/lib/__tests__"]) expect(existsSync(path)).toBe(true);
    expect(LINKS.limits).toMatch(/README\.md#known-limits$/);
    expect(LINKS.disclosure).toMatch(/AI_DISCLOSURE\.md$/);
  });
});
