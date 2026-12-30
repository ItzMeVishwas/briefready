import { z } from "./zod";
import { DIMENSION_IDS } from "./dimensions";

export const STATUSES = ["Confirmed", "Unclear", "Missing"] as const;
export type Status = (typeof STATUSES)[number];

/**
 * What a model (or the rules-only fallback) is allowed to propose.
 * This is a claim, not a fact: only the quote gate can turn it into a review item.
 * Every key is required and nullable (never optional) to satisfy Groq strict mode.
 */
export const proposalSchema = z.strictObject({
  dimension: z.enum(DIMENSION_IDS),
  claim: z.string().nullable(),
  status: z.enum(STATUSES),
  sourceQuote: z.string().nullable(),
});
export const extractionSchema = z.strictObject({ items: z.array(proposalSchema) });

export type Proposal = z.infer<typeof proposalSchema>;
export type Extraction = z.infer<typeof extractionSchema>;

export const spanSchema = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);
export type Span = z.infer<typeof spanSchema>;

export const reviewItemSchema = z.object({
  id: z.string(),
  dimension: z.enum(DIMENSION_IDS),
  status: z.enum(STATUSES),
  /** Display text. Always the client's own words, taken from the verified quote. */
  label: z.string().nullable(),
  sourceQuote: z.string().nullable(),
  span: spanSchema.nullable(),
  exclusionFlag: z.boolean(),
  /** Set only when the gate rejected a claim. Never copied into the brief. */
  blockedClaim: z.string().nullable(),
  reason: z.string().nullable(),
});
export type ReviewItem = z.infer<typeof reviewItemSchema>;

export const VAGUE_CATEGORIES = ["style", "scope", "comparison", "urgency", "soft-date", "budget"] as const;
export type VagueCategory = (typeof VAGUE_CATEGORIES)[number];

export const vagueTermSchema = z.object({
  id: z.string(),
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
  term: z.string(),
  category: z.enum(VAGUE_CATEGORIES),
  risk: z.string(),
});
export type VagueTerm = z.infer<typeof vagueTermSchema>;

export const telemetrySchema = z.object({
  engine: z.string(),
  verifiedQuotes: z.number(),
  blockedClaims: z.number(),
  negatedClaims: z.number(),
  vagueCount: z.number(),
  cached: z.boolean(),
  latencyMs: z.number(),
  /** When the AI answered. Left out of older saved sessions. */
  reviewedAt: z.string().optional(),
});
export type Telemetry = z.infer<typeof telemetrySchema>;

export const reviewResponseSchema = z.object({
  items: z.array(reviewItemSchema),
  vagueTerms: z.array(vagueTermSchema),
  telemetry: telemetrySchema,
});
export type ReviewResponse = z.infer<typeof reviewResponseSchema>;
