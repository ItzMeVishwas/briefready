import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/samples";
import { checkShared, openShared, packShared, SHARE_LIMIT, sharedBrief, type SharedBrief } from "@/lib/share/shared-brief";
import { apply, propose, reviewedState } from "./helpers";

const salon = reviewedState(SAMPLES[1].text);
const DETAILS = "Hi, this is Asha Rao, asha@salon.com or 98765 43210. We need a landing page with a booking form. Don't add a blog.";
const personal = reviewedState(DETAILS, [propose("deliverables", "landing page"), propose("features", "booking form"), propose("features", "blog")]);
const lines = (b: SharedBrief) => b.parts.flatMap((p) => p.lines);

describe("a brief that can be shared", () => {
  it("points every proven line at its words in the message", () => {
    const shared = sharedBrief(salon)!;
    for (const line of lines(shared)) {
      expect(line.at).not.toBeNull();
      expect(shared.message.slice(...line.at!).toLowerCase()).toBe(line.text.toLowerCase());
    }
    expect(shared.parts).toHaveLength(7);
    expect(shared.parts.find((p) => p.id === "timeline")!.lines).toEqual([]);
  });

  it("marks what the user wrote, which has no proof", () => {
    const s = apply(salon, { type: "editBrief", id: "timeline", text: "Live by 5 May" });
    expect(sharedBrief(s)!.parts.find((p) => p.id === "timeline")!.lines).toEqual([{ text: "Live by 5 May", at: null }]);
  });

  it("carries the checklist and the questions that were ticked", () => {
    const shared = sharedBrief(apply(salon, { type: "toggleQuestion", id: "content-missing" }))!;
    expect(shared.checklist).toEqual(["Landing page", "Booking form"]);
    expect(shared.questions.some((q) => q.startsWith("Which text, photos"))).toBe(false);
    expect(shared.questions.length).toBeGreaterThan(3);
  });

  it("hides personal details everywhere while PII Guard is on, and keeps the proof in place", () => {
    const s = apply(personal, { type: "addName", name: "Asha Rao" }, { type: "editBrief", id: "responsibilities", text: "Asha Rao signs off, asha@salon.com" });
    const shared = sharedBrief(s)!;
    const everything = JSON.stringify(shared);
    for (const secret of ["Asha", "asha@", "98765"]) expect(everything).not.toContain(secret);
    expect(shared.message).toContain("[EMAIL_1]");
    const landing = lines(shared).find((l) => l.text === "Landing page")!;
    expect(shared.message.slice(...landing.at!)).toBe("landing page");
    expect(shared.parts.find((p) => p.id === "responsibilities")!.lines[0].text).toBe("[NAME_1] signs off, [EMAIL_1]");
  });

  it("shares details as written once the guard is off", () => {
    expect(sharedBrief(apply(personal, { type: "pii", on: false }))!.message).toBe(DETAILS);
  });

  it("is null before a review", () => {
    expect(sharedBrief({ ...salon, reviewed: null })).toBeNull();
  });
});

describe("the link", () => {
  it("opens as exactly what was packed, and is safe in an address", async () => {
    const shared = sharedBrief(salon)!;
    const packed = await packShared(shared);
    expect(packed).toMatch(/^1\.[A-Za-z0-9_-]+$/);
    expect(packed!.length).toBeLessThan(JSON.stringify(shared).length);
    expect(await openShared(packed!)).toEqual(shared);
    expect(await openShared(`#${packed}`)).toEqual(shared);
  });

  it("refuses anything damaged, unknown or made up", async () => {
    const packed = (await packShared(sharedBrief(salon)!))!;
    for (const bad of ["", "#", "1.", "2." + packed.slice(2), packed.slice(0, -12), packed.slice(0, 20) + "AAAA" + packed.slice(24), "1.%%%%", "hello"]) {
      expect(await openShared(bad), bad.slice(0, 30)).toBeNull();
    }
    const wrong = await packShared({ hello: "world" } as unknown as SharedBrief);
    expect(await openShared(wrong!)).toBeNull();
  });

  it("stops unpacking a link that would swell beyond any real brief", async () => {
    const bomb = await packShared({ ...sharedBrief(salon)!, message: "a".repeat(2_000_000) }, Infinity);
    expect(await openShared(bomb!)).toBeNull();
  });

  it("is not made when it would be too long to send", async () => {
    let seed = 7;
    const noise = Array.from({ length: SHARE_LIMIT * 2 }, () => String.fromCharCode(33 + ((seed = (seed * 48271) % 2147483647) % 90))).join("");
    expect(await packShared({ ...sharedBrief(salon)!, message: noise })).toBeNull();
  });
});

describe("checking a shared brief again", () => {
  const shared = sharedBrief(salon)!;
  const statuses = (b: SharedBrief) => checkShared(b).parts.flatMap((p) => p.lines.map((l) => l.proof));

  it("finds every quote again in the message", () => {
    expect(checkShared(shared)).toMatchObject({ found: 3, claimed: 3 });
    expect(new Set(statuses(shared))).toEqual(new Set(["found"]));
  });

  it("does not believe a line whose words are not at the place it names", () => {
    const forged = structuredClone(shared);
    forged.parts[0].lines[0].text = "Twelve pages";
    expect(checkShared(forged).parts[0].lines[0].proof).toBe("not found");
    const moved = structuredClone(shared);
    moved.parts[0].lines[0].at = [0, 3];
    expect(checkShared(moved).parts[0].lines[0].proof).toBe("not found");
    const outside = structuredClone(shared);
    outside.parts[0].lines[0].at = [9000, 9012];
    expect(checkShared(outside).parts[0].lines[0].proof).toBe("not found");
  });

  it("does not believe a line the client ruled out", () => {
    const forged = sharedBrief(personal)!;
    const at = forged.message.indexOf("blog");
    forged.parts[1].lines.push({ text: "Blog", at: [at, at + 4] });
    expect(checkShared(forged).parts[1].lines.at(-1)!.proof).toBe("ruled out");
  });

  it("accepts an exclusion that reads as one", () => {
    const blog = personal.reviewed!.response.items.find((i) => i.exclusionFlag)!;
    const s = apply(personal, { type: "override", id: blog.id, status: "Confirmed", excluded: true });
    const line = checkShared(sharedBrief(s)!).parts.flatMap((p) => p.lines).find((l) => l.text.startsWith("Not included"))!;
    expect(line.proof).toBe("found");
  });

  it("calls a line without a place what it is: written by the sender", () => {
    const s = apply(salon, { type: "editBrief", id: "done", text: "Signed off by Priya" });
    expect(checkShared(sharedBrief(s)!).parts.at(-1)!.lines[0].proof).toBe("sender");
  });
});
