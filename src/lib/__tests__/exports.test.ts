import { describe, expect, it } from "vitest";
import { briefMarkdown, jsonReceipt } from "@/lib/composer/exports";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import type { Telemetry } from "@/lib/schema";
import { initialState, reduce, type WorkspaceState } from "@/lib/workspace/state";
import { propose } from "./helpers";

const telemetry: Telemetry = {
  engine: "openai/gpt-oss-120b", verifiedQuotes: 3, blockedClaims: 1, negatedClaims: 1, vagueCount: 1,
  cached: false, latencyMs: 900, reviewedAt: "2026-12-30T08:30:00.000Z",
};
function reviewed(text: string, proposals = rulesOnly(text), over: Partial<WorkspaceState> = {}): WorkspaceState {
  return reduce({ ...initialState, ...over }, { type: "reviewed", text, response: { ...buildReview(text, proposals), telemetry } });
}
const [, salon, , leaveOut] = SAMPLES.map((s) => s.text);
const read = (state: WorkspaceState) => JSON.parse(jsonReceipt(state, "abc123"));
const section = (markdown: string, title: string) => markdown.split(`## ${title}\n`)[1]?.split("\n## ")[0] ?? "";

describe("the brief as Markdown", () => {
  it("has every section, in the order someone would read them", () => {
    const titles = briefMarkdown(reviewed(salon)).match(/^## .+$/gm);
    expect(titles).toEqual(["## Confirmed scope", "## To be confirmed", "## Exclusions", "## Verbatim quotes", "## Questions for the client"]);
  });

  it("puts only proven parts in the scope and names every open part", () => {
    const markdown = briefMarkdown(reviewed(salon));
    expect(section(markdown, "Confirmed scope")).toContain("- **Deliverables / Pages:** Landing page");
    expect(section(markdown, "Confirmed scope")).not.toContain("ASAP");
    expect(section(markdown, "To be confirmed")).toContain("- **Timeline / Dates:** “ASAP” and “next week if possible” are too open to plan on");
    expect(section(markdown, "To be confirmed")).toContain("- **Content & Assets:** not in the message");
  });

  it("gives every quote its place, counted from 1 with both ends included", () => {
    const quotes = section(briefMarkdown(reviewed(salon)), "Verbatim quotes");
    expect(quotes).toContain("- “landing page” [20–31], Confirmed");
    expect(quotes).toContain("- “booking form” [40–51], Confirmed");
    expect(quotes).toContain("- “ASAP” [66–69], Unclear");
  });

  it("lists exclusions apart, and says when the user has not settled one", () => {
    const state = reviewed(leaveOut);
    expect(section(briefMarkdown(state), "Exclusions")).toContain("- “blog”, to be confirmed with the client");
    const blog = state.reviewed!.response.items.find((i) => i.sourceQuote === "blog")!;
    const settled = briefMarkdown(reduce(state, { type: "override", id: blog.id, status: "Confirmed", excluded: true }));
    expect(section(settled, "Exclusions")).toContain("- “blog”, confirmed by you");
    expect(section(settled, "Confirmed scope").toLowerCase()).not.toContain("blog");
  });

  it("numbers the questions that will be sent, most important first", () => {
    const state = reviewed(salon);
    const questions = section(briefMarkdown(state), "Questions for the client");
    expect(questions).toMatch(/^1\. \*\*P1\*\* /m);
    expect(questions.match(/^\d+\. \*\*P\d\*\*/gm)!.map((l) => l.slice(-4, -2))).toEqual([...questions.matchAll(/\*\*(P\d)\*\*/g)].map((m) => m[1]).sort());
    const skipped = reduce(state, { type: "toggleQuestion", id: "done-missing" });
    expect(section(briefMarkdown(skipped), "Questions for the client")).not.toContain("who signs it off");
  });

  it("never shows a blocked claim", () => {
    const state = reviewed(salon, [...rulesOnly(salon), propose("features", "Stripe checkout")]);
    expect(briefMarkdown(state)).not.toContain("Stripe");
  });

  it("cannot be broken by Markdown or HTML in the message", () => {
    const text = "Need a landing page\n# with a *booking* form and <script>alert(1)</script>";
    const markdown = briefMarkdown(reviewed(text, [propose("deliverables", "landing page\n# with a *booking* form"), propose("features", "<script>alert(1)</script>")]));
    expect(markdown).not.toContain("<script>");
    expect(markdown).not.toMatch(/^# with/m);
    expect(markdown).toContain("\\*booking\\*");
  });
});

describe("the JSON receipt", () => {
  it("lets software check every quote against the original message", () => {
    const { quotes, offsets } = read(reviewed(salon));
    expect(offsets).toBe("Characters counted from 1. Both ends are included.");
    expect(quotes.length).toBeGreaterThan(5);
    for (const q of quotes) expect(salon.slice(q.from - 1, q.to)).toBe(q.text);
  });

  it("records what was checked, by which engine and when", () => {
    expect(read(reviewed(salon))).toMatchObject({
      format: "briefready-receipt", version: 1, engine: "openai/gpt-oss-120b", reviewedAt: "2026-12-30T08:30:00.000Z",
      message: { characters: salon.length, sha256: "abc123", detailsHidden: false },
    });
  });

  it("keeps scope, gaps, exclusions, blocked claims and questions apart", () => {
    const receipt = read(reviewed(leaveOut, [...rulesOnly(leaveOut), propose("features", "Stripe checkout")]));
    expect(receipt.confirmedScope).toEqual([{ part: "Features", lines: ["Booking form"], addedByYou: false }]);
    expect(receipt.toBeConfirmed.map((g: { part: string }) => g.part)).toContain("Timeline / Dates");
    expect(receipt.exclusions.map((e: { quote: string }) => e.quote).sort()).toEqual(["blog", "newsletter"]);
    expect(receipt.blockedClaims).toEqual(["Stripe checkout"]);
    expect(receipt.questions[0]).toMatchObject({ rank: 1, priority: "P1" });
  });

  it("marks what the user wrote as theirs", () => {
    const receipt = read(reduce(reviewed(salon), { type: "editBrief", id: "timeline", text: "Live on 1 March" }));
    expect(receipt.confirmedScope).toContainEqual({ part: "Timeline / Dates", lines: ["Live on 1 March"], addedByYou: true });
  });
});

describe("personal details in both exports", () => {
  const text = "Need a site for Priya. Send the photos from priya@salon.in or call 98765 43210.";
  const proposals = [propose("content", "Send the photos from priya@salon.in"), propose("deliverables", "site for Priya")];
  it("are hidden while PII Guard is on, and the receipt says so", () => {
    const state = reviewed(text, proposals, { names: ["Priya"] });
    for (const out of [briefMarkdown(state), jsonReceipt(state, null)]) {
      expect(out).toContain("[EMAIL_1]");
      expect(out).not.toMatch(/priya/i);
    }
    expect(JSON.parse(jsonReceipt(state, null)).message.detailsHidden).toBe(true);
  });
  it("are kept as written when it is off", () => {
    const state = reviewed(text, proposals, { piiOn: false });
    expect(briefMarkdown(state)).toContain("priya@salon.in");
    expect(JSON.parse(jsonReceipt(state, null)).message.detailsHidden).toBe(false);
  });
});

it("both exports are empty before a review", () => {
  expect(briefMarkdown(initialState)).toBe("");
  expect(jsonReceipt(initialState, null)).toBe("");
});
