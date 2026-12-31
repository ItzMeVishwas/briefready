import { describe, expect, it } from "vitest";
import { createHold, createSway, FURTHEST, ripple, spread } from "@/lib/three/feel";

const FRAME = 1 / 60;
const run = (hold: ReturnType<typeof createHold>, seconds: number) => {
  const seen: number[] = [];
  for (let t = 0; t < seconds; t += FRAME) {
    hold.step(FRAME);
    seen.push(hold.turn);
  }
  return seen;
};

describe("a hit that travels through the stack", () => {
  const strongest = (distance: number) => Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(ripple(i / 100, distance))));
  const firstMove = (distance: number) => Array.from({ length: 200 }, (_, i) => i / 100).find((t) => Math.abs(ripple(t, distance)) > 1e-4)!;

  it("moves nothing before it happens and nothing once it has died away", () => {
    expect(ripple(-0.2, 0)).toBe(0);
    expect(ripple(0, 0)).toBe(0);
    expect(Math.abs(ripple(1.6, 0))).toBeLessThan(0.002);
  });

  it("presses the bar down first, as a weight would", () => {
    expect(ripple(0.04, 0)).toBeLessThan(0);
  });

  it("reaches a bar further away later and weaker", () => {
    expect(firstMove(1)).toBeGreaterThan(firstMove(0));
    expect(firstMove(3)).toBeGreaterThan(firstMove(1));
    expect(strongest(1)).toBeLessThan(strongest(0) * 0.8);
    expect(strongest(3)).toBeLessThan(strongest(1));
  });

  it("never closes the gap between two neighbours", () => {
    for (let t = 0; t < 1.6; t += 0.01) for (let d = 0; d < 6; d++) expect(Math.abs(ripple(t, d) - ripple(t, d + 1))).toBeLessThan(0.1);
  });
});

describe("taking hold of the glass", () => {
  it("stands still until somebody takes hold of it", () => {
    const hold = createHold();
    expect(hold.step(FRAME)).toBe(false);
    expect(hold.turn).toBe(0);
    expect(hold.lean).toBe(0);
  });

  it("turns with the hand", () => {
    const hold = createHold();
    hold.take(100);
    hold.move(180);
    run(hold, 0.6);
    const right = hold.turn;
    expect(right).toBeGreaterThan(0.1);
    hold.move(20);
    run(hold, 0.6);
    expect(hold.turn).toBeLessThan(-0.1);
  });

  it("resists the further it is turned, and never shows its back", () => {
    const at = (px: number) => {
      const hold = createHold();
      hold.take(0);
      hold.move(px);
      run(hold, 1.5);
      return hold.turn;
    };
    expect(at(200) - at(100)).toBeLessThan(at(100));
    expect(at(5000)).toBeLessThanOrEqual(FURTHEST);
    expect(at(-5000)).toBeGreaterThanOrEqual(-FURTHEST);
  });

  it("swings back past its place once and comes to rest where it was", () => {
    const hold = createHold();
    hold.take(0);
    hold.move(260);
    run(hold, 0.6);
    hold.release();
    const path = run(hold, 4);
    expect(Math.min(...path)).toBeLessThan(-0.005);
    expect(Math.min(...path)).toBeGreaterThan(-0.2);
    expect(hold.turn).toBe(0);
    expect(hold.lean).toBe(0);
    expect(hold.step(FRAME)).toBe(false);
  });

  it("carries on in the direction of a fling before it comes back", () => {
    const hold = createHold();
    hold.take(0);
    for (let i = 1; i <= 8; i++) {
      hold.move(i * 22);
      hold.step(FRAME);
    }
    const let_ = hold.turn;
    hold.release();
    expect(Math.max(...run(hold, 0.4))).toBeGreaterThan(let_);
  });

  it("can be caught again in the middle of a swing without a jump", () => {
    const hold = createHold();
    hold.take(0);
    hold.move(240);
    run(hold, 0.5);
    hold.release();
    run(hold, 0.15);
    const before = hold.turn;
    hold.take(500);
    hold.step(FRAME);
    expect(Math.abs(hold.turn - before)).toBeLessThan(0.06);
    run(hold, 0.8);
    expect(hold.turn).toBeCloseTo(before, 1);
  });

  it("leans against a quick turn, and only a little", () => {
    const hold = createHold();
    hold.take(0);
    hold.move(400);
    const leans: number[] = [];
    for (let i = 0; i < 30; i++) {
      hold.step(FRAME);
      leans.push(hold.lean);
    }
    expect(Math.min(...leans)).toBeLessThan(-0.2);
    expect(Math.min(...leans)).toBeGreaterThanOrEqual(-1);
  });

  it("stays calm after a long pause between two frames", () => {
    const hold = createHold();
    hold.take(0);
    hold.move(300);
    for (let i = 0; i < 40; i++) hold.step(0.05);
    expect(Math.abs(hold.turn)).toBeLessThanOrEqual(FURTHEST);
    hold.release();
    for (let i = 0; i < 120; i++) hold.step(0.05);
    expect(hold.turn).toBe(0);
  });
});

describe("glass that feels how fast the page is scrolled", () => {
  /** Scrolls by so many window heights in a second, for so long. */
  const scroll = (sway: ReturnType<typeof createSway>, speed: number, seconds: number) => {
    const seen: number[] = [];
    for (let t = 0; t < seconds; t += FRAME) {
      sway.step(speed * FRAME, FRAME);
      seen.push(sway.now);
    }
    return seen;
  };

  it("does nothing while the page stands still", () => {
    const sway = createSway();
    expect(sway.step(0, FRAME)).toBe(false);
    expect(sway.now).toBe(0);
  });

  it("follows the way the page is scrolled, down and up alike", () => {
    const down = scroll(createSway(), 2, 0.5);
    const up = scroll(createSway(), -2, 0.5);
    expect(down.at(-1)).toBeGreaterThan(0.2);
    up.forEach((value, i) => expect(value).toBeCloseTo(-down[i], 10));
  });

  it("gives more to a fast scroll than to a slow one, and never more than all of it", () => {
    const most = (speed: number) => Math.max(...scroll(createSway(), speed, 1).map(Math.abs));
    expect(most(4)).toBeGreaterThan(most(1));
    for (const speed of [20, -300, 1e6]) expect(most(speed)).toBeLessThanOrEqual(1);
  });

  it("swings back past its place, comes to rest at exactly 0 and says so", () => {
    const sway = createSway();
    scroll(sway, 3, 0.4);
    const after = scroll(sway, 0, 3);
    expect(Math.min(...after)).toBeLessThan(-0.005);
    expect(sway.now).toBe(0);
    expect(sway.step(0, FRAME)).toBe(false);
  });

  it("does not jump when a frame takes no time or the page leaps to another place", () => {
    const sway = createSway();
    sway.step(5, 0);
    expect(sway.now).toBe(0);
    sway.step(40, FRAME);
    expect(Math.abs(sway.now)).toBeLessThan(0.35);
  });

  it("moves the bars apart or together without one ever going through the next", () => {
    const smallestGap = 0.12;
    for (const sway of [-1, -0.4, 0.4, 1]) {
      expect(spread(sway, 6)).toBeCloseTo(0, 10);
      for (let bar = 0; bar < 6; bar++) expect(spread(sway, bar) - spread(sway, bar + 1)).toBeGreaterThan(-smallestGap / 2);
    }
    expect(spread(0, 0)).toBe(0);
  });
});
