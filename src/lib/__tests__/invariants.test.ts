import { describe, expect, it } from "vitest";
import { DIMENSION_IDS } from "@/lib/dimensions";
import { maskPII } from "@/lib/pii/masker";
import { SAMPLES } from "@/lib/samples";
import { checkShared, sharedBrief } from "@/lib/share/shared-brief";
import { snapSpan, unusedSentences } from "@/lib/workspace/pick";
import { effectiveItems, parseSaved, reduce, type Action } from "@/lib/workspace/state";
import { NOTHING_TO_UNDO, record, redo, undo } from "@/lib/workspace/undo";
import { choicesFor, openPoints } from "@/lib/workspace/walkthrough";
import { ADVERSARIAL_CASES } from "./fixtures/adversarial";
import { reviewedState } from "./helpers";

const MESSY = [
  "Hi, this is Asha Rao 😀 asha@x.in. Don’t call 98765 43210 about the blog.\n\n• Landing page\n• Shop — no, not a shop!\nThanks,\nAsha Rao",
  "Need “café” menü page… ASAP!!! Budget Rs. 40,000 (max). Mail me: a.b@c.co.uk or b@c.io, 98765-43210 / +44 20 7946 0958",
];
const TEXTS = [...SAMPLES, ...ADVERSARIAL_CASES].map((s) => s.text).concat(MESSY);

/** The same "random" choices on every run, so a failure can be looked into. */
function dice(seed: number) {
  let at = seed;
  return (sides: number) => (at = (at * 48271) % 2147483647) % sides;
}

describe.each(TEXTS.map((text, i) => ({ text, i })))("whatever a user does with message $i", ({ text, i }) => {
  it.each([0, 1, 2])("keeps every promise (round %i)", (round) => {
    const roll = dice(1 + i * 101 + round * 7919);
    let start = reduce(reviewedState(text), { type: "pii", on: round !== 1 });
    if (round === 2) start = reduce(start, { type: "addName", name: "Asha Rao" });
    const details = maskPII(text, start.names).replacements;
    let state = start;
    let timeline = NOTHING_TO_UNDO;
    const act = (action: Action) => {
      const next = reduce(state, action);
      timeline = record(timeline, state, next, action);
      state = next;
    };
    for (let n = 0; n < 8; n++) {
      const span = snapSpan(text, [roll(text.length + 1), roll(text.length + 1)], details);
      const points = openPoints(state);
      if (n % 2 === 0 && span) act({ type: "cite", dimension: DIMENSION_IDS[roll(7)], span });
      else if (points.length > 0) {
        const point = points[roll(points.length)];
        const choices = choicesFor(point);
        act(choices[roll(choices.length)].action ?? { type: "override", id: point.id, status: "Confirmed", label: "My own words" });
      }
    }

    const items = effectiveItems(state);
    for (const item of items) {
      if (item.span) expect(text.slice(...item.span)).toBe(item.sourceQuote);
      if (item.status === "Confirmed" && !item.byUser) expect(item.exclusionFlag).toBe(false);
    }
    for (const [from, to] of unusedSentences(text, items)) expect(items.some(({ span }) => span && span[0] < to && span[1] > from)).toBe(false);

    const shared = sharedBrief(state)!;
    if (state.piiOn) for (const { value } of details) expect(JSON.stringify(shared)).not.toContain(value);
    const proofs = checkShared(shared).parts.flatMap((p) => p.lines.map((l) => l.proof));
    expect(proofs).not.toContain("not found");
    // The user may include something the client seems to refuse. Nobody else may.
    const included = items.filter((item) => item.byUser && item.status === "Confirmed" && item.span).length;
    expect(proofs.filter((p) => p === "ruled out").length).toBeLessThanOrEqual(included);

    expect(parseSaved(JSON.stringify(state))).toEqual(state);
    const end = state;
    for (let back = undo(timeline, state); back; back = undo(timeline, state)) ({ timeline, state } = back);
    expect(state).toEqual(start);
    for (let on = redo(timeline, state); on; on = redo(timeline, state)) ({ timeline, state } = on);
    expect(state).toEqual(end);
  });
});
