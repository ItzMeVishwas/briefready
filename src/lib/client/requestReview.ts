import { MAX_INPUT_CHARS } from "../dimensions";
import { withoutModel } from "../fallback/asks";
import { RULES_ONLY_ENGINE } from "../fallback/rulesOnly";
import { maskPII, restoreReview } from "../pii/masker";
import { buildReview } from "../review";
import { SAMPLES } from "../samples";
import { reviewResponseSchema, type ReviewResponse } from "../schema";

/** The message itself needs fixing. Shown to the user as is. */
export class ReviewInputError extends Error {}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Masks locally, sends only the masked text, then maps the answer back onto the original.
 * If the server cannot answer, the same rules and gate run in the browser instead.
 *
 * An untouched sample is fetched from an address that visitors share, so demos do not use up the AI quota.
 * `live` skips that and every other cache.
 */
export async function requestReview(
  text: string,
  { piiOn, names, live = false }: { piiOn: boolean; names: string[]; live?: boolean },
  fetcher: Fetcher = (url, init) => fetch(url, init),
  signal?: AbortSignal,
): Promise<ReviewResponse> {
  const limit = MAX_INPUT_CHARS.toLocaleString("en-US");
  if (!text.trim()) throw new ReviewInputError("Paste a client message first.");
  if (text.length > MAX_INPUT_CHARS) throw new ReviewInputError(`Shorten the message to ${limit} characters or fewer.`);

  const { masked, replacements } = piiOn ? maskPII(text, names) : { masked: text, replacements: [] };
  if (masked.length > MAX_INPUT_CHARS) {
    throw new ReviewInputError(`Masking makes this message longer than ${limit} characters. Shorten it a little.`);
  }

  const started = Date.now();
  let review: ReviewResponse;
  try {
    const sample = live ? undefined : SAMPLES.find((s) => s.text === masked);
    const response = await (sample
      ? fetcher(`/api/review/sample/${sample.id}`, { signal })
      : fetcher("/api/review", {
          method: "POST",
          headers: { "content-type": "application/json", ...(live && { "x-bypass-cache": "1" }) },
          body: JSON.stringify({ text: masked }),
          signal,
        }));
    if (!response.ok) throw new Error(`Review failed with status ${response.status}`);
    review = reviewResponseSchema.parse(await response.json());
    // A copy kept by the network was new when it was made, so only its age gives it away.
    if (Number(response.headers.get("age")) > 0) review.telemetry.cached = true;
  } catch (error) {
    if (signal?.aborted) throw error;
    review = reviewLocally(masked, started);
  }
  return restoreReview(review, text, replacements);
}

function reviewLocally(text: string, started: number): ReviewResponse {
  const { items, vagueTerms, ...counts } = buildReview(text, withoutModel(text));
  return {
    items,
    vagueTerms,
    telemetry: {
      engine: RULES_ONLY_ENGINE, ...counts,
      vagueCount: vagueTerms.length, cached: false, latencyMs: Date.now() - started,
    },
  };
}
