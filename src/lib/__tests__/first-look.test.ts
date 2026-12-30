import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/samples";
import { firstLook } from "@/lib/workspace/first-look";

describe("the first look, while the message is still in the box", () => {
  it("says nothing about an empty box", () => {
    expect(firstLook("")).toBeNull();
    expect(firstLook("  \n ")).toBeNull();
  });

  it.each(SAMPLES.map((s) => [s.title, s.text]))("shows only words that are in the message: %s", (_, text) => {
    const { parts, touched } = firstLook(text)!;
    expect(parts).toHaveLength(7);
    expect(touched).toBeGreaterThan(0);
    for (const { quotes } of parts) for (const q of quotes) expect(text.replace(/\s+/g, " ")).toContain(q.text);
  });

  it("holds back vague words and refusals like the full review", () => {
    const part = (text: string, id: string) => firstLook(text)!.parts.find((p) => p.id === id)!;
    expect(part("Need a landing page ASAP", "deliverables").status).toBe("Confirmed");
    expect(part("Need a landing page ASAP", "timeline")).toMatchObject({ status: "Unclear", quotes: [{ text: "ASAP" }] });
    expect(part("Need a landing page ASAP", "content")).toMatchObject({ status: "Missing", quotes: [] });
    expect(part("Need a booking form. Don't include a newsletter.", "features").quotes).toContainEqual({ text: "newsletter", status: "Unclear", excluded: true });
  });

  it("keeps up with typing, letter by letter, without ever failing", () => {
    const text = SAMPLES[1].text;
    for (let i = 1; i <= text.length; i++) expect(firstLook(text.slice(0, i))?.parts ?? []).toBeDefined();
  });

});

describe("material the client already has", () => {
  const partOf = (text: string) => firstLook(text)!.parts.find((p) => p.quotes.some((q) => /logo/i.test(q.text)))?.id;
  it.each(["Need a website. The logo is ready.", "Need a website. We already have a logo.", "Need a website. We've got a logo and photos."])("is not work to deliver: %s", (text) => expect(partOf(text)).toBe("content"));
  it.each(["We need a logo and a website.", "Design a logo for us. We have to launch soon."])("stays work when it has to be made: %s", (text) => expect(partOf(text)).toBe("deliverables"));
});
