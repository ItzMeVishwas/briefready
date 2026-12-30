import { describe, expect, it } from "vitest";
import { reminder } from "@/lib/composer/reminder";
import { QR_LIMIT, qrOf } from "@/lib/share/qr";

describe("the answer link as a QR code", () => {
  const link = `https://briefready.example/answer#q1.${"aB3-_".repeat(150)}`;

  it("draws a square with a quiet zone, which cameras need", async () => {
    const code = (await qrOf(link))!;
    expect(code.size).toBeGreaterThan(60);
    // Four empty modules on every side: nothing may start before column 4 or row 4.
    const starts = [...code.path.matchAll(/M(\d+) (\d+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
    expect(Math.min(...starts.map(([x]) => x))).toBe(4);
    expect(Math.min(...starts.map(([, y]) => y))).toBe(4);
    expect(Math.max(...starts.map(([, y]) => y))).toBeLessThan(code.size - 4);
  });

  it("is the same code for the same link, and another for another", async () => {
    expect(await qrOf(link)).toEqual(await qrOf(link));
    expect((await qrOf(link))!.path).not.toBe((await qrOf(`${link}x`))!.path);
  });

  it("is not offered when the squares would be too small for a phone to tell apart", async () => {
    expect(await qrOf("x".repeat(QR_LIMIT + 1))).toBeNull();
    expect(await qrOf("x".repeat(QR_LIMIT))).not.toBeNull();
  });
});

describe("the reminder for a client who has not answered", () => {
  const link = "https://briefready.example/answer#q1.abc";
  const questions = [
    { priority: "P3" as const, text: "Can you share two or three examples?" },
    { priority: "P1" as const, text: "Which pages do you need?" },
    { priority: "P2" as const, text: "What launch date should we plan for?" },
    { priority: "P1" as const, text: "Who approves the work?" },
  ];

  it("is short, says how many questions wait and gives the same link", () => {
    const text = reminder(questions, link);
    expect(text).toContain("4 questions");
    expect(text).toContain(link);
    expect(text.replace(link, "").split(/\s+/).length).toBeLessThan(60);
  });

  it("asks the most important questions itself when there is no link", () => {
    const text = reminder(questions, null);
    expect(text).toContain("Which pages do you need?");
    expect(text).toContain("What launch date should we plan for?");
    expect(text).not.toContain("two or three examples");
    expect(text.indexOf("Who approves")).toBeLessThan(text.indexOf("What launch date"));
  });

  it("counts one question as one, and says nothing when there is none", () => {
    expect(reminder([questions[1]], link)).toContain("one question");
    expect(reminder([], link)).toBe("");
  });

  it("never claims a deadline or a promise nobody made", () => {
    expect(reminder(questions, link)).not.toMatch(/deadline|late|urgent|by (monday|friday)|today/i);
  });
});
