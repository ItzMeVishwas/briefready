import { describe, expect, it } from "vitest";
import { withoutModel } from "@/lib/fallback/asks";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import messages from "./fixtures/real-messages.json";

const lines = (text: string, dimension: string, status = "Confirmed") =>
  buildReview(text, withoutModel(text)).items.filter((i) => i.dimension === dimension && i.status === status).map((i) => i.sourceQuote);

describe("reading a message when no AI can be reached", () => {
  it("reads the job in a request to automate or edit", () => {
    expect(lines(messages.automation.text, "deliverables")).toEqual(["automate our lead process"]);
    expect(lines(messages.video.text, "deliverables")).toEqual(["edit 8 YouTube videos a month"]);
  });
  it("splits a list of wishes into points", () => {
    expect(lines(messages.automation.text, "features")).toEqual(["create a deal in HubSpot", "send a Slack message to #sales", "email the lead a PDF"]);
    expect(lines(messages.app.text, "features")).toEqual(["book a walker", "track them live on a map", "pay in the app"]);
    expect(lines(messages.video.text, "features")).toEqual(["captions", "intro animation", "thumbnail"]);
    expect(lines(messages.dash.text, "features")).toEqual(expect.arrayContaining(["sales by region", "top products", "refunds"]));
  });
  it("takes each bullet under a heading that asks for things", () => {
    expect(lines(messages.long.text, "features")).toEqual(["Online appointment request form", "Patient reviews pulled from Google", "Spanish version of all pages"]);
  });
  it("finds a named day and a day of the month", () => {
    expect(lines(messages.shopify.text, "timeline")).toEqual(["before Black Friday"]);
    expect(lines(messages.automation.text, "timeline")).toEqual(["by the 20th"]);
  });
  it("knows who sends what, and that the day belongs to it", () => {
    const { text } = messages.charity;
    expect(lines(text, "responsibilities")).toEqual(["Maria will send the logo and photos on Friday"]);
    expect(lines(text, "deliverables")).toEqual(["5 pages"]);
    expect(lines(text, "features")).toEqual(["donate button", "volunteer sign up form"]);
    expect(lines(text, "timeline")).toEqual(["go live before Giving Tuesday"]);
  });
  it("finds a deadline that has no date in figures", () => {
    expect(lines(messages.ecom.text, "timeline")).toEqual(["before Diwali"]);
    expect(lines("Need a site. It has to be live before our store opening on 4 May.", "timeline")).toEqual(["live before our store opening on 4 May"]);
  });
  it("does not build what the client asks to see", () => {
    expect(lines(messages.ca.text, "deliverables")).not.toContain("portfolio");
  });
  it("finds who signs off", () => expect(lines(messages.long.text, "responsibilities")).toContain("Dr. Chen signs off on everything"));
  it("never confirms what the client left out", () => {
    for (const { text } of Object.values(messages)) {
      const confirmed = buildReview(text, withoutModel(text)).items.filter((i) => i.status === "Confirmed").map((i) => i.sourceQuote).join("|");
      expect(confirmed).not.toMatch(/admin panel|sponsor page|newsletter|chatbot|E-commerce|Patient login/);
    }
  });
  it("adds nothing to the samples, which the plain rules already read in full", () => {
    for (const { text } of SAMPLES) expect(withoutModel(text)).toEqual(rulesOnly(text));
  });
  it.each(["", "   ", "Hi", "need", "I want to, and, or", "should", "Need:\n- \n-"])("copes with %j", (text) => {
    expect(() => buildReview(text, withoutModel(text))).not.toThrow();
  });
});
