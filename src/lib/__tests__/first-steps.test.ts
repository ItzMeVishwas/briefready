import { afterEach, describe, expect, it, vi } from "vitest";
import { earlyScript, takeEarlyPress } from "@/lib/client/early";
import { SAMPLES } from "@/lib/samples";
import { foundNothing } from "@/lib/workspace/readiness";
import { effectiveItems } from "@/lib/workspace/state";
import { propose, reviewedState } from "./helpers";

describe("a message with no request in it", () => {
  it.each(["hi", "asdkjh qwe zxc", "hello, how are you?", "ok thanks"])("is named as one: %s", (text) => {
    expect(foundNothing(effectiveItems(reviewedState(text)))).toBe(true);
  });
  it("stays one when the AI makes something up for it", () => {
    expect(foundNothing(effectiveItems(reviewedState("hi", [propose("deliverables", "a website")])))).toBe(true);
  });
  it("is not said about a real request, however short or vague", () => {
    for (const { text } of SAMPLES) expect(foundNothing(effectiveItems(reviewedState(text)))).toBe(false);
    expect(foundNothing(effectiveItems(reviewedState("something modern", [propose("constraints", "something modern")])))).toBe(false);
  });
});

/** The script runs in a page that has not loaded its code yet, so it is tested as the text it is. */
describe("a button pressed before the page is ready", () => {
  function pageWith() {
    const heard: Record<string, (e: unknown) => void> = {};
    const attributes: Record<string, string> = {};
    const page = {
      addEventListener: (type: string, run: (e: unknown) => void) => { heard[type] = run; },
      documentElement: { setAttribute: (k: string, v: string) => { attributes[k] = v; }, removeAttribute: (k: string) => { delete attributes[k]; } },
    };
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", globalThis);
    new Function(earlyScript)();
    const press = (id: string | null) => heard.click({ target: { closest: () => (id ? { getAttribute: () => id } : null) } });
    return { press, heard, attributes };
  }
  afterEach(() => vi.unstubAllGlobals());

  it("is remembered once, and shown as waiting until then", () => {
    const { press, attributes } = pageWith();
    press("case-2");
    expect(attributes["data-early-press"]).toBe("case-2");
    expect(takeEarlyPress()).toBe("case-2");
    expect(attributes["data-early-press"]).toBeUndefined();
    expect(takeEarlyPress()).toBeNull();
  });
  it("keeps the last one, and forgets nothing when the visitor clicks beside it", () => {
    const { press } = pageWith();
    press("case-1");
    press("review");
    press(null);
    expect(takeEarlyPress()).toBe("review");
  });
  it("takes Ctrl+Enter in the box for the button", () => {
    const { heard } = pageWith();
    heard.keydown({ key: "Enter", ctrlKey: false, metaKey: false, target: { tagName: "TEXTAREA" } });
    expect(takeEarlyPress()).toBeNull();
    const again = pageWith();
    again.heard.keydown({ key: "Enter", ctrlKey: true, metaKey: false, target: { tagName: "TEXTAREA" } });
    expect(takeEarlyPress()).toBe("review");
  });
  it("stops listening once the page has taken over, so nothing runs twice", () => {
    const { press } = pageWith();
    takeEarlyPress();
    press("case-1");
    expect(takeEarlyPress()).toBeNull();
  });
  it("is quiet where the script never ran", () => expect(takeEarlyPress()).toBeNull());
});
