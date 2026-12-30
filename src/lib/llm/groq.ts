import Groq from "groq-sdk";
import type { ChatCompletionCreateParamsNonStreaming } from "groq-sdk/resources/chat/completions";
import { z } from "../zod";
import { withoutModel } from "../fallback/asks";
import { RULES_ONLY_ENGINE } from "../fallback/rulesOnly";
import { extractionSchema, type Proposal } from "../schema";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";

type ModelParams = Pick<
  ChatCompletionCreateParamsNonStreaming,
  "reasoning_effort" | "include_reasoning" | "reasoning_format"
>;

/** Tried in order. Reasoning parameters differ per model family and must not be mixed. */
export const MODEL_CHAIN: ReadonlyArray<{ model: string; strict: boolean; params: ModelParams }> = [
  { model: "openai/gpt-oss-120b", strict: true, params: { reasoning_effort: "low", include_reasoning: false } },
  { model: "openai/gpt-oss-20b", strict: true, params: { reasoning_effort: "low", include_reasoning: false } },
  { model: "qwen/qwen3.8-27b", strict: false, params: { reasoning_effort: "none", reasoning_format: "hidden" } },
];

const REQUEST_TIMEOUT_MS = 10_000;
/** After this long, the built-in rules answer instead of trying one more model. */
const PATIENCE_MS = 15_000;
const MAX_COMPLETION_TOKENS = 3_000;
const DEFAULT_COOLDOWN_MS = 5_000;
const MAX_COOLDOWN_MS = 60_000;

function toResponseSchema(): Record<string, unknown> {
  const schema: Record<string, unknown> = { ...z.toJSONSchema(extractionSchema) };
  delete schema.$schema;
  return schema;
}
export const RESPONSE_SCHEMA = toResponseSchema();

export type CompletionCall = (
  params: ChatCompletionCreateParamsNonStreaming,
) => Promise<{ choices: Array<{ message: { content: string | null } }> }>;

export interface ExtractionResult {
  engine: string;
  proposals: Proposal[];
}
export type Extractor = (text: string) => Promise<ExtractionResult>;

/** Retries are off: on a 429 the next model is a better bet than waiting for this one. */
export function groqCall(apiKey: string | undefined): CompletionCall | null {
  if (!apiKey?.trim()) return null;
  const client = new Groq({ apiKey: apiKey.trim(), maxRetries: 0, timeout: REQUEST_TIMEOUT_MS });
  return (params) => client.chat.completions.create(params);
}

/** Tries each model in turn and always resolves: the last resort needs no network. */
export function createExtractor(call: CompletionCall | null, now: () => number = Date.now): Extractor {
  const coolingUntil = new Map<string, number>();

  return async (text) => {
    const started = now();
    for (const { model, strict, params } of call ? MODEL_CHAIN : []) {
      if (now() - started >= PATIENCE_MS) break;
      if ((coolingUntil.get(model) ?? 0) > now()) continue;
      try {
        const completion = await call!({
          model,
          stream: false,
          temperature: 0,
          max_completion_tokens: MAX_COMPLETION_TOKENS,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: buildUserMessage(text) },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name: "project_review", strict, schema: RESPONSE_SCHEMA },
          },
          ...params,
        });
        const { items } = extractionSchema.parse(JSON.parse(completion.choices[0]?.message.content ?? ""));
        return { engine: model, proposals: items };
      } catch (error) {
        const status = error instanceof Groq.APIError ? error.status : undefined;
        // Name and status only. Error bodies can echo the client's text.
        console.warn(`[review] ${model} failed: ${status ?? (error instanceof Error ? error.name : "unknown")}`);
        if (status === 429) coolingUntil.set(model, now() + retryAfterMs(error));
        if (status === 401 || status === 403) break;
      }
    }
    return { engine: RULES_ONLY_ENGINE, proposals: withoutModel(text) };
  };
}

function retryAfterMs(error: unknown): number {
  const header = error instanceof Groq.APIError ? error.headers?.get("retry-after") : null;
  const seconds = Number(header);
  return header && Number.isFinite(seconds) ? Math.min(seconds * 1000, MAX_COOLDOWN_MS) : DEFAULT_COOLDOWN_MS;
}
