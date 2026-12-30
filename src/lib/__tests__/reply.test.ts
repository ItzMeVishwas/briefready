import { describe, expect, it } from "vitest";
import { composeMessage, formatQuestions } from "@/lib/composer/questions";
import { mailtoLink, MAILTO_LIMIT } from "@/lib/composer/mailto";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { questionItems } from "@/lib/workspace/question-items";
import { effectiveItems, initialState, questionRows, reduce, type WorkspaceState } from "@/lib/workspace/state";

function reviewed(text: string): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
  const telemetry = { engine: "test", vagueCount: vagueTerms.length, cached: false, latencyMs: 1, ...counts };
  return reduce(initialState, { type: "reviewed", text, response: { items, vagueTerms, telemetry } });
}

describe("what a question is about", () => {
  const state = reviewed(SAMPLES[1].text);
  const items = effectiveItems(state);
  const about = (start: string) => {
    const question = questionRows(state).find((q) => q.text.startsWith(start))!;
    return questionItems(question.text, items).map((id) => items.find((i) => i.id === id)!.sourceQuote);
  };

  it("finds the words the question quotes", () => {
    expect(about("You described this as")).toContain("simple");
    expect(about("You wrote")).toEqual(expect.arrayContaining(["ASAP", "next week if possible"]));
  });

  it("finds nothing for a question about something the client never mentioned", () => {
    expect(about("Who on your side")).toEqual([]);
  });

  it("matches a quote that runs over two lines", () => {
    const s = reviewed("Need a landing\npage.");
    const own = effectiveItems(s);
    expect(questionItems('Do you want "landing page" in this project?', own)).toHaveLength(1);
  });
});

describe("opening the message in an email app", () => {
  const questions = questionRows(reviewed(SAMPLES[1].text));

  it("carries the subject and the same text as the copied message, without the subject line", () => {
    const link = mailtoLink(questions, "warm")!;
    const url = new URL(link);
    expect(url.protocol).toBe("mailto:");
    // Nobody is filled in: the user chooses who gets it.
    expect(url.pathname).toBe("");
    expect(url.searchParams.get("subject")).toBe(composeMessage(questions, "email", "warm")!.subject);
    const body = url.searchParams.get("body")!.replace(/\r\n/g, "\n");
    expect(formatQuestions(questions, "email", "warm")).toBe(`Subject: ${url.searchParams.get("subject")}\n\n${body}`);
  });

  it("writes spaces as %20, because email apps show a plus sign as a plus sign", () => {
    expect(mailtoLink(questions, "warm")).not.toContain("+");
  });

  it("is not offered when there is nothing to send, or when the link is too long to open", () => {
    expect(mailtoLink([], "warm")).toBeNull();
    const long = [{ priority: "P1" as const, text: "x".repeat(MAILTO_LIMIT) }];
    expect(mailtoLink(long, "warm")).toBeNull();
  });
});
