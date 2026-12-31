import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { linkMail, mailtoLink } from "@/lib/composer/mailto";
import { formatQuestions, NAME_HERE } from "@/lib/composer/questions";

const ASK = [{ priority: "P1" as const, text: "Which pages?" }];

describe("the name under the reply", () => {
  it.each(["concise", "warm", "direct"] as const)("signs an email in the %s tone", (tone) => {
    expect(formatQuestions(ASK, "email", tone, [], null, "Asha Rao")).toMatch(/,\nAsha Rao$/);
    expect(formatQuestions(ASK, "email", tone, [], null, "Asha Rao")).not.toContain(NAME_HERE);
  });

  it("leaves the place open while no name is known", () => {
    expect(formatQuestions(ASK, "email", "warm")).toMatch(/Best regards,\n\[Your name\]$/);
    expect(formatQuestions(ASK, "email", "warm", [], null, "")).toMatch(/\[Your name\]$/);
  });

  it("takes the name letter for letter, and signs the email app's message too", () => {
    expect(formatQuestions(ASK, "email", "warm", [], null, "A$& $1")).toMatch(/\nA\$& \$1$/);
    expect(decodeURIComponent(mailtoLink(ASK, "warm", [], null, "Asha Rao")!)).toMatch(/Best regards,\r\nAsha Rao$/);
  });

  it("signs the short email that carries only the link", () => {
    expect(decodeURIComponent(linkMail(2, "https://x.test/answer#q1.a", "Asha Rao")!)).toMatch(/Thank you,\r\nAsha Rao$/);
    expect(decodeURIComponent(linkMail(2, "https://x.test/answer#q1.a")!)).toMatch(/Thank you$/);
  });

  it("does not sign a chat message", () => {
    expect(formatQuestions(ASK, "chat", "warm", [], null, "Asha Rao")).not.toContain("Asha");
  });
});

describe("remembering the name", () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.resetModules();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  });
  afterEach(() => void vi.unstubAllGlobals());
  const fresh = () => import("@/lib/client/your-name");

  it("is there on the next visit, on one line and no longer than a name", async () => {
    (await fresh()).saveName("  Asha\n Rao  ");
    vi.resetModules();
    expect((await fresh()).yourName()).toBe("Asha Rao");
    (await fresh()).saveName("x".repeat(500));
    expect((await fresh()).yourName()).toHaveLength(80);
  });

  it("is gone from the browser once it is emptied", async () => {
    const { saveName, yourName } = await fresh();
    saveName("Asha");
    saveName(" ");
    expect([yourName(), kept.size]).toEqual(["", 0]);
  });

  it("works for this visit when the browser saves nothing", async () => {
    const no = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: no, setItem: no, removeItem: no });
    const { saveName, yourName } = await fresh();
    expect(yourName()).toBe("");
    saveName("Asha");
    expect(yourName()).toBe("Asha");
  });
});
