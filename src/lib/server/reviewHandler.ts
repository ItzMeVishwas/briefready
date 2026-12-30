import { z } from "../zod";
import { MAX_INPUT_CHARS } from "../dimensions";
import { withoutModel } from "../fallback/asks";
import { RULES_ONLY_ENGINE } from "../fallback/rulesOnly";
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
const tooLong = () => fail(400, "too_long", `The message is over ${MAX_INPUT_CHARS.toLocaleString("en-US")} characters.`);

/**
 * A browser says which page a request comes from. Another website could otherwise have its visitors send reviews here
 * and use up what the AI may do in a day. A script that is no browser says nothing, and meets the limit per address.
 */
function fromAnotherSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "cross-site";
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  if (!URL.canParse(origin)) return true;
  const { host, protocol } = new URL(origin);
  // A server in between puts its own name in "host", and the one the visitor asked for beside it. No website can set that for its visitors.
  const own = [request.headers.get("x-forwarded-host"), request.headers.get("host") ?? new URL(request.url).host];
  return !own.some((name) => name && URL.canParse(`${protocol}//${name}`) && new URL(`${protocol}//${name}`).host === host);
}

/** The body as text, or null as soon as it is longer than any message. What the sender says about its length is not relied on. */
async function readBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  for (let size = 0; ; ) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

const parse = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

/** Puts proposals through the gate and packs the result the way every address returns it. */
export function toResponse(
  text: string,
  { engine, proposals }: ExtractionResult,
  { cached, latencyMs, reviewedAt }: { cached: boolean; latencyMs: number; reviewedAt: number },
): ReviewResponse {
  const { items, vagueTerms, ...counts } = buildReview(text, proposals);
  return {
    items,
    vagueTerms,
    telemetry: {
      engine, ...counts, vagueCount: vagueTerms.length, cached,
      latencyMs: Math.max(0, latencyMs), reviewedAt: new Date(reviewedAt).toISOString(),
    },
  };
}

export function createReviewHandler(extract: Extractor, now: () => number = Date.now) {
  const limiter = createRateLimiter({ limit: 20, windowMs: 60_000, now });
  const cache = createDedupCache<ExtractionResult & { at: number }>({ ttlMs: 60_000, maxEntries: 200, now });

  return async (request: Request): Promise<Response> => {
    const started = now();
    if (fromAnotherSite(request)) return fail(403, "another_site", "Reviews can only be asked for from BriefReady itself.");
    const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const { allowed, retryAfterSeconds } = limiter(address);
    if (!allowed) {
      return fail(429, "rate_limited", `Too many reviews. Try again in ${retryAfterSeconds} seconds.`, {
        "retry-after": String(retryAfterSeconds),
      });
    }

    const body = await readBody(request).catch(() => "");
    if (body === null) return tooLong();
    const parsed = bodySchema.safeParse(parse(body));
    if (!parsed.success) return fail(400, "invalid_request", "Send JSON with a \u201ctext\u201d string.");
    const { text } = parsed.data;
    if (!text.trim()) return fail(400, "empty", "Paste a client message first.");
    if (text.length > MAX_INPUT_CHARS) return tooLong();

    // Only raw proposals are cached. The gate reruns on this exact text, so offsets are always right.
    const key = cache.key(text);
    const hit = request.headers.get("x-bypass-cache") === "1" ? undefined : cache.get(key);
    const result = hit ?? {
      ...(await extract(text).catch(() => ({ engine: RULES_ONLY_ENGINE, proposals: withoutModel(text) }))),
      at: now(),
    };
    if (!hit && result.engine !== RULES_ONLY_ENGINE) cache.set(key, result);
    return json(toResponse(text, result, { cached: Boolean(hit), latencyMs: now() - started, reviewedAt: result.at }));
  };
}
