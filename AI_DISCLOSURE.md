# AI disclosure (Rule 7)

## AI inside the product

BriefReady sends the message to a model on Groq: `openai/gpt-oss-120b`, then `openai/gpt-oss-20b`, then `qwen/qwen3.8-27b` if the earlier ones are unavailable. With PII Guard on, detected emails, phone numbers and any names you list are replaced before sending.

The model only suggests points and quotes. It does not decide what is Confirmed and does not write the brief or the questions. Those come from fixed rules in `src/lib/gate/`, `src/lib/scanner/` and `src/lib/composer/`. The app never sends anything to a client.

## AI used to build it

### Round 1: concept and blueprint

<!-- Vishwas: complete this before submitting. State which AI tools you used in Round 1 and for what. -->
_To be completed by Vishwas Cheedalla._

### Round 2: the build

- **Tool:** Claude Code (Claude Opus 5.6), with Context7 for library documentation and Playwright for browser checks.
- **Directed by Vishwas Cheedalla:** the product idea and rules, the seven dimensions, the three improvements, the model chain, the palette, the layout, the sample messages and the acceptance tests. These were given as a written specification.
- **Produced by Claude Code from that specification:** the application code, tests, interface copy and this documentation.
- **Added by Claude Code beyond the specification:** blocking of text aimed at the AI, the clashing-date rule, exclusion headings over bullet lists, building the brief from quotes only, and the in-browser fallback.

## Test data

The four samples and all adversarial messages are made up. `src/lib/__tests__/fixtures/adversarial.ts` holds hand-written bad model output. `src/lib/__tests__/fixtures/recorded-groq.json` holds real responses to the four samples, recorded on 29 December 2026.
