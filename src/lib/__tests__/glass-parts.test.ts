import { describe, expect, it } from "vitest";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import type { Proposal } from "@/lib/schema";
import { firstLook } from "@/lib/workspace/first-look";
import { firstParts, glassParts } from "@/lib/workspace/glass";
import { initialState, reduce, type WorkspaceState } from "@/lib/workspace/state";
import { propose } from "./helpers";

function reviewed(text: string, proposals: Proposal[], from = initialState): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, proposals);
  const telemetry = { engine: "test", vagueCount: vagueTerms.length, cached: false, latencyMs: 1, ...counts };
  return reduce(from, { type: "reviewed", text, response: { items, vagueTerms, telemetry } });
}
const line = (parts: ReturnType<typeof glassParts>, id: string) => parts.find((p) => p.id === id)!;

describe("what each glass bar of the workspace says", () => {
  const salon = reviewed(SAMPLES[1].text, [propose("features", "booking form")]);

  it("engraves the brief line of a settled part", () => {
    expect(line(glassParts(salon), "features")).toMatchObject({ state: "confirmed", line: "Booking form" });
  });

  it("shows the client's own vague words in a part that is still open", () => {
    expect(line(glassParts(salon), "timeline")).toMatchObject({ state: "unclear", line: "ASAP; next week if possible" });
  });

  it("says nothing for a part the client never mentioned, so the glass reads To be confirmed", () => {
    expect(line(glassParts(salon), "responsibilities")).toMatchObject({ state: "missing", line: null });
  });

  it("tells settled words from open ones, even where the part has something left to decide", () => {
    const text = "We need a booking form. Maybe a gallery too.";
    const both = glassParts(reviewed(text, [propose("features", "booking form"), propose("features", "gallery")]));
    expect(line(both, "features")).toMatchObject({ state: "unclear", line: "Booking form", sure: true });
    expect(line(glassParts(salon), "timeline")).toMatchObject({ state: "unclear", sure: false });
    expect(line(glassParts(salon), "features").sure).toBe(true);
  });

  it("shows what the user wrote, in their own colour", () => {
    const s = reduce(salon, { type: "editBrief", id: "timeline", text: "Launch on 14 February 2027" });
    expect(line(glassParts(s), "timeline")).toMatchObject({ state: "user", line: "Launch on 14 February 2027" });
  });

  it("keeps personal details out of the picture while the guard is on", () => {
    const text = "We need a booking form. Send the drafts to asha@example.com please.";
    const proposals = [propose("responsibilities", "Send the drafts to asha@example.com")];
    const on = glassParts(reviewed(text, proposals, { ...initialState, piiOn: true }));
    const off = glassParts(reviewed(text, proposals, { ...initialState, piiOn: false }));
    expect(line(on, "responsibilities").line).toContain("[EMAIL_1]");
    expect(JSON.stringify(on)).not.toContain("asha@example.com");
    expect(line(off, "responsibilities").line).toContain("asha@example.com");
  });
});

describe("what the glass says while a message is being typed", () => {
  it("is blank before there is anything to read", () => {
    expect(firstParts(null, []).every((p) => p.state === null && p.line === null)).toBe(true);
  });

  it("shows the words the rules found, and never a thing to leave out as if it were wanted", () => {
    const parts = firstParts(firstLook("We need a landing page. No blog please."), []);
    expect(line(parts, "deliverables").line).toMatch(/landing page/i);
    for (const { line: said } of parts) if (said && /blog/i.test(said)) expect(said).toMatch(/leave out|no blog/i);
  });

  it("masks an address in the box as well", () => {
    const parts = firstParts(firstLook("We need a landing page. Asha will send the logo to asha@example.com."), ["Asha"]);
    expect(JSON.stringify(parts)).not.toContain("asha@example.com");
    expect(JSON.stringify(parts)).not.toMatch(/\bAsha\b/);
  });
});
