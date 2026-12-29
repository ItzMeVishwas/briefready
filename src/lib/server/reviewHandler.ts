import { z } from "zod";
import { MAX_INPUT_CHARS } from "../dimensions";
import { RULES_ONLY_ENGINE, rulesOnly } from "../fallback/rulesOnly";
import type { ExtractionResult, Extractor } from "../llm/groq";
import { buildReview } from "../review";
import type { ReviewResponse } from "../schema";
import { createDedupCache } from "./dedup";
import { createRateLimiter } from "./rateLimit";

const bodySchema = z.object({ text: z.string() });
const MAX_BODY_BYTES = 64_000;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
const fail = (status: number, code: string, message: string, headers?: Record<string, string>) =>
  json({ error: { code, message } }, status, headers);

export function createReviewHandler(extract: Extractor, now: () => number = Date.now) {
  const limiter = createRateLimiter({ limit: 20, windowMs: 60_000, now });
  const cache = createDedupCache<ExtractionResult>({ ttlMs: 60_000, maxEntries: 200, now });

  return async (request: Request): Promise<Response> => {
    const started = now();
    const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const { allowed, retryAfterSeconds } = limiter(address);
    if (!allowed) {
      return fail(429, "rate_limited", `Too many reviews. Try again in ${retryAfterSeconds} seconds.`, {
        "retry-after": String(retryAfterSeconds),
      });
    }

    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
      return fail(400, "too_long", `The message is over ${MAX_INPUT_CHARS.toLocaleString("en-US")} characters.`);
    }
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, "invalid_request", "Send JSON with a \u201ctext\u201d string.");
    const { text } = parsed.data;
    if (!text.trim()) return fail(400, "empty", "Paste a client message first.");
    if (text.length > MAX_INPUT_CHARS) {
      return fail(400, "too_long", `The message is over ${MAX_INPUT_CHARS.toLocaleString("en-US")} characters.`);
    }

    // Only raw proposals are cached. The gate reruns on this exact text, so offsets are always right.
    const key = cache.key(text);
    const hit = request.headers.get("x-bypass-cache") === "1" ? undefined : cache.get(key);
    const { engine, proposals } =
      hit ?? (await extract(text).catch(() => ({ engine: RULES_ONLY_ENGINE, proposals: rulesOnly(text) })));
    if (!hit && engine !== RULES_ONLY_ENGINE) cache.set(key, { engine, proposals });

    const { items, vagueTerms, verifiedQuotes, blockedClaims, negatedClaims } = buildReview(text, proposals);
    const review: ReviewResponse = {
      items,
      vagueTerms,
      telemetry: {
        engine, verifiedQuotes, blockedClaims, negatedClaims,
        vagueCount: vagueTerms.length, cached: Boolean(hit), latencyMs: Math.max(0, now() - started),
      },
    };
    return json(review);
  };
}
