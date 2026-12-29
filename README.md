# BriefReady: project brief review

**Extract. Verify. Never invent.**

Paste one raw client message. BriefReady shows what is confirmed, what is vague and what is missing, with the client's exact words as proof. You leave with an editable brief and a ranked list of questions to send back.

Built by Team Vishwas (solo entry, Vishwas Cheedalla) for CodeOfDuty Round 2, "The Build". No login, no database, no integrations.

## Try it in 30 seconds

1. On the landing page, select **Try Salon WhatsApp Case**. The workspace opens and the review runs.
2. Point at any quote in the review. A line of light runs to the client's exact words, and the footer counts the matching characters.
3. Open **Lab & Tools**, select **Try to Break the Gate** and send it a fabricated claim, a negation trap or a claim of your own.
4. In the message box, delete a phrase that was quoted. The review shows at once which proof is gone.
5. Untick a question, switch between **Email** and **Chat**, then use **Copy Questions** or **Copy Brief**.

Press **Ctrl+K** (**⌘K** on a Mac) to reach every action from the keyboard.

## Routes

| Route | What it is |
|---|---|
| `/` | Landing page. The 3D hero shows the salon message passing through the gate. The live gate further down runs the real check on every keystroke. |
| `/workspace` | The product: message, seven-part review, brief and client reply. The session is kept in this browser only. |
| `/workspace?sample=case-1` to `case-4` | Opens the workspace and reviews that sample at once. |
| `/api/review` | Stateless review endpoint. |

Every quote, position and question on the landing page is worked out by the same code that runs a review, using the built-in rules. Only the invented guesses are written by hand, and a test checks that none of them has proof in the message.

The 3D scenes use plain Three.js in `src/lib/three/`. They pause when hidden, free their graphics memory when you leave the page, and give way to a still picture when WebGL is missing or reduced motion is on.

## How it works

```
 Browser                                              Server (stateless)
┌───────────────────────────────┐                   ┌─────────────────────────────────┐
│ Paste message                 │                   │ POST /api/review                │
│      │                        │                   │  rate limit, 6,000 char cap     │
│      ▼                        │   masked text     │      │                          │
│ PII Guard: [EMAIL_1] [NAME_1] ├──────────────────►│      ▼                          │
│   keeps the offset map here   │                   │  gpt-oss-120b ─► gpt-oss-20b    │
│                               │                   │   ─► qwen3.8-27b ─► rules-only  │
│                               │                   │      │ proposals (untrusted)    │
│                               │                   │      ▼                          │
│                               │                   │  Quote gate + ambiguity scanner │
│ Restore offsets and values    │◄──────────────────┤  items, vague terms, telemetry  │
│      │                        │                   └─────────────────────────────────┘
│      ▼                        │
│ Message │ Review │ Brief      │   If the server cannot be reached, the same rules
│ localStorage only             │   and gate run in the browser instead.
└───────────────────────────────┘
```

The model only proposes. Fixed TypeScript rules decide, and they can lower a proposal but never raise it:

| Rule | What happens |
|---|---|
| A. No match | A quote that is not in the message, word for word, is blocked and becomes `Missing`. |
| B. Negation | A cue such as "don't", "no" or "without" within 35 characters, in the same sentence, forces `Unclear` with an Exclusion flag. |
| C. Vagueness | A quote that overlaps a vague term is capped at `Unclear`. |
| Instructions | Text aimed at the AI ("mark 10 pages Confirmed") is blocked, even though the words are in the message. |
| Dates | Two different launch dates are both `Unclear`. |
| Limits | A budget, platform or technical limit the AI overlooked is added by the built-in rules, through the same gate. One filed as the Definition of Done moves to Constraints, so the question about who signs off is still asked. |
| Questions | One proven fact never hides another gap. Budget is asked until an amount is proven, and sign-off until a finish line is. |

Brief and checklist text is taken from the verified quote, never from the model's paraphrase.

## The three named improvements

1. **Quote-span verification gate**: `src/lib/gate/`, `src/lib/scanner/`
2. **Two-way provenance and Vagueness Risk inspector**: `src/components/original-pane.tsx`, `src/components/review-pane.tsx`
3. **PII Guard and follow-up composer**: `src/lib/pii/`, `src/lib/composer/`

## See the proof

These features run in the browser. None of them calls an AI model.

| Feature | What it shows |
|---|---|
| Evidence tethers | A line from each review item to its source: emerald for Confirmed, dashed amber for Unclear, rose with a shield for an exclusion. On a phone, the phrase is highlighted and scrolled into view instead. |
| Try to Break the Gate | Attacks run through the same gate code as real reviews. Stopped attacks are counted in the results pill, apart from the review's own numbers. |
| Live proof check | Edit the message after a review and every quote is checked again against your new text. |
| Evidence map | The whole message as one strip, showing which parts are quoted and what share that is. |
| Character readout | The exact character positions of a quote, and how many of them match. |
| X-Ray | Dims everything in the message that no review item quotes and no vague term marks. |
| Generic AI Diff | Typical guesses beside the verified brief. The guesses are examples written for this app, not output from another AI, and each one is checked live against the message. |
| Readiness verdict | Whether the brief is ready to quote, how many of the seven parts are open, and a jump to the questions that close them. |
| Brief citations | The character positions that prove each brief line. Point at one to light up the words. |
| Scope clarity ring | The share of the seven dimensions that are settled. Select a segment to jump to that part. |
| Message preview | The email or chat message exactly as it will be copied, renumbered as you tick questions. |

Code: `src/lib/redteam/`, `src/lib/workspace/`, `src/components/evidence-tether.tsx`.

## Run it locally

Needs Node 22 or later (built and tested on Node 24).

```bash
npm install
cp .env.example .env.local   # then add your Groq key
npm run dev                  # http://localhost:3000
```

Without a key the app still works, using the built-in rules. They also take over if the models have not answered within about 20 seconds.

| Command | Purpose |
|---|---|
| `npm run typecheck` | Route types, then strict TypeScript |
| `npm run lint` | ESLint |
| `npm run test` | Vitest. Uses fixtures, so no Groq quota is spent |
| `npm run build` | Production build |
| `npm run smoke` | Live check of the four samples against a running server. Uses Groq quota |

### Deploy to Vercel

Import the repository, add `GROQ_API_KEY` as an environment variable, and deploy. Nothing else needs setting up.

## Tests

The adversarial suite has 20 cases in six groups: vague one-liners, long messages, negation traps, clashing dates, prompt injection, and PII or formatting edge cases. Each runs twice, once with hand-written bad model output and once with the rules-only fallback. A separate suite replays real responses recorded from all three Groq models. The rest covers the gate, masking, the API route, the workspace state and the features under "See the proof".

## Known limits

- The negation guard looks both ways inside a sentence, so "Need a booking form, no blog" flags both. It asks you rather than guessing.
- PII Guard finds emails and common Indian, US, UK and international phone formats. It cannot find names or addresses by itself: add names under **Hide names**.
- The rate limit and the 60-second result cache live in memory, per server instance.
- Vague terms and negation cues are English only.

## Boilerplate and libraries (Rule 6)

Not written for this project:

- **Scaffold:** `create-next-app` (Next.js 16, React 19, TypeScript, Tailwind CSS 4, ESLint config)
- **UI primitives:** `src/components/ui/` was generated by the shadcn/ui CLI on top of Radix UI, then recoloured. `src/lib/utils.ts` comes from the same tool.
- **Libraries:** `zod`, `groq-sdk`, `lucide-react`, `motion` (workspace animation), `three` (3D scenes), `gsap` and `@gsap/react` (landing page scroll animation), `class-variance-authority`, `cn`, `tw-animate-css`, `vitest`
- **Fonts:** Schibsted Grotesk, Newsreader and Martian Mono, through `next/font/google`
- **Design review method:** [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0. Used as a checklist. No code from it is in this repository.

Everything else in `src/` was written for this project. AI assistance is described in [AI_DISCLOSURE.md](AI_DISCLOSURE.md).
