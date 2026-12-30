import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BAR } from "@/lib/theme/theme";
import { createPalette } from "@/lib/three/palette";
import type { Theme } from "@/lib/theme/theme";

const css = readFileSync("src/app/globals.css", "utf8");
const block = (selector: string) => {
  const from = css.indexOf(`${selector} {`);
  return Object.fromEntries([...css.slice(from, css.indexOf("\n}", from)).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map(([, name, hex]) => [name, hex.toLowerCase()]));
};
const dark = block(":root");
const THEMES: Record<Theme, Record<string, string>> = { dark, light: { ...dark, ...block(':root[data-theme="light"]') } };

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};
const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const at = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
  return (at * 60 + 360) % 360;
};

const SURFACES = ["background", "card", "recessed", "sheet", "sheet-top", "popover", "letter"];

describe.each(["dark", "light"] as const)("the colours of the %s theme", (theme) => {
  const of = THEMES[theme];
  const check = (text: string, surface: string, least: number) => {
    expect(of[text], text).toBeDefined();
    expect(of[surface], surface).toBeDefined();
    expect(contrast(of[text], of[surface]), `${text} on ${surface}`).toBeGreaterThanOrEqual(least);
  };

  it("keeps text easy to read on every surface", () => {
    for (const surface of SURFACES) {
      check("foreground", surface, 10);
      check("body", surface, 8);
      // Small text is where a pale theme starts to look blurred, so it needs more than the 4.5 the standard asks for.
      check("muted-foreground", surface, 5.5);
    }
  });

  it("keeps links and the three states readable on every surface", () => {
    for (const surface of SURFACES) for (const text of ["primary", "confirmed", "unclear", "missing"]) check(text, surface, 4.5);
    for (const state of ["confirmed", "unclear", "missing"]) {
      check(state, `${state}-surface`, 4.5);
      check("foreground", `${state}-surface`, 7);
    }
  });

  it("keeps words readable on filled buttons and on what is selected", () => {
    check("primary-foreground", "primary", 4.5);
    check("on-action", "action", 7);
    check("on-selected", "selected", 7);
    check("foreground", "selected", 7);
  });

  it("draws the outline of every control strongly enough to see", () => {
    for (const surface of SURFACES) check("input", surface, 3);
  });

  it("has one accent, and it is blue: not the cyan of a trading screen, and not violet", () => {
    for (const name of ["primary", "ring", "select", "glass-line"]) {
      expect(hue(of[name]), name).toBeGreaterThan(210);
      expect(hue(of[name]), name).toBeLessThan(230);
    }
  });

  it("gives the glass and the browser's own bar the colour of the page", () => {
    const desk = createPalette(theme).desk.toArray().map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
    expect(`#${desk}`).toBe(of.background);
    expect(BAR[theme].toLowerCase()).toBe(of.background);
  });
});
