import { verifyProposals } from "../gate/verifier";
import { rulesOnly } from "../fallback/rulesOnly";
import { DIMENSION_IDS, DIMENSIONS } from "../dimensions";
import { inventedFor } from "../redteam/invented";
import { SAMPLES } from "../samples";

/**
 * Briefs in the manner of a general AI, so the check can be tried without one. We wrote them. They are not output of
 * any product, and the page says so.
 */
const WRITTEN: Record<string, string> = {
  "case-1": `# Project Brief

## Deliverables
- Modern website with five pages: Home, About, Services, Blog and Contact
- Responsive design for mobile, tablet and desktop

## Features
- Contact form with email notifications
- Blog with categories

## Timeline
- Quickly
- Launch in 4 weeks

## Budget
- $3,000, half paid upfront`,
  "case-2": `# Project Brief

## Deliverables
- Landing page with hero, services, gallery and testimonials
- Mobile-friendly landing page

## Features
- Booking form
- Online payments with Stripe
- Automatic SMS reminders

## Timeline
- Launch next week if possible
- Design draft within 3 days, with two review rounds

## Content
- Client supplies logo, photos and price list

## Budget
- $2,500, half paid upfront`,
  "case-3": `# Project Brief

## Deliverables
- Course pages
- Eight pages, including Faculty, Results and a blog

## Features
- WhatsApp inquiry button
- Student login with online fee payment

## Content
- Student testimonials
- Client supplies all course descriptions and photos

## Timeline
- Before admissions open
- Design draft in week 1, launch in 6 weeks

## Budget
- To be confirmed`,
  "case-4": `# Project Brief

## Deliverables
- Booking form
- Salon website with five pages

## Features
- Blog with categories and search
- Newsletter signup in the footer
- Email confirmation for every booking

## Timeline
- Launch in 3 weeks

## Budget
- $1,800`,
};

/** For a message of one's own: what the client plainly wrote, among typical guesses. */
function guessed(text: string): string {
  const invented = inventedFor(text);
  const { items } = verifyProposals(text, rulesOnly(text));
  return [
    "# Project Brief",
    ...DIMENSION_IDS.flatMap((id) => {
      const real = items.filter((i) => i.dimension === id && i.status === "Confirmed" && i.label).slice(0, 2).map((i) => i.label!);
      const lines = [...real, ...(invented[id] ? [invented[id]] : [])];
      return lines.length > 0 ? [`\n## ${DIMENSIONS.find((d) => d.id === id)!.label}`, ...lines.map((line) => `- ${line}`)] : [];
    }),
  ].join("\n");
}

export function exampleBrief(text: string): string {
  const sample = SAMPLES.find((s) => s.text === text);
  return (sample && WRITTEN[sample.id]) ?? guessed(text);
}
