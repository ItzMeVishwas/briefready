import { describe, expect, it } from "vitest";
import { readTheme, THEME_KEY, themeScript } from "../theme/theme";

/** Runs the script the page carries in its head against a stand-in for the browser. */
function firstPaint(read: () => string | null) {
  const attributes: Record<string, string> = {};
  const meta: Record<string, string> = {};
  const document = {
    documentElement: { setAttribute: (name: string, value: string) => void (attributes[name] = value) },
    querySelector: () => ({ setAttribute: (name: string, value: string) => void (meta[name] = value) }),
  };
  new Function("document", "localStorage", themeScript)(document, { getItem: read });
  return { theme: attributes["data-theme"], bar: meta.content };
}

describe("theme", () => {
  it("is dark until the visitor chooses light", () => {
    expect(readTheme(null)).toBe("dark");
    expect(readTheme("dark")).toBe("dark");
    expect(readTheme("light")).toBe("light");
  });

  it("ignores a saved value it does not know", () => {
    expect(readTheme("sepia")).toBe("dark");
    expect(firstPaint(() => "\"><script>").theme).toBeUndefined();
  });

  it("puts a saved light theme on the page before the first paint", () => {
    expect(firstPaint((...key: unknown[]) => (key[0] === THEME_KEY ? "light" : null))).toEqual({ theme: "light", bar: "#F1F4F9" });
  });

  it("leaves the page as it was sent when the theme is dark or storage is blocked", () => {
    expect(firstPaint(() => "dark").theme).toBeUndefined();
    expect(firstPaint(() => { throw new Error("blocked"); }).theme).toBeUndefined();
  });
});
