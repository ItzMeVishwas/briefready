import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const layout = readFileSync("src/app/layout.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

describe("the frame around every page", () => {
  // A translating browser swaps the text under React's hands: the page then stops working, or shows old words.
  // And a client's words are only proof as they were written.
  it("tells the browser not to translate it", () => {
    expect(layout).toMatch(/<html[^>]*\stranslate="no"/);
    expect(layout).toMatch(/other:\s*\{\s*google:\s*"notranslate"\s*\}/);
  });

  it("keeps what the keyboard reaches clear of the bars at the edges of a phone", () => {
    expect(css).toMatch(/:root:has\(\[data-pane-body\]\)\s*\{[^}]*scroll-padding:/);
  });
});
