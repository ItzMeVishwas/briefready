import { createExtractor, groqCall } from "@/lib/llm/groq";
import { createReviewHandler } from "@/lib/server/reviewHandler";

/** Three model attempts at 12 seconds each, plus headroom. */
export const maxDuration = 45;

export const POST = createReviewHandler(createExtractor(groqCall(process.env.GROQ_API_KEY)));
