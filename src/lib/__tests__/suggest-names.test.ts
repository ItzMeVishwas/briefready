import { describe, expect, it } from "vitest";
import { suggestNames } from "@/lib/pii/suggest-names";
import { SAMPLES } from "@/lib/samples";

const names = (text: string, hidden: string[] = []) => suggestNames(text, hidden);

describe("names worth hiding", () => {
  it("finds a name in a sign-off", () => {
    expect(names("Need a landing page.\n\nThanks,\nAsha Rao")).toEqual(["Asha Rao"]);
    expect(names("Need a site by May. Regards, Tom")).toEqual(["Tom"]);
    expect(names("Need a landing page\n- Priya")).toEqual(["Priya"]);
  });

  it("finds a name someone gives as their own", () => {
    expect(names("Hi, this is Priya from the salon. We need a website.")).toEqual(["Priya"]);
    expect(names("My name is Daniel Osei and I run a gym")).toEqual(["Daniel Osei"]);
    expect(names("Meera here, we need a logo")).toEqual(["Meera"]);
  });

  it("finds who is being greeted", () => {
    expect(names("Hi Rohan, need a small website")).toEqual(["Rohan"]);
  });

  it("leaves ordinary words, days, months and products alone", () => {
    for (const text of [
      "Hi Team, need a site", "Hi There, need a site", "Hello Everyone", "This is Urgent", "This is Great news", "Thanks, Looking forward to it",
      "Launch on Monday. Thanks", "This is WordPress work", "Regards", "Dear Sir, need a website", "Hi All, quick one", "May here is fine",
    ]) expect(names(text), text).toEqual([]);
  });

  it("does not repeat a name that is already hidden, or suggest one twice", () => {
    expect(names("Hi, this is Priya.\nThanks,\nPriya")).toEqual(["Priya"]);
    expect(names("Thanks,\nPriya", ["priya"])).toEqual([]);
    expect(names("Thanks,\nPriya Shah", ["Priya"])).toEqual(["Priya Shah"]);
  });

  it("suggests nothing for the one-line sample, and never more than three", () => {
    expect(names(SAMPLES[0].text)).toEqual([]);
    expect(names("Hi Rohan, this is Priya. Meera here too. My name is Tom.\nThanks,\nAnil").length).toBeLessThanOrEqual(3);
  });
});
