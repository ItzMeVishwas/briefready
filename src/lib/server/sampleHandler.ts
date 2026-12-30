import { withoutModel } from "../fallback/asks";
import { RULES_ONLY_ENGINE } from "../fallback/rulesOnly";
import { type ExtractionResult, type Extractor, MODEL_CHAIN } from "../llm/groq";
import { SAMPLES } from "../samples";
import { toResponse } from "./reviewHandler";

const DAY = 86_400;
/** A backup model's answer is good, but the first model should soon get another turn. */
const BACKUP_SECONDS = 300;

const secondsToKeep = (engine: string) => (engine === RULES_ONLY_ENGINE ? 0 : engine === MODEL_CHAIN[0].model ? DAY : BACKUP_SECONDS);

const cacheControl = (seconds: number) => {
  if (seconds === 0) return "no-store";
  const shared = `public, max-age=0, s-maxage=${seconds}`;
  return seconds === DAY ? `${shared}, stale-while-revalidate=${DAY}` : shared;
};

interface Saved extends ExtractionResult {
  /** When the AI answered, and how long it took. */
  at: number;
  latencyMs: number;
}

/**
 * Reviews of the four built-in samples. Server memory is not shared between Vercel instances, but its CDN
 * is, and it keeps GET responses that allow it. So one real answer serves every visitor, and a demo cannot
 * use up the day's quota. The text is fixed, so nobody's message ever has a shared address.
 */
export function createSampleHandler(extract: Extractor, now: () => number = Date.now) {
  const saved = new Map<string, Promise<Saved>>();

  const ask = async (text: string): Promise<Saved> => {
    const started = now();
    const result = await extract(text).catch(() => ({ engine: RULES_ONLY_ENGINE, proposals: withoutModel(text) }));
    return { ...result, at: now(), latencyMs: now() - started };
  };

  return async (id: string): Promise<Response> => {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) {
      const error = { code: "not_found", message: "There is no such sample." };
      return Response.json({ error }, { status: 404, headers: { "cache-control": "no-store" } });
    }

    const usable = ({ engine, at }: Saved) => now() - at < secondsToKeep(engine) * 1000;
    const pending = saved.get(id);
    const earlier = pending && (await pending);
    const reused = earlier !== undefined && usable(earlier);
    // Someone may have asked again while this request waited. Kept before it settles, so everyone shares one call.
    if (!reused && saved.get(id) === pending) saved.set(id, ask(sample.text));
    const { engine, proposals, at, latencyMs } = reused ? earlier : await saved.get(id)!;
    const review = toResponse(sample.text, { engine, proposals }, { cached: reused, latencyMs, reviewedAt: at });
    return Response.json(review, { headers: { "cache-control": cacheControl(secondsToKeep(engine)) } });
  };
}
