import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CARD_GAP, EDGE, inView, mixBox, placeCard, unite, type Box } from "@/lib/guide/place";
import { LANDING_GUIDE, WORKSPACE_GUIDE } from "@/lib/guide/steps";

const window_ = { width: 1440, height: 900 };
const card = { width: 352, height: 220 };
const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height });
const apart = (a: Box, b: Box) => a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;

describe("where the card stands", () => {
  it("stands beside the lit part, on the side with room", () => {
    const left = placeCard(box(100, 300, 400, 200), card, window_);
    expect(left.left).toBe(500 + CARD_GAP);
    const right = placeCard(box(1000, 300, 400, 200), card, window_);
    expect(right.left).toBe(1000 - CARD_GAP - card.width);
  });
  it("goes under or over a part as wide as the window", () => {
    expect(placeCard(box(20, 80, 1400, 300), card, window_).top).toBe(380 + CARD_GAP);
    expect(placeCard(box(20, 500, 1400, 380), card, window_).top).toBe(500 - CARD_GAP - card.height);
  });
  it.each([
    box(0, 0, 200, 100), box(1300, 0, 140, 60), box(600, 850, 300, 50), box(596, 56, 832, 832), box(20, 60, 560, 820), box(20, 160, 800, 600), box(690, 60, 660, 820),
  ])("never covers the part it is about: %o", (target) => {
    const at = placeCard(target, card, window_);
    expect(apart({ ...at, ...card }, target)).toBe(true);
    expect(at.left).toBeGreaterThanOrEqual(EDGE);
    expect(at.top).toBeGreaterThanOrEqual(EDGE);
    expect(at.left + card.width).toBeLessThanOrEqual(window_.width - EDGE);
    expect(at.top + card.height).toBeLessThanOrEqual(window_.height - EDGE);
  });
  it("stays in the window when the lit part fills all of it", () => {
    const at = placeCard(box(0, 0, 1440, 900), card, window_);
    expect(at).toEqual({ left: 1440 - EDGE - card.width, top: 900 - EDGE - card.height });
  });
  it("lies along the bottom of a phone, and along the top when the lit part is down there", () => {
    const phone = { width: 390, height: 844 };
    const small = { width: 366, height: 200 };
    expect(placeCard(box(20, 100, 350, 200), small, phone)).toEqual({ left: EDGE, top: 844 - EDGE - 200 });
    expect(placeCard(box(20, 700, 350, 120), small, phone)).toEqual({ left: EDGE, top: EDGE });
  });
  it("stands in the lower middle when there is nothing to light up", () => {
    expect(placeCard(null, card, window_)).toEqual({ left: (1440 - 352) / 2, top: 900 - EDGE - 220 });
  });
});

describe("what is lit", () => {
  it("covers several parts with one frame", () => {
    expect(unite([box(10, 10, 100, 100), box(50, 200, 300, 20)])).toEqual(box(10, 10, 340, 210));
    expect(unite([])).toBeNull();
  });
  it("moves from one part to the next", () => {
    expect(mixBox(box(0, 0, 100, 100), box(100, 200, 300, 100), 0.5)).toEqual(box(50, 100, 200, 100));
    expect(mixBox(box(0, 0, 100, 100), box(100, 200, 300, 100), 1)).toEqual(box(100, 200, 300, 100));
  });
  it("scrolls only when a part is out of sight, and counts a tall part as seen from its top", () => {
    expect(inView(box(0, 100, 100, 100), window_)).toBe(true);
    expect(inView(box(0, 850, 100, 100), window_)).toBe(false);
    expect(inView(box(0, -10, 100, 100), window_)).toBe(false);
    expect(inView(box(0, 60, 100, 2000), window_)).toBe(true);
  });
});

describe("the steps", () => {
  it("is short enough to be finished", () => {
    expect(LANDING_GUIDE.length).toBeLessThanOrEqual(4);
    expect(WORKSPACE_GUIDE.length).toBeLessThanOrEqual(5);
  });
  it.each([...LANDING_GUIDE, ...WORKSPACE_GUIDE])("$id is quick to read", ({ title, text }) => {
    expect(title.length).toBeLessThanOrEqual(44);
    expect(text.length).toBeLessThanOrEqual(210);
    expect(`${title} ${text}`).not.toMatch(/[!\u2014]|simply|just /);
  });
  it("speaks of what is there today", () => {
    expect(JSON.stringify([LANDING_GUIDE, WORKSPACE_GUIDE])).not.toMatch(/soon|coming|next version|contradict|readiness|sign[- ]?off|\bPDF\b/i);
  });
});

describe("asking, once", () => {
  const store = new Map<string, string>();
  const blocked = { on: false };
  const load = async () => {
    vi.resetModules();
    return import("@/lib/client/guide");
  };
  beforeEach(() => {
    store.clear();
    blocked.on = false;
    const guard = <T,>(run: () => T) => {
      if (blocked.on) throw new Error("blocked");
      return run();
    };
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => guard(() => store.get(key) ?? null),
      setItem: (key: string, value: string) => guard(() => void store.set(key, value)),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("asks a new visitor, and never again after an answer", async () => {
    const guide = await load();
    expect(guide.shouldAsk()).toBe(true);
    guide.declineGuide();
    expect(guide.shouldAsk()).toBe(false);
    expect((await load()).shouldAsk()).toBe(false);
  });
  it("takes a started guide for an answer", async () => {
    const guide = await load();
    guide.startGuide("landing");
    expect(guide.currentGuide()).toEqual({ page: "landing", first: 0, at: 0 });
    expect((await load()).shouldAsk()).toBe(false);
  });
  it("does not nag when the answer cannot be saved", async () => {
    blocked.on = true;
    const guide = await load();
    expect(guide.shouldAsk()).toBe(true);
    guide.declineGuide();
    expect(guide.shouldAsk()).toBe(false);
  });
  it("goes on in the workspace, past the first step when a message is there already", async () => {
    const guide = await load();
    guide.arriveAt("workspace", 0);
    expect(guide.currentGuide()).toBeNull();
    guide.startGuide("landing");
    guide.moveGuide(2);
    guide.arriveAt("workspace", 1);
    expect(guide.currentGuide()).toEqual({ page: "workspace", first: 1, at: 1 });
    guide.arriveAt("workspace", 0);
    expect(guide.currentGuide()).toEqual({ page: "workspace", first: 1, at: 1 });
  });
  it("ends when the visitor goes back to the first page", async () => {
    const guide = await load();
    guide.startGuide("workspace");
    guide.arriveAt("landing", 0);
    expect(guide.currentGuide()).toBeNull();
  });
  it("never moves before its first step, and tells its listeners", async () => {
    const guide = await load();
    const heard = vi.fn();
    guide.subscribeGuide(heard);
    guide.startGuide("workspace", 1);
    guide.moveGuide(0);
    expect(guide.currentGuide()?.at).toBe(1);
    guide.stopGuide();
    expect(guide.currentGuide()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(3);
  });
});
