import { createExtractor, groqCall } from "@/lib/llm/groq";
import { createReviewHandler } from "@/lib/server/reviewHandler";

/** The model attempts give up after about 25 seconds. The rest is headroom. */
export const maxDuration = 45;

export const POST = createReviewHandler(createExtractor(groqCall(process.env.GROQ_API_KEY)));
