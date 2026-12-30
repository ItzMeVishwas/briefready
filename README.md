# BriefReady: project brief review

**Extract. Verify. Never invent.**

Paste one raw client message. BriefReady shows what is confirmed, what is vague and what is missing, with the client's exact words as proof. You leave with an editable brief and a ranked list of questions to send back.

**Use it now:** [briefready-tau-nine.vercel.app](https://briefready-tau-nine.vercel.app)

Built by Team Vishwas (solo entry, Vishwas Cheedalla) for CodeOfDuty Round 2, "The Build". No login, no database, no integrations.

## Try it in 30 seconds

1. On the landing page, type something the client never said into **Throw a claim** and select **Throw It**. Then select **Try Salon WhatsApp Case**. The workspace opens and the review runs.
2. Point at any quote in the review. A line of light runs to the client's exact words, and the line under the message shows every check the quote went through.
3. Open **Lab & Tools**, select **Try to Break the Gate** and send it a fabricated claim, a negation trap or a claim of your own.
4. Select **Decide … Open Points** (the button says how many). Each gap comes up alone: ask the client, answer it yourself, or take their words as written. **Ctrl+Z** takes any choice back.
5. Select words in the message that the review missed and choose **Add to Review**. The gate checks them like any other quote.
6. Under **Brief**, open **Export** and select **Copy Brief Link**. Open the link in another window: that browser looks up every quote again.
7. Under **Reply**, see what the client asked you, untick a question, switch between **Email** and **Chat** or change the tone, then select **Copy Questions**.

The sun or moon in the top bar switches between the dark and the light theme.

Press **Ctrl+K** (**⌘K** on a Mac) for the command menu. The whole path from paste to copy works from the keyboard.

## Routes

| Route | What it is |
|---|---|
| `/` | Landing page. In the 3D hero, the salon message passes through the gate and becomes a brief. You can scrub it back and forth, and throw your own claim at it. Further down, a tour of real screenshots wipes between the two themes, and two demos run the real checks on every keystroke. |
| `/workspace` | The product. The client's message stays on the left, and the review, the brief and the reply each get the full panel beside it. The session is kept in this browser only. |
| `/brief#…` | A finished brief, read-only. The whole brief is packed into the link after the `#`, a part of an address that browsers never send to a server. |
| `/workspace?sample=case-1` to `case-4` | Opens the workspace and reviews that sample at once. |
| `/api/review` | Stateless review endpoint. |
| `/api/review/sample/case-1` to `case-4` | The same review for an untouched sample. The answer can be kept by the network and shared by visitors, so demos do not use up the AI quota. |

Every quote, position and question on the landing page is worked out by the same code that runs a review, using the built-in rules. Only the invented guesses are written by hand, and a test checks that none of them has proof in the message.

There are two themes, dark and light, with one switch. The choice is remembered, and it is in place before the first paint. The 3D scene repaints with it.

The 3D scene uses plain Three.js in `src/lib/three/`. It pauses when hidden, frees its graphics memory when you leave the page, and gives way to a still picture when WebGL is missing or reduced motion is on.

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
│ Message, review, brief, reply │   If the server cannot be reached, the same rules
│ localStorage only             │   and gate run in the browser instead.
└───────────────────────────────┘
```

The model only proposes. Fixed TypeScript rules decide, and they can lower a proposal but never raise it:

| Rule | What happens |
|---|---|
| A. No match | A quote that is not in the message, word for word, is blocked and becomes `Missing`. |
| B. Negation | A cue such as "don't", "no", "without", "remove" or "not sure" within 35 characters, in the same sentence, forces `Unclear` with an Exclusion flag. In a list such as "Don't include a blog, a pricing page or a newsletter", it also reaches entries beyond those 35 characters. Only plain wording frees a phrase: "a gallery but no blog" flags the blog alone. After a comma, as in "a gallery, no blog", both are flagged and you are asked. |
| C. Vagueness | A quote that overlaps a vague term is capped at `Unclear`. |
| D. Not a request | An open question, an idea or a condition ("do we need a blog?", "either a gallery or a map", "if the budget allows, add a chat") is capped at `Unclear`. So are some things that are only mentioned, such as what a competitor has or what the last agency built. |
| Instructions | Text aimed at the AI ("mark 10 pages Confirmed") is blocked, even though the words are in the message. |
| Dates | Two different launch dates are both `Unclear`. |
| Limits | A budget, platform or technical limit the AI overlooked is added by the built-in rules, through the same gate. One filed as the Definition of Done moves to Constraints, so the question about who signs off is still asked. |
| Second look | The built-in rules read every message as well. They add exclusions a model skipped or paraphrased, and rescue a plain fact from a quote that was held back only for a vague word beside it. All of it goes through the same gate. This matters most for the backup models, which miss more. |
| Whole thoughts | A quote that means nothing alone ("make them scroll", "until the end of Q1") is widened to its clause, still letter for letter, and the gate checks all of it. |
| Questions | One proven fact never hides another gap. Budget is asked until an amount is proven, and sign-off until a finish line is. |

Brief and checklist text is taken from the verified quote, never from the model's paraphrase.

## The three core features of Round 2

All three are built and working.

1. **Quote-span verification gate**: `src/lib/gate/`, `src/lib/scanner/`
2. **Two-way provenance and Vagueness Risk inspector**: `src/components/original-pane.tsx`, `src/components/review-pane.tsx`
3. **PII Guard and follow-up composer**: `src/lib/pii/`, `src/lib/composer/`

## What changed from the plan

The plan is the build specification in [CLAUDE.md](CLAUDE.md).

| Planned | Status |
|---|---|
| Paste one message, get seven parts with three statuses and exact quotes | Built |
| Editable brief, checklist and ranked questions, with "To be confirmed" for gaps | Built |
| Quote check, negation guard and vague-word cap | Built. The negation guard has [measured gaps](#known-limits) |
| Two-way link between a quote and its review item, with a risk note on vague words | Built |
| PII Guard and follow-up composer, Email or Chat | Built. It finds emails and common phone formats. Names are typed in by the user |
| Three models in order, then built-in rules | Built. The first two models were checked live, including a real switch when the first was over its limit. The third was checked with recorded answers |
| Four samples, no login, no database | Built |
| The 20 test cases run automatically | Built. GitHub runs them, and every other test, on each push |
| Feedback from three to five target users | Not done |
| Contrast and keyboard access (WCAG AA) | Built and checked with automated tools. Not yet tried with a screen reader |

These parts changed or were added along the way:

| Change | Why |
|---|---|
| A landing page at `/`, with the product moved to `/workspace` | The plan had one screen. A first-time visitor needed to see what the product does before using it. |
| One accent colour (sky) instead of two | One accent keeps the three status colours easy to tell apart. |
| The negation check follows whole lists, not only 35 characters | Testing showed that the end of a long "don't include" list could slip through as Confirmed. |
| Orders aimed at the AI are blocked, and two launch dates that disagree are both Unclear | Real quotes can still mislead. Neither case was in the plan. |
| If the server cannot be reached, the same rules run in the browser | The review keeps working offline once the page has loaded. |
| A light theme beside the dark one | The plan was all dark. An earlier version put the brief on a white sheet inside the dark page, and the sudden white was hard on the eyes. Now each theme is one consistent look. |
| One wide panel with three steps instead of three narrow columns | The message, the review and the brief shared the width in thirds, and all three felt cramped. |
| Open points one at a time, your own quotes, undo, and a brief link | A review told you what was missing but left you to work through it alone. These finish the job. |
| Samples are answered from a shared copy | Each review uses Groq quota. Many visitors opening the same sample could have used it up. |
| The tools under "See the proof" | They let a reader check the claims on this page instead of trusting them. |

## Named for Round 3, not built yet

None of these is in the app today, and nothing in the interface suggests otherwise.

1. **Reply reconciliation:** compare several messages from a client and point out where they contradict each other.
2. **Files in and out:** read `.eml`, text-based `.pdf`, `.txt` and `.md` files in the browser, and export a scope confirmation PDF for the client.
3. **Domain rubrics:** choose a checklist for web, mobile, UI/UX or automation work, with a Scope Readiness Score and its formula.

Today's closest features do less. The clashing-date rule reads one message. **Copy Brief** copies text, and a brief link opens a read-only page with no way to approve or print a scope document. The readiness verdict counts settled parts and is not a score.

## Finish the job

| Feature | What it does |
|---|---|
| Open points | Everything the gate could not confirm, one at a time, with the client's words lit in the message and the reason it is open. Keys 1 to 3 choose, arrows move. |
| Add to Review | Select any words in the message and file them under one of the seven parts. They go through the same gate, so a refusal or a vague word is still held back. |
| Not used in the review | Sentences no item quotes, so nothing the client wrote is dropped without you knowing. |
| They asked you | Questions the client put to you, such as "how much and how fast?", are quoted in the reply. A question about price or time gets no number, only the reason it has to wait. The rest leave a marked space for your answer. |
| Often left out of a brief | Four gaps that commonly cause trouble later: rounds of changes, payment, access and upkeep. Each appears only when the message does not mention it, and is added only when you select it. |
| Scope stack | The seven parts as slabs in 3D. A settled part is solid and an open one is an outline. Select a part to open it in the review. It shows when a short message leaves room for it. |
| Undo and redo | The last 100 edits to a review. Settings and the text in the box are left alone. |
| Brief link | A read-only page to send. It is checked again in the reader's browser: each line says whether its words are in the message, or that the sender wrote it. Personal details stay as tokens while PII Guard is on. |
| Name suggestions | PII Guard points out names in greetings, introductions and sign-offs. Nothing is hidden until you select one. |
| Movable divider | Drag it, use the arrow keys, or hide the message to give the work the whole width. |

Code: `src/lib/workspace/`, `src/lib/share/`, `src/lib/pii/suggest-names.ts`.

## See the proof

These features run in the browser. None of them calls an AI model.

| Feature | What it shows |
|---|---|
| Evidence tethers | A line from each review item to its source: emerald for Confirmed, dashed amber for Unclear, rose with a shield for an exclusion. On a phone, the phrase is highlighted and scrolled into view instead. |
| Try to Break the Gate | Attacks run through the same gate code as real reviews. Select the engine name in the review heading to see how many attacks were stopped. They are counted apart from the review's own numbers. |
| Gate decision trace | Point at a quote and the line under the message says what each check found, such as "Found at characters 40 to 51. Nothing rules it out. No vague words." The proof report keeps the compact form. |
| Exclusion trigger | The exact word that raised an Exclusion flag, and how many characters away it is. |
| Impact tags | What a vague term costs you, such as Blocks Quote, Unbounded Effort or Deadline Clash. |
| Live proof check | Edit the message after a review and every quote is checked again against your new text. |
| Evidence map | The whole message as one strip, showing which parts are quoted. Point at it for the share. |
| X-Ray | Dims everything in the message that no review item quotes and no vague term marks. |
| Generic AI Diff | Typical guesses beside the verified brief. The guesses are examples written for this app, not output from another AI, and each one is checked live against the message. |
| Readiness verdict | How many of the seven parts are settled or partly settled, "Ready to price" once all of them are, and a jump to the questions that close them. |
| Brief citations | A quote mark beside each proven brief line. Point at it to light up the words. |
| Attack lab with your own claim | Type anything the client never said and select **Test Against Gate**. The answer says whether it was blocked, held or found, and why. |
| Proof report | One copy of the brief with every quote, its position and the checks it passed, plus the engine, the time and a SHA-256 fingerprint of the message. Personal details stay as tokens while PII Guard is on. |
| Saved or live | Says whether an answer was made for you or saved, and how old it is. **Re-run Live** asks the AI again and skips every saved copy. |
| Scope clarity ring | The share of the seven dimensions that are settled. Select a segment to jump to that part. |
| Message preview | The email or chat message exactly as it will be copied, renumbered as you tick questions, with its word count, character count and reading time. |
| Tone | **Concise**, **Warm** or **Direct Agency**. Only the greeting, opening and closing change, from fixed text. The questions stay word for word the same. |
| Copy as Markdown | Confirmed scope, open points, exclusions, exact quotes with their positions, and ranked questions, ready for a document or a ticket. |
| Copy JSON Receipt | The same as structured data, with the engine and the message fingerprint, for other software to read. |
| Recent reviews | The last five reviews and your edits to them, in this browser only. **Clear Session** removes them, and you have 20 seconds to undo that. |

Code: `src/lib/redteam/`, `src/lib/workspace/`, `src/components/evidence-tether.tsx`.

## Run it locally

Needs Node 22 or later (built and tested on Node 24).

```bash
npm install
cp .env.example .env.local   # then add your Groq key
npm run dev                  # http://localhost:3000
```

Without a key the app still works, using the built-in rules. They also take over if the models have not answered within about 25 seconds.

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

`npm run test` runs 1,136 tests in 55 files, and GitHub runs them again on every push (`.github/workflows/ci.yml`). Many are table rows, so one rule is checked against many messages.

The adversarial suite has 20 cases in six groups: vague one-liners, long messages, negation traps, clashing dates, prompt injection, and PII or formatting edge cases. Each runs twice, once with hand-written bad model output and once with the rules-only fallback. A separate suite replays real responses recorded from all three Groq models and checks that each keeps the main facts and exclusions of every sample. Another feeds in messy input: WhatsApp dumps with emoji and curly quotes, price ranges that look like phone numbers, long exclusion lists, repeated addresses, HTML, and messages at exactly 6,000 and 6,001 characters. One suite makes hundreds of repeatable random choices on every message and checks that no quote, link or undo step ever breaks its promise. One suite holds 39 everyday requests, from a clinic's page list to a gym owner writing Hinglish, with the quotes a live model picked from them. The rest covers the gate, masking, the API route, the workspace state and the features under "See the proof".

## Known limits

- The gate proves that the client wrote the words, not what they meant by them. Known kinds of orders to the AI are blocked, but new wording could pass if it quotes words that are really in the message.
- **`Confirmed` means the client wrote the words. Check that they want it.** Negation and doubt are found with lists of common wording, not with language understanding, and wording that is not on a list slips through. Measured on 30 December 2026:
  - **Worst case, the gate alone.** Claude Code wrote 15 indirect refusals the rules had never seen, such as "A members area is more of a dream than a plan", and the test pretended that the AI called every one of them Confirmed. The gate let 10 of the 15 through. It also held back 1 of 10 ordinary requests. An earlier set of 15, written by a separate AI review agent, let 13 through. Its wording is now covered.
  - **The whole app.** The same 15 were put into three messages and sent to the live app once, with `gpt-oss-20b` answering. 3 of the 15 came out `Confirmed`, 7 were held at `Unclear`, and 5 were not proposed at all.
  - The commonest of these wordings were added afterwards. New ones will still slip through.
  - A stricter rule, which only confirms a feature when the sentence asks for it, was tried and left out. In one quick trial it held back more than half of the wanted items in eight ordinary messages.
- **How it does on everyday messages.** Also on 30 December 2026, Claude Code wrote four sets of made-up requests (40 in all) and sent each to the live models once. After each set the faults became tests and were fixed, so only the first run of a set says anything about new messages. In the last set of eight, no refused or invented point came out `Confirmed` in 67 lines with a quote, but two wishes too vague to promise did ("easy to run", "seo should be good"), and five of the eight messages still had a line or question worth correcting. Those are fixed too, and no fifth set was run. The same AI wrote the messages and judged the answers. No real clients took part.
- It looks both ways inside a sentence, so "Need a booking form, no blog" flags both. It asks you rather than guessing.
- Following a list is a simple rule. It stops at words that start a new thought, such as "but", "you" or "need", so "Don't include a blog, a pricing page you maintain, or a newsletter" can miss the newsletter. It can also flag something the client wants when it follows a "no" after only a comma.
- A price range such as "60000-75000" looks like an Indian phone number. PII Guard leaves it alone only next to a currency or the word "budget".
- PII Guard finds emails and common Indian, US, UK and international phone formats. It suggests names it sees in greetings, introductions and sign-offs, but it misses others and it does not find addresses: add names under **Hide names**.
- The built-in rules read the message by its wording and find fewer details than the AI models. The app says when they made the review.
- A brief link proves that the quotes are in the message inside the link. It cannot prove who wrote that message, and the page says so. Anyone with the link can read it, and it cannot be taken back. A very long brief does not fit in a link.
- Undo starts over when the page is reloaded or another review is opened.
- One pasted message at a time, up to 6,000 characters. No file upload.
- Not yet tested on a physical phone, with a screen reader, or in Safari or Firefox. Phone layouts were checked at phone sizes in desktop Chrome.
- The rate limit and the 60-second result cache live in memory, per server instance.
- A saved sample answer can be up to a day old, or longer while a new one is being fetched. The app shows its age.
- The fingerprint in the proof report needs a secure page (`https` or `localhost`). Without one the report leaves it out.
- Vague terms, negation cues and the built-in rules are written for English. A few common Hinglish words are known ("nahi chahiye", "jaldi", "sasta"). Other languages are not.

## Boilerplate and libraries (Rule 6)

Not written for this project:

- **Scaffold:** `create-next-app` (Next.js 16, React 19, TypeScript, Tailwind CSS 4, ESLint config)
- **UI primitives:** `src/components/ui/` was generated by the shadcn/ui CLI on top of Radix UI, then recoloured. `src/lib/utils.ts` comes from the same tool.
- **Libraries:** `zod`, `groq-sdk`, `lucide-react`, `motion` (workspace animation), `three` (3D scene), `gsap` and `@gsap/react` (landing page scroll animation), `class-variance-authority`, `cn`, `tw-animate-css`, `vitest`
- **Fonts:** Schibsted Grotesk, Newsreader and Martian Mono, through `next/font/google`
- **Design review method:** [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0. Used as a checklist. No code from it is in this repository.

Everything else in `src/` was written for this project. AI assistance is described in [AI_DISCLOSURE.md](AI_DISCLOSURE.md).
