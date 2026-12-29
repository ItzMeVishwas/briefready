import { describe, expect, it } from "vitest";
import { briefText, formatBrief } from "@/lib/composer/brief";
import { composeQuestions, formatQuestions } from "@/lib/composer/questions";
import { DIMENSIONS } from "@/lib/dimensions";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { propose } from "./helpers";

const review = (text: string, proposals = [] as ReturnType<typeof propose>[]) => buildReview(text, proposals);

describe("follow-up composer", () => {
  it("orders questions P1, P2, P3", () => {
    const { items, vagueTerms } = review(SAMPLES[1].text, [propose("features", "booking form")]);
    const order = composeQuestions(items, vagueTerms).map((q) => q.priority);
    expect(order).toEqual([...order].sort());
    expect(new Set(order)).toEqual(new Set(["P1", "P2", "P3"]));
  });

  it("asks one timeline question that quotes both clashing phrases", () => {
    const { items, vagueTerms } = review(SAMPLES[1].text);
    const p2 = composeQuestions(items, vagueTerms).filter((q) => q.priority === "P2");
    expect(p2).toHaveLength(1);
    expect(p2[0].text).toContain('"ASAP"');
    expect(p2[0].text).toContain('"next week if possible"');
  });

  it("asks about exclusions as scope", () => {
    const { items, vagueTerms } = review(SAMPLES[3].text, [propose("features", "blog"), propose("features", "newsletter")]);
    const q = composeQuestions(items, vagueTerms).find((x) => x.text.includes('"blog"'));
    expect(q?.priority).toBe("P1");
    expect(q?.text).toContain('"newsletter"');
  });

  it("generates a question for a blocked claim without repeating the invention", () => {
    const { items, vagueTerms } = review(SAMPLES[0].text, [propose("constraints", "budget of $5,000")]);
    const qs = composeQuestions(items, vagueTerms);
    expect(qs.some((q) => q.id === "constraints-missing")).toBe(true);
    expect(qs.map((q) => q.text).join()).not.toContain("5,000");
  });

  it("uses unique ids", () => {
    for (const s of SAMPLES) {
      const { items, vagueTerms } = review(s.text);
      const ids = composeQuestions(items, vagueTerms).map((q) => q.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  const qs = [
    { priority: "P1" as const, text: "Which pages?" },
    { priority: "P2" as const, text: "What date?" },
    { priority: "P1" as const, text: "What budget?" },
  ];

  it("formats an email with subject, intro, grouped numbering and sign-off", () => {
    const out = formatQuestions(qs, "email");
    expect(out).toMatch(/^Subject: .+\n\nHi,\n\n/);
    expect(out).toContain("P1 • Scope\n1. Which pages?\n2. What budget?");
    expect(out).toContain("P2 • Timeline\n3. What date?");
    expect(out).not.toContain("Polish");
    expect(out).toMatch(/Best regards,\n\[Your name\]$/);
  });

  it("formats chat as a shorter message with no subject or sign-off", () => {
    const out = formatQuestions(qs, "chat");
    expect(out).not.toMatch(/Subject|regards/);
    expect(out.length).toBeLessThan(formatQuestions(qs, "email").length);
    expect(out).toContain("1. Which pages?");
  });

  it("returns an empty string when there is nothing to ask", () => {
    expect(formatQuestions([], "email")).toBe("");
  });
});

describe("draft brief", () => {
  it("contains only confirmed text and marks the rest To be confirmed", () => {
    const { items } = review(SAMPLES[1].text, [
      propose("features", "booking form"), propose("deliverables", "simple landing page"), propose("content", "stock photos"),
    ]);
    expect(briefText(items, "features")).toBe("Booking form");
    expect(briefText(items, "deliverables")).toBe("Landing page");
    for (const id of ["content", "timeline", "done"] as const)
      expect(briefText(items, id)).toBe("To be confirmed");
  });

  it("keeps markers and separates facts from open points", () => {
    const { items } = review(SAMPLES[3].text, [propose("features", "booking form"), propose("features", "blog")]);
    const out = formatBrief({
      fields: DIMENSIONS.map((d) => ({ label: d.label, text: briefText(items, d.id) })),
      checklist: [{ text: "Booking form", done: false }],
      openPoints: ['"blog" (Features): may be excluded'],
    });
    expect(out).toContain("## Project brief");
    expect(out).toContain("To be confirmed");
    expect(out).toContain("- [ ] Booking form");
    expect(out.indexOf("## Not confirmed yet")).toBeGreaterThan(out.indexOf("## Deliverables checklist"));
  });
});
