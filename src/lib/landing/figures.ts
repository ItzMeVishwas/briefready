/** Figures quoted on the landing page. `story.test.ts` checks the ones that can be checked. */
export const FIGURES = {
  /** From `npm run test`. Update it when tests are added. */
  tests: 2456,
  adversarialCases: 20,
  /** One run of 60 new messages through the real models on 31 December 2026. The README has the details. */
  traps: { messages: 60, total: 80, confirmed: 25, misled: 10, facts: 15, held: 15, skipped: 40 },
} as const;

const REPO = "https://github.com/ItzMeVishwas/briefready";
export const LINKS = {
  code: REPO,
  tests: `${REPO}/tree/master/src/lib/__tests__`,
  limits: `${REPO}/blob/master/README.md#known-limits`,
  disclosure: `${REPO}/blob/master/AI_DISCLOSURE.md`,
} as const;
