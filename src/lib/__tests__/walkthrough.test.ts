import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/samples";
import { briefRows, effectiveItems, hasEdits, questionRows, reduce, type WorkspaceState } from "@/lib/workspace/state";
import { choicesFor, openPoints } from "@/lib/workspace/walkthrough";
import { apply, propose, reviewedState } from "./helpers";

const salon = reviewedState(SAMPLES[1].text);
const point = (s: WorkspaceState, find: string) => openPoints(s).find((p) => p.quote === find || p.dimension === find)!;
const brief = (s: WorkspaceState, id: string) => briefRows(s).find((r) => r.id === id)!;

describe("the points still open", () => {
  it("is one per unclear item and one per part the message never mentions", () => {
    const points = openPoints(salon);
    expect(points.filter((p) => p.kind === "unclear").map((p) => p.quote)).toEqual(expect.arrayContaining(["simple", "clean", "ASAP", "next week if possible"]));
    expect(points.filter((p) => p.kind === "missing").map((p) => p.dimension)).toEqual(["content", "responsibilities"]);
    expect(points.every((p) => p.decision === "open")).toBe(true);
  });

  it("says why each one is open", () => {
    for (const p of openPoints(salon)) expect(p.why.length).toBeGreaterThan(10);
    expect(point(salon, "content").why).toBe("The message does not mention this.");
  });

  it("names a claim the gate blocked, when nothing else was found for that part", () => {
    const s = reviewedState("Need a landing page", [propose("deliverables", "landing page"), propose("timeline", null, "Confirmed", "Launch in May")]);
    expect(point(s, "timeline").why).toContain("Launch in May");
  });

  it("is empty before a review", () => {
    expect(openPoints({ ...salon, reviewed: null })).toEqual([]);
  });
});

describe("deciding a point", () => {
  it("keeps the point on the list, so the count does not jump about", () => {
    const total = openPoints(salon).length;
    const s = reduce(salon, { type: "override", id: point(salon, "ASAP").id, status: "Confirmed" });
    expect(openPoints(s)).toHaveLength(total);
    expect(point(s, "ASAP").decision).toBe("settled");
  });

  it("asks the client: the item stays unclear, and its question is in the message", () => {
    const target = point(salon, "ASAP");
    const question = questionRows(salon).find((q) => q.text.includes('"ASAP"'))!;
    const without = apply(salon, { type: "toggleQuestion", id: question.id });
    const s = reduce(without, { type: "ask", id: target.id });
    expect(point(s, "ASAP").decision).toBe("asked");
    expect(effectiveItems(s).find((i) => i.id === target.id)?.status).toBe("Unclear");
    expect(questionRows(s).find((q) => q.id === question.id)?.included).toBe(true);
    expect(hasEdits(s)).toBe(true);
  });

  it("brings back a question the user had removed", () => {
    const missing = point(salon, "content");
    const gone = reduce(salon, { type: "removeQuestion", id: "content-missing" });
    expect(questionRows(reduce(gone, { type: "ask", id: missing.id })).some((q) => q.id === "content-missing")).toBe(true);
  });

  it("lets a later answer replace an earlier one, both ways", () => {
    const { id } = point(salon, "ASAP");
    const asked = reduce(salon, { type: "ask", id });
    const settled = reduce(asked, { type: "override", id, status: "Confirmed", label: "Live by 5 May" });
    expect(point(settled, "ASAP").decision).toBe("settled");
    expect(settled.asked).toEqual([]);
    const back = reduce(settled, { type: "ask", id });
    expect(point(back, "ASAP").decision).toBe("asked");
    expect(brief(back, "timeline").text).toBe("To be confirmed");
  });

  it("counts a brief line the user wrote as settled", () => {
    const s = reduce(salon, { type: "editBrief", id: "responsibilities", text: "Priya signs off" });
    expect(point(s, "responsibilities").decision).toBe("settled");
  });

  it("ignores an id it does not know", () => {
    expect(reduce(salon, { type: "ask", id: "nope" })).toBe(salon);
  });
});

describe("the choices for a point", () => {
  const labels = (s: WorkspaceState, find: string) => choicesFor(point(s, find)).map((c) => c.label);

  it("fit the kind of point", () => {
    expect(labels(salon, "simple")).toEqual(["Ask the client", "I know what they mean", "Take it as written"]);
    expect(labels(salon, "content")).toEqual(["Ask the client", "I know the answer"]);
    const negated = reviewedState("Landing page. Don't add a blog.", [propose("deliverables", "Landing page"), propose("features", "blog")]);
    const blog = openPoints(negated).find((p) => p.kind === "exclusion")!;
    expect(choicesFor(blog).map((c) => c.label)).toEqual(["Leave it out", "Include it", "Ask the client"]);
  });

  it("each lead to what they say", () => {
    const negated = reviewedState("Landing page. Don't add a blog.", [propose("deliverables", "Landing page"), propose("features", "blog")]);
    const blog = openPoints(negated).find((p) => p.kind === "exclusion")!;
    const [out, include] = choicesFor(blog).map((c) => (c.action ? reduce(negated, c.action) : negated));
    expect(brief(out, "features").text).toMatch(/^Not included: /);
    expect(brief(include, "features").text).not.toContain("Not included");
    const written = choicesFor(point(salon, "simple"))[2].action!;
    expect(brief(reduce(salon, written), "constraints").text).toContain("Simple");
  });

  it("never offer to ask when there is no question to send", () => {
    const logo = reviewedState("Need a logo", [propose("deliverables", "logo")]);
    const features = openPoints(logo).find((p) => p.dimension === "features")!;
    expect(features.question).toBeNull();
    expect(choicesFor(features).map((c) => c.label)).toEqual(["I know the answer"]);
  });
});
