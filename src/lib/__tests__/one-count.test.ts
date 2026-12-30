import { describe, expect, it } from "vitest";
import { askOf } from "@/lib/answers/ask";
import { briefSoFar, thingKey, type Draft } from "@/lib/answers/draft";
import { openAsk, packAsk } from "@/lib/answers/link";
import { formatBrief } from "@/lib/composer/brief";
import { SAMPLES } from "@/lib/samples";
import { checkShared, openShared, packShared, sharedBrief } from "@/lib/share/shared-brief";
import { scopeClarity } from "@/lib/workspace/clarity";
import { reviewOffline } from "@/lib/landing/story";
import { briefDocument, checklistRows } from "@/lib/workspace/state";
import { ADVERSARIAL_CASES } from "./fixtures/adversarial";
import REAL from "./fixtures/real-messages.json";
import { apply } from "./helpers";

const CAKE = "hii its meera from the cake shop so basically we want a website where ppl can see our cakes and order for pickup. we have like 40 photos on my phone. dont need delivery stuff rn maybe later. can u do it before diwali?? budget is around 35k. oh and pls no pink, everyone does pink.";
const CLINIC = "We need a new website with a booking form. We would not want the video on the homepage. No newsletter please. Launch on 3 March 2027, budget $4,500.";
const TEXTS = [CAKE, CLINIC, ...SAMPLES.map((s) => s.text), ...ADVERSARIAL_CASES.map((c) => c.text), ...Object.values(REAL).map((r) => r.text)];

describe("one brief has one count", () => {
  it("is the same in the workspace, on the brief link and on the client's page", () => {
    for (const text of TEXTS) {
      const state = reviewOffline(text);
      const here = scopeClarity(state).settled;
      expect(checkShared(sharedBrief(state)!).settled, `brief link: ${text}`).toBe(here);
      const ask = askOf(state);
      if (ask) expect(briefSoFar(ask, {}).clarity.settled, `client's page: ${text}`).toBe(here);
    }
  });

  it("travels inside both links", async () => {
    const state = reviewOffline(CAKE);
    const [shared, ask] = [sharedBrief(state)!, askOf(state)!];
    expect(await openShared((await packShared(shared))!)).toEqual(shared);
    expect(await openAsk((await packAsk(ask))!)).toEqual(ask);
  });

  it("still opens links made before parts were counted this way", () => {
    const old = { ...askOf(reviewOffline(CAKE))! };
    delete old.settled;
    expect(briefSoFar(old, {}).clarity.total).toBe(7);
  });

  it("settles each part a choice is about, not only the first", () => {
    const ask = askOf(reviewOffline(CLINIC))!;
    const choice = ask.questions.find((q) => q.form === "choice")!;
    const draft: Draft = Object.fromEntries(choice.things.map((_, i) => [thingKey(choice.id, i), "out"]));
    const { clarity, lines } = briefSoFar(ask, draft);
    for (const thing of choice.things) {
      const part = thing.part ?? choice.part;
      expect(Object.values(lines).flat().filter((l) => l.own && l.text.toLowerCase().includes(thing.words.toLowerCase())), thing.words).toHaveLength(1);
      expect(clarity.parts.find((p) => p.id === part)!.state).toBe("confirmed");
    }
  });
});

describe("what the sender wrote is marked wherever the brief goes", () => {
  const start = reviewOffline(SAMPLES[1].text);
  const [first] = checklistRows(start);
  const edited = apply(start, { type: "editCheck", id: first.id, text: "Booking form, staff calendar and SMS reminders" }, { type: "addCheck", text: "Loyalty card" });

  it("on the checklist of the brief link", () => {
    const { checklist } = checkShared(sharedBrief(edited)!);
    expect(checklist.find((c) => c.text.includes("SMS reminders"))!.proof).toBe("sender");
    expect(checklist.find((c) => c.text === "Loyalty card")!.proof).toBe("sender");
    expect(checkShared(sharedBrief(start)!).checklist.map((c) => c.proof)).toEqual(checklistRows(start).map(() => "found"));
  });

  it("without trusting the link: something the message refuses is not passed off as asked for", () => {
    const shared = sharedBrief(reviewOffline(SAMPLES[3].text))!;
    expect(checkShared({ ...shared, checklist: ["blog"] }).checklist[0].proof).toBe("ruled out");
  });

  it("in the copied brief", () => {
    const text = formatBrief(briefDocument(edited));
    expect(text).toContain("- [ ] Booking form, staff calendar and SMS reminders *");
    expect(text).toContain("- [ ] Loyalty card *");
    expect(text).toContain("Lines marked * were written by hand. The client's message does not say them.");
    expect(formatBrief(briefDocument(start))).not.toContain("written by hand");
    expect(formatBrief(briefDocument(start))).not.toMatch(/ \*$/m);
  });

  it("in the copied brief, line by line", () => {
    const own = apply(start, { type: "editBrief", id: "timeline", text: "14 February 2027" });
    expect(formatBrief(briefDocument(own))).toContain("**Timeline / Dates:** 14 February 2027 *");
  });
});
