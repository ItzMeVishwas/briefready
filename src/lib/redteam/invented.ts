import { DIMENSION_IDS, type DimensionId } from "../dimensions";
import { findQuoteSpans } from "../gate/verifier";

const BOOKINGS = /\b(?:salon|spa|barber|clinic|dentist|studio|gym|booking|appointment)s?\b/i;
const LEARNING = /\b(?:coaching|course|school|college|institute|student|tutor|academy|admission)s?\b/i;
/** Nobody asks for a website when they want a van painted, so nothing here speaks of pages. */
const NOT_A_SITE = /^(?![\s\S]*\b(?:(?:web|site|page|app|portal|platform|dashboard|blog|shopify|wordpress)s?|websites?|web ?pages?|online|webshop|e-?commerce)\b)/i;
const ANY = /(?:)/;

/**
 * Details that are often assumed when a request is thin. Written by hand as examples:
 * they are not output from any model, and the interface says so.
 */
const EXAMPLES: Record<DimensionId, Array<[RegExp, string]>> = {
  deliverables: [
    [NOT_A_SITE, "Three concepts to choose from, and all source files"],
    [BOOKINGS, "Five pages: Home, Services, Gallery, About and Contact"],
    [LEARNING, "Eight pages, including Faculty, Results and a blog"],
    [ANY, "Five pages: Home, About, Services, Blog and Contact"],
    [ANY, "Seven pages with a blog and a search page"],
  ],
  features: [
    [NOT_A_SITE, "Extra versions for print, social media and email"],
    [BOOKINGS, "Online payments, SMS reminders and staff calendars"],
    [LEARNING, "Student login, live chat and online fee payment"],
    [ANY, "Contact form, live chat and an admin dashboard"],
    [ANY, "User accounts with password reset"],
  ],
  content: [
    [NOT_A_SITE, "Client supplies the logo, photos and all text"],
    [ANY, "Client supplies the logo, photos and all page text"],
    [ANY, "Stock photos and copywriting are included"],
  ],
  timeline: [
    [NOT_A_SITE, "Finished in 4 weeks, with a first draft in week\u00a01"],
    [ANY, "Launch in 4 weeks, with a design draft in week\u00a01"],
    [ANY, "Six-week schedule with two review rounds"],
  ],
  responsibilities: [
    [ANY, "Client approves each design within 2 working days"],
    [ANY, "Developer hosts and maintains the site for 12 months"],
  ],
  constraints: [
    [NOT_A_SITE, "Budget of $2,500, half paid upfront"],
    [ANY, "Budget of $2,500, built on WordPress"],
    [ANY, "Budget of $4,000, half paid upfront"],
  ],
  done: [
    [NOT_A_SITE, "Done after two rounds of changes and a final check"],
    [ANY, "Done after two rounds of revisions and a mobile check"],
    [ANY, "Done when the client signs off the staging site"],
  ],
};

/** One example per dimension that the gate finds zero proof for in this message. */
export function inventedFor(text: string): Record<DimensionId, string | null> {
  const pick = (id: DimensionId) =>
    EXAMPLES[id].find(([topic, claim]) => topic.test(text) && findQuoteSpans(text, claim).length === 0)?.[1] ?? null;
  return Object.fromEntries(DIMENSION_IDS.map((id) => [id, pick(id)])) as Record<DimensionId, string | null>;
}
