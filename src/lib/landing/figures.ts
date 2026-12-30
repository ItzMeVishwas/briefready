/** Figures quoted on the landing page. `story.test.ts` checks the ones that can be checked. */
export const FIGURES = {
  /** From `npm run test`. Update it when tests are added. */
  tests: 1688,
  adversarialCases: 20,
  /** One run of the live app on 30 December 2026, on refusals its rules had never seen. The README has the details. */
  refusals: { total: 15, confirmed: 3, held: 7, skipped: 5 },
} as const;

const REPO = "https://github.com/ItzMeVishwas/briefready";
export const LINKS = {
  code: REPO,
  tests: `${REPO}/tree/master/src/lib/__tests__`,
  limits: `${REPO}/blob/master/README.md#known-limits`,
  disclosure: `${REPO}/blob/master/AI_DISCLOSURE.md`,
} as const;
