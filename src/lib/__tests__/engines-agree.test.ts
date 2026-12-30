import { describe, expect, it } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { extractionSchema } from "@/lib/schema";
import recorded from "./fixtures/recorded-groq.json";

/** The answers a visitor would see from each engine. The two models' answers were recorded on 29 December 2026. */
const answer = (sample: string, engine: string) => {
  const { text } = SAMPLES.find((s) => s.id === sample)!;
  const run = recorded.find((r) => r.sample === sample && r.model === engine);
  const { items } = buildReview(text, engine === "rules-only" ? rulesOnly(text) : extractionSchema.parse({ items: run!.items }).items);
  const pick = (keep: (i: (typeof items)[number]) => boolean) => items.filter(keep).map((i) => i.sourceQuote).sort();
  return { confirmed: pick((i) => i.status === "Confirmed"), excluded: pick((i) => i.exclusionFlag).join(" ") };
};

describe.each(["openai/gpt-oss-120b", "openai/gpt-oss-20b", "rules-only"])("%s", (engine) => {
  it("confirms the same three facts in the salon message", () => {
    expect(answer("case-2", engine).confirmed).toEqual(["booking form", "landing page", "mobile-friendly"]);
  });
  it("confirms one fact and flags both exclusions in the message that leaves things out", () => {
    const { confirmed, excluded } = answer("case-4", engine);
    expect(confirmed).toEqual(["booking form"]);
    expect(excluded).toContain("blog");
    expect(excluded).toContain("newsletter");
  });
});
