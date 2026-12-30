import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/samples";
import { briefRows, initialState, reduce, type Action, type WorkspaceState } from "@/lib/workspace/state";
import { NOTHING_TO_UNDO, record, redo, undo, type Timeline } from "@/lib/workspace/undo";
import { reviewedState } from "./helpers";

const start = reviewedState(SAMPLES[1].text);
const run = (state: WorkspaceState, ...actions: Action[]) =>
  actions.reduce(
    ([s, t]: [WorkspaceState, Timeline], action) => {
      const next = reduce(s, action);
      return [next, record(t, s, next, action)] as [WorkspaceState, Timeline];
    },
    [state, NOTHING_TO_UNDO] as [WorkspaceState, Timeline],
  );
const line = (s: WorkspaceState, id: string) => briefRows(s).find((r) => r.id === id)!.text;

describe("undo and redo", () => {
  it("steps back through every kind of edit, and forward again", () => {
    const [state, timeline] = run(
      start,
      { type: "editBrief", id: "timeline", text: "5 May" },
      { type: "addCheck", text: "Logo" },
      { type: "removeQuestion", id: "content-missing" },
    );
    const one = undo(timeline, state)!;
    expect(one.state.questions.removed).toEqual([]);
    const two = undo(one.timeline, one.state)!;
    expect(two.state.checklist.added).toEqual([]);
    const three = undo(two.timeline, two.state)!;
    expect(three.state).toEqual(start);
    expect(undo(three.timeline, three.state)).toBeNull();
    const again = redo(three.timeline, three.state)!;
    expect(line(again.state, "timeline")).toBe("5 May");
  });

  it("forgets the way forward once something new is done", () => {
    const [state, timeline] = run(start, { type: "addCheck", text: "Logo" });
    const back = undo(timeline, state)!;
    const next = reduce(back.state, { type: "addCheck", text: "Flyer" });
    expect(redo(record(back.timeline, back.state, next, { type: "addCheck", text: "Flyer" }), next)).toBeNull();
  });

  it("leaves settings and the text in the box alone", () => {
    const [state, timeline] = run(start, { type: "addCheck", text: "Logo" }, { type: "pii", on: false }, { type: "draft", text: "new words" }, { type: "tone", tone: "direct" });
    expect(timeline.past).toHaveLength(1);
    const back = undo(timeline, state)!.state;
    expect(back).toMatchObject({ piiOn: false, draft: "new words", tone: "direct" });
    expect(back.checklist.added).toEqual([]);
  });

  it("does not record an edit that changed nothing", () => {
    expect(run(start, { type: "editCheck", id: "nope", text: "x" }, { type: "addCheck", text: " " })[1]).toBe(NOTHING_TO_UNDO);
  });

  it("starts over with a new review, a restored one or a cleared session", () => {
    const { text, response } = start.reviewed!;
    for (const action of [{ type: "reviewed", text, response }, { type: "restore", state: start }, { type: "clear" }] satisfies Action[]) {
      expect(run(start, { type: "addCheck", text: "Logo" }, action)[1]).toBe(NOTHING_TO_UNDO);
    }
    expect(undo(NOTHING_TO_UNDO, initialState)).toBeNull();
  });

  it("keeps a sensible number of steps", () => {
    const many = Array.from({ length: 130 }, (_, i): Action => ({ type: "addCheck", text: `Item ${i}` }));
    expect(run(start, ...many)[1].past).toHaveLength(100);
  });
});
