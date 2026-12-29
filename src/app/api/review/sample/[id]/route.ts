import { createExtractor, groqCall } from "@/lib/llm/groq";
import { createSampleHandler } from "@/lib/server/sampleHandler";

export const maxDuration = 45;

const review = createSampleHandler(createExtractor(groqCall(process.env.GROQ_API_KEY)));

export const GET = async (_: Request, { params }: RouteContext<"/api/review/sample/[id]">) => review((await params).id);
