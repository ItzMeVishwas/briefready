import { describe, expect, it } from "vitest";
import { createDetail, LEAST } from "@/lib/three/detail";

const run = (frames: number, gap: number, detail = createDetail()) => {
  for (let i = 0; i < frames; i++) detail.took(gap);
  return detail;
};

describe("how finely the glass is drawn", () => {
  it("starts at full detail, and stays there on a machine that keeps up", () => {
    expect(createDetail().now).toBe(1);
    expect(run(600, 17).now).toBe(1);
  });

  it("gives up some detail once frames are slow for a while, but not after a single hitch", () => {
    const detail = createDetail();
    detail.took(400);
    expect(detail.now).toBe(1);
    run(60, 45, detail);
    expect(detail.now).toBeLessThan(1);
  });

  it("reacts within a second and a half when the machine cannot keep up at all", () => {
    const detail = createDetail();
    let spent = 0;
    while (detail.now === 1 && spent < 10_000) {
      detail.took(110);
      spent += 110;
    }
    expect(spent).toBeLessThan(1500);
  });

  it("never drops below the least it may show", () => {
    expect(run(5000, 90).now).toBe(LEAST);
  });

  it("takes detail back when the slowness was only the page loading", () => {
    const detail = run(60, 45);
    expect(detail.now).toBeLessThan(1);
    expect(run(400, 16, detail).now).toBe(1);
  });

  it("does not swing back and forth on a machine that is only fast at low detail", () => {
    const detail = createDetail();
    let changes = 0;
    let before = detail.now;
    for (let i = 0; i < 6000; i++) {
      // Full detail costs this machine 45 ms, and anything less runs smoothly.
      detail.took(detail.now === 1 ? 45 : 16);
      if (detail.now !== before) changes++;
      before = detail.now;
    }
    expect(detail.now).toBeLessThan(1);
    expect(changes).toBeLessThanOrEqual(3);
  });
});
