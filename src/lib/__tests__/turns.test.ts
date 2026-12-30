import { describe, expect, it, vi } from "vitest";
import { createTurns } from "@/lib/client/turns";
import { inTwo, shorten } from "@/lib/three/words";

describe("which 3D scene may draw", () => {
  it("starts with the gate, and hands over only once the gate is out of sight", () => {
    const turns = createTurns();
    expect(turns.holder()).toBe("gate");
    turns.report("gate", true);
    turns.report("brief", true);
    expect(turns.holder()).toBe("gate");
    turns.report("gate", false);
    expect(turns.holder()).toBe("brief");
  });

  it("gives the gate its turn back when it is on screen again", () => {
    const turns = createTurns();
    turns.report("brief", true);
    turns.report("gate", true);
    expect(turns.holder()).toBe("gate");
  });

  it("changes nothing while neither is near, so scrolling past does not rebuild a scene", () => {
    const turns = createTurns();
    const told = vi.fn();
    turns.subscribe(told);
    turns.report("gate", true);
    turns.report("gate", false);
    expect(turns.holder()).toBe("gate");
    turns.report("brief", true);
    turns.report("brief", false);
    expect(turns.holder()).toBe("brief");
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("stops telling whoever has left", () => {
    const turns = createTurns();
    const told = vi.fn();
    turns.subscribe(told)();
    turns.report("brief", true);
    expect(told).not.toHaveBeenCalled();
  });
});

describe("a line that needs two rows", () => {
  const width = (text: string) => text.length;

  it("is broken at the space that leaves the rows most alike, and loses nothing", () => {
    expect(inTwo("one two three four", width)).toEqual(["one two", "three four"]);
    const said = "Mobile-friendly; No blog, no shop, no login; Budget: Up to $900, on WordPress";
    expect(inTwo(said, width).join(" ")).toBe(said);
  });

  it("stays whole when there is nowhere to break it", () => {
    expect(inTwo("WordPress", width)).toEqual(["WordPress"]);
  });
});

describe("a line that is too long for its bar", () => {
  const upTo = (letters: number) => (part: string) => part.length <= letters;

  it("stays whole when it fits", () => expect(shorten("Logo and 12 photos", upTo(20))).toBe("Logo and 12 photos"));

  it("ends after a whole word, without a comma before the dots", () => {
    expect(shorten("Mobile-friendly; No blog, no shop, no login", upTo(27))).toBe("Mobile-friendly; No blog…");
  });

  it("keeps at least its first word", () => {
    expect(shorten("Mobile-friendly; No blog", upTo(3))).toBe("Mobile-friendly…");
    expect(shorten("Mobile-friendly", upTo(3))).toBe("Mobile-friendly");
  });
});
