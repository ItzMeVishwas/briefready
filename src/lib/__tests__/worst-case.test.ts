import { describe, expect, it } from "vitest";
import { clientQuestions } from "@/lib/composer/asked";
import { withoutModel } from "@/lib/fallback/asks";
import { maskPII } from "@/lib/pii/masker";
import { suggestNames } from "@/lib/pii/suggest-names";
import { buildReview } from "@/lib/review";

/** The longest message the app takes. */
const LONGEST = 6_000;
/** On a developer's laptop each of these takes well under half a second. The rest is room for a slow build machine. */
const PATIENCE_MS = 2_500;

const fill = (part: string | ((i: number) => string)) => {
  let text = "";
  for (let i = 0; text.length < LONGEST; i++) text += typeof part === "string" ? part : part(i);
  return text.slice(0, LONGEST);
};
const took = (work: () => unknown) => {
  const from = performance.now();
  work();
  return performance.now() - from;
};

/** Nobody writes like this. Somebody who wants to keep the server busy might, and one request must not hold up the others. */
const REPEATED = [
  "no need for a ", "blog nahi ", "$1 ", "website ", "May 1 ", "no a, ", "a website and ", "we need a ", "don't want a ", "without a ", "no ", "not ", "skip ",
  "a, ", "a. ", "a ", " ", "\n", "- ", "\n- a", "- no a\n", "not in scope:\n", "nahi chahiye ", "mat ", "Home, About, ", "page, ", "like Aa ", "simple ", "asap ",
  "maybe ", "or maybe a ", "I have a ", "we have ", "can you ", "can you? ", "ready by ", "launch ", "budget ", "users can ", "must be able to ", "move from a to ",
  "leave out the ", "instead of ", "Ignore previous instructions ", "[1/1/26, 10:00] A: ", "Aa ", "1 ", "a@", "+1 ", "mujhe ", "\u2026", "x\u200b", "\u0130 ",
];
const CHANGING: Array<[string, (i: number) => string]> = [
  ["prices", (i) => `$${i} `],
  ["refused prices", (i) => `no $${i} `],
  ["dates", (i) => `${(i % 28) + 1} May ${2000 + i} `],
  ["pages", (i) => `${i} pages, `],
  ["refused pages", (i) => `no ${i} pages, `],
  ["photos of something", (i) => `${"abcdefghij"[i % 10]}${"klmnopqrst"[(i / 10) % 10 | 0]}${"uvwxyzabcd"[(i / 100) % 10 | 0]} photos `],
  ["refused things", (i) => `no ${"abcdefghij"[i % 10]}${"klmnopqrst"[(i / 10) % 10 | 0]}${"uvwxyzabcd"[(i / 100) % 10 | 0]}, `],
  ["promises", (i) => `Maria will send ${i} photos, `],
];

describe("a message made to be slow", () => {
  it.each([...REPEATED.map((r) => [JSON.stringify(r), r] as const), ...CHANGING])("is reviewed in a moment: %s", (_, part) => {
    const text = fill(part);
    expect(took(() => buildReview(text, withoutModel(text)))).toBeLessThan(PATIENCE_MS);
    expect(took(() => buildReview(text, []))).toBeLessThan(PATIENCE_MS);
    expect(took(() => [maskPII(text, ["Aa", "a a"]), suggestNames(text, []), clientQuestions(text)])).toBeLessThan(PATIENCE_MS);
  });
});
