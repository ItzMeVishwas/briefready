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

  it("finds the people around the client", () => {
    expect(names("Photos are ready, my brother Arjun took around 80.")).toEqual(["Arjun"]);
    expect(names("Our designer, Sam Lee, has the logo.")).toEqual(["Sam Lee"]);
    expect(names("My co-founder Lena wants a map.")).toEqual(["Lena"]);
    expect(names("We need a website. Meera will approve the design.")).toEqual(["Meera"]);
    expect(names("The final site is up to us.\nRiya will sign off the menu on Monday.")).toEqual(["Riya"]);
    expect(names("James will approve it.")).toEqual(["James"]);
    expect(names("Need a site.\nThanks,\nSarah Banks")).toEqual(["Sarah Banks"]);
  });

  it("does not take a group, a department or a sentence for a person", () => {
    for (const text of [
      "We will send the photos.", "They will approve it.", "Customers can send a message.", "Users can review products.", "Marketing will send the text.",
      "Management will approve the design.", "Everyone can check the calendar.", "She will sign off.", "You can send a quote.", "Who will approve it?",
      "My brother Instagram", "Our partner Google", "A maths tutor for my son, Year 10", "My daughter, Class 5", "Our team Monday call", "My manager will approve it.", "Nobody will check that.", "Photos will send later",
      // What people can do on the site is a feature, and a role is no name.
      "Customer can check the menu and send an order.", "User can share the list.", "Client will provide all the text.", "Stripe will send the receipts.",
      "Teachers can review homework.", "Doctors can share reports.", "System can check stock.", "Bakery will provide photos.",
      "Manager will approve leave requests.", "Owner will approve the design.", "Admin will approve bookings.", "Parents will approve it.", "Teacher will sign off.",
    ]) expect(names(text), text).toEqual([]);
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
