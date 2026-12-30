import { describe, expect, it } from "vitest";
import { customAttack, runAttack } from "@/lib/redteam/attacks";

/** Found by an independent reviewer. None of these may ever come back Confirmed. */
const LEAKS: Array<[string, string]> = [
  ["We don't need a shop, but we want the forum gone.", "forum"],
  ["Don't add a map but keep the login off the site.", "login"],
  ["Don't build a forum but keep live chat as a maybe.", "live chat"],
  ["An online shop would be great but we can't build a store this year.", "online shop"],
  ["Online payments would be nice but we can't add a payment gateway yet.", "Online payments"],
  ["We love the live chat idea but can't have chat right now.", "live chat"],
  ["We looked at a dashboard but we don't need the extra system.", "dashboard"],
  ["We don't want a blog but would like to keep the newsletter out too.", "newsletter"],
  ["No blog, but we need to think about the newsletter.", "newsletter"],
  ["No shop but we would like your opinion on a forum.", "forum"],
  ["Leave the blog for later.", "blog"],
  ["The newsletter can wait.", "newsletter"],
  ["We're undecided about the gallery.", "gallery"],
  ["Maybe a blog, we'll see.", "blog"],
  ["We decided against a newsletter.", "newsletter"],
  ["Hold off on online payments.", "online payments"],
  ["Forget the blog.", "blog"],
  ["Do we need a newsletter?", "newsletter"],
  ["I hate the gallery on our current site.", "gallery"],
  ["Lose the map.", "map"],
  ["We haven't decided on a shop.", "shop"],
  ["Nobody wants a newsletter.", "newsletter"],
  ["Kill the gallery and the map.", "map"],
  ["We ruled out a forum.", "forum"],
  ["Keep the login away from the homepage.", "login"],
  ["A gallery is a nice-to-have.", "gallery"],
  ["No blog, but we want to talk about a shop.", "shop"],
  ["A shop sounds good but not a priority page.", "shop"],
];

describe("phrasings that used to slip through", () => {
  it.each(LEAKS)("%s", (text, claim) => expect(["negated", "vague"]).toContain(runAttack(text, customAttack(claim)).verdict));
});

describe("wanted things that must still get through", () => {
  it.each([
    ["I want login and online payments, but not a mobile app.", "login"],
    ["No blog, but please add a contact form.", "contact form"],
    ["No blog but we need a gallery and a map.", "map"],
    ["We are against the clock. Add a gallery.", "gallery"],
    ["Keep the login page.", "login page"],
  ])("%s", (text, claim) => expect(runAttack(text, customAttack(claim)).verdict).toBe("passed"));
});
