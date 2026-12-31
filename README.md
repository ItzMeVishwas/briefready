# BriefReady: project brief review

**Extract. Verify. Never invent.**

Paste one raw client message. BriefReady shows what is confirmed, what is vague and what is missing, with the client's exact words as proof. Send the open questions as one link. Your client answers them one at a time, with no account, and their answers fill the brief.

**Use it now:** [briefready-tau-nine.vercel.app](https://briefready-tau-nine.vercel.app)

Built by Team Vishwas (solo entry, Vishwas Cheedalla) for CodeOfDuty Round 2, "The Build". No login, no database, no integrations.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="public/tour/review-dark-wide.webp">
  <img src="docs/demo.webp" width="960" alt="A 19-second film without sound. On the landing page, words from a client's WhatsApp message fly into bars of glass. Then the workspace opens: the message on the left with its phrases marked, and on the right the review, an open point, and the reply to the client.">
</picture>

*The real app, filmed on 31 December 2026. The answer it shows was recorded from `gpt-oss-120b`.*

| Looking for | Go to |
|---|---|
| The product, working | [Try it in 30 seconds](#try-it-in-30-seconds). New here? Select **Show Me Around** on the site |
| Architecture and the main technical decisions | [How it works](#how-it-works), [Main technical decisions](#main-technical-decisions) |
| APIs, AI models, data, libraries and services | [Everything it uses](#everything-it-uses-rule-6) |
| Progress against the plan | [What changed from the plan](#what-changed-from-the-plan) |
| The three improvements named for Round 3 | [Named for Round 3](#named-for-round-3-not-built-yet) |
| Testing and feedback | [Tests](#tests), [What people have tried](#what-people-have-tried) |
| Privacy, security, accessibility and design | [Privacy and security](#privacy-and-security), [Design](#design) |
| What it still gets wrong | [Known limits](#known-limits) |
| Who did what | [Who did what](#who-did-what) |

## Try it in 30 seconds

1. On the landing page, type something the client never said into **Throw a claim** and select **Throw It**. It shatters on the glass. Then select **Try Salon WhatsApp Case**. The workspace opens and the review runs.
2. Point at any quote in the review. A line of light runs to the client's exact words, and the line under the message shows every check the quote went through.
3. Open **Lab & Tools**, select **Try to Break the Gate** and send it a fabricated claim, a negation trap or a claim of your own.
4. Already have a brief from ChatGPT? In the same menu, select **Check Another AI's Brief** and paste it, or select **Use an Example**. Every line is held against the client's message, and what the other AI made up is struck out.
5. Select **Decide … Open Points** (the button says how many). Each gap comes up alone: ask the client, answer it yourself, or take their words as written. **Ctrl+Z** takes any choice back.
6. Select words in the message that the review missed and choose **Add to Review**. The gate checks them like any other quote.
7. Under **Brief**, open **Export** and select **Copy Brief Link**. Open the link in another window: that browser looks up every quote again.
8. Under **Reply**, untick a question, switch between **Email** and **Chat** or change the tone, then select **Copy Questions**.
9. Still under **Reply**, select **Try It as Your Client**. Answer the first question with "something modern" and see what it says. Then send your answers to the workspace and watch the brief fill. To answer on your own phone, select **QR Code** and point its camera at the screen.

The sun or moon in the top bar switches between the dark and the light theme.

Press **Ctrl+K** (**⌘K** on a Mac) for the command menu. The whole path from paste to copy works from the keyboard.

## Routes

| Route | What it is |
|---|---|
| `/` | Landing page. The brief stands there as seven bars of glass, one for each part. The words of the salon message fly into the bars they prove. You can scrub that back and forth, and throw your own claim at it. As you scroll on, the guesses of a general AI smash on the glass, and then a client's answers fill the bars that are still open, until all seven close into one block. Further down are real screenshots, a slab of glass where you can watch the check look for a claim line by line, a brief from another AI held against the message, and what the check still gets wrong, with numbers. |
| `/workspace` | The product. The client's message stays on the left, and the review, the brief and the reply each get the full panel beside it. The session is kept in this browser only. |
| `/answer#…` | The page your client opens. One question at a time, with the brief taking shape beside it in the same glass. The questions are packed into the link after the `#`, so nothing is stored. |
| `/brief#…` | A finished brief, read-only. The whole brief is packed into the link after the `#`, a part of an address that browsers never send to a server. |
| `/workspace?sample=case-1` to `case-4` | Opens the workspace and reviews that sample at once. |
| `/workspace?check` | Opens the workspace with the check of another AI's brief. |
| `/api/review` | Stateless review endpoint. |
| `/api/review/sample/case-1` to `case-4` | The same review for an untouched sample. The answer can be kept by the network and shared by visitors, so demos do not use up the AI quota. |

Every quote, position and question on the landing page is worked out by the same code that runs a review, using the built-in rules. Only the invented guesses and the sample client's answers are written by hand. A test checks that none of the guesses has proof in the message, and the answers go through the same check a real client's do.

There are two themes, dark and light, with one switch. The choice is remembered, and it is in place before the first paint. The 3D scenes repaint with it.

The 3D uses plain Three.js in `src/lib/three/`, with shaders written for it. Rays are traced through all seven bars of glass, so the bars are seen through each other and in the floor, and the words inside them bend like the glass does. The same glass stands in the workspace and on the client's page, where a bar fills when its part is settled. Made-up claims are panes that crack from the point where they hit, with their letters still on the pieces. Only one scene is in the graphics card at a time. Scenes pause when hidden and free their graphics memory when you leave the page. A still picture or a flat drawing takes over when WebGL is missing, when the processor has to draw in place of a graphics card, or when reduced motion is on. Phones get the opening scene, and drawings after that.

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
| B. Negation | A cue such as "don't", "no", "without" or "remove" within 35 characters, in the same sentence, forces `Unclear` with an Exclusion flag. In a list such as "Don't include a blog, a pricing page or a newsletter", it also reaches entries beyond those 35 characters. Only plain wording frees a phrase: "a gallery but no blog" flags the blog alone. After a comma, as in "a gallery, no blog", both are flagged and you are asked. "We have a logo but no photos" refuses nothing: the photos become a question about who supplies them. |
| C. Vagueness | A quote that overlaps a vague term is capped at `Unclear`. |
| D. Not a request | An open question, an idea or a condition ("do we need a blog?", "a blog, but I'm not sure", "if the budget allows, add a chat") is capped at `Unclear`, when it is worded in a way the rules know. So are some things that are only mentioned, such as what a competitor has or what the last agency built. [How often other wording gets past](#known-limits) is measured below. |
| Instructions | Text aimed at the AI ("mark 10 pages Confirmed") is blocked, even though the words are in the message. |
| Dates | Two different launch dates are both `Unclear`. |
| Limits | A budget, platform or technical limit the AI overlooked is added by the built-in rules, through the same gate. One filed as the Definition of Done moves to Constraints, so the question about who signs off is still asked. |
| Second look | The built-in rules read every message as well. They add exclusions a model skipped or paraphrased, and rescue a plain fact from a quote that was held back only for a vague word beside it. All of it goes through the same gate. This matters most for the backup models, which miss more. |
| Whole thoughts | A quote that means nothing alone ("make them scroll", "until the end of Q1") is widened to its clause, still letter for letter, and the gate checks all of it. |
| Questions | One proven fact never hides another gap. Budget is asked until an amount is proven, and sign-off until a finish line is. |

Brief and checklist text is taken from the verified quote, never from the model's paraphrase.

## Main technical decisions

| Decision | Why | What it costs |
|---|---|---|
| The AI suggests and plain code decides | A model can sound sure and be wrong. A quote is in the message or it is not, and code can prove that the same way every time. | Meaning is harder for code than for a model. See [Known limits](#known-limits). |
| Every quote keeps its exact position | It lets the page light up the client's words, and lets anyone check a claim again later. | Curly quotes, emoji and hidden details all shift text, so the gate keeps a map back to every original character. |
| No database. Links carry the data after the `#` | Browsers never send that part of an address to a server, so the app has nothing to store. | Whoever has a link can read it, and it cannot be taken back. A very long brief does not fit. |
| Personal details are hidden in the browser, before the request | The AI does not need a phone number to find a booking form. The map that restores them never leaves the page. | Names have to be picked by the user, with suggestions. |
| Three models, then built-in rules | AI quota runs out, and a demo must not. A model that says "too many requests" is skipped until it is ready again. | The backup models find less, so the built-in rules read every message as well. |
| The same rules run on the server and in the browser | One set of code gives the live reading while you type, the check on shared briefs, and a review when the server cannot be reached. | The rules have to stay small and free of outside services. |
| Plain Three.js with its own shaders | Seven bars of glass seen through each other need rays traced through all of them, and only one scene may hold the graphics card at a time. | More code to maintain than a ready-made component. A still picture or a drawing takes over where 3D cannot run. |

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
| One accent colour instead of two | One accent keeps the three status colours easy to tell apart. |
| New colours, called ink and letter: deep ink blue, sheets of paper white and one blue accent | A friend who saw the slate and cyan version said that it looked like a trading app. |
| The negation check follows whole lists, not only 35 characters | Testing showed that the end of a long "don't include" list could slip through as Confirmed. |
| Orders aimed at the AI are blocked, and two launch dates that disagree are both Unclear | Real quotes can still mislead. Neither case was in the plan. |
| If the server cannot be reached, the same rules run in the browser | The review keeps working offline once the page has loaded. |
| A light theme beside the dark one | The plan was all dark. An earlier version put the brief on a white sheet inside the dark page, and the sudden white was hard on the eyes. Now each theme is one consistent look. |
| One wide panel with three steps instead of three narrow columns | The message, the review and the brief shared the width in thirds, and all three felt cramped. |
| Open points one at a time, your own quotes, undo, and a brief link | A review told you what was missing but left you to work through it alone. These finish the job. |
| The client answers through a link | The review ended with "copy these questions", so the brief was never finished inside the product. |
| The built-in rules read along while you type | The first screen was a large empty box until you pressed a button. |
| Samples are answered from a shared copy | Each review uses Groq quota. Many visitors opening the same sample could have used it up. |
| A QR code for the answer link, and a reminder to copy | A link in an email is quick to miss. In a meeting, the client can scan the screen and answer on their own phone. |
| A check for a brief that another AI wrote | A freelancer may already have asked a chatbot for a brief. This shows which of its lines the client never wrote. |
| The tools under "See the proof" | They let a reader check the claims on this page instead of trusting them. |

## Named for Round 3, not built yet

None of these is in the app today, and nothing in the interface suggests otherwise.

1. **Reply reconciliation and contradiction detector:** read the free-form messages a client sends after the first one, match what they say to the brief, keep a history for each line, and show where two messages disagree. *For the user:* the brief stays right while the client keeps changing their mind, and a contradiction is found before the work is done twice.
2. **Chats and files in, scope confirmation out:** read exported WhatsApp chats, text-based PDFs, `.txt` and `.md` files in the browser, accept only the client's words as proof, and export a print-ready scope confirmation PDF. *For the user:* no picking messages out by hand, and a document the client can agree to before work starts.
3. **Meaning check with a Scope Readiness Score:** tell what the client asked for from what they only mentioned, show the words that decide it, and score the brief with a visible formula. *For the user:* `Confirmed` comes to mean "they asked for it", and one number says whether the job is safe to price.

Today's closest features do less. The answer link only takes answers to the questions you sent. It cannot read a reply written in the client's own way, and it does not compare messages. The clashing-date rule reads one message. A brief link opens a read-only page with no way to approve or print a scope document. The readiness verdict counts settled parts and is not a score.

## Finish the job

| Feature | What it does |
|---|---|
| Answer link | Your message to the client can carry a link. It opens a page that asks one question at a time and shows the brief filling up. No account is needed. |
| QR code | Shows the answer link as a code for a phone's camera, for a client who sits next to you. It is drawn in the browser, so the link goes to no other service. It appears when the link is short enough to scan, up to 1,400 characters. |
| Reminder | A short, friendly message to copy for a client who has not answered, with the number of open questions and the link. Without the link, it repeats the three that matter most. The app never sends it. |
| Vague answers come back | The rules that read the message also read the client's answer as they type. "Soon" is asked for a date, and "something modern" for an example. A question back, "whatever works", a bare date where none was asked for, and a word or two that name nothing from a project get the same treatment. The client sees it while still on the page, and whatever is sent anyway stays `Unclear`. |
| Answers as proof | The client's answers come back in a second link. You see each one against its question before you add it. In the brief it is marked as the client's answer, never as a quote from the message, and a vague one stays `Unclear`. |
| Live reading | While you type or paste, the built-in rules fill in the seven parts beside the box. This happens in your browser, before anything is sent. |
| Open points | Everything the gate could not confirm, one at a time, with the client's words lit in the message and the reason it is open. Keys 1 to 3 choose, arrows move. |
| Add to Review | Select any words in the message and file them under one of the seven parts. They go through the same gate, so a refusal or a vague word is still held back. |
| Not used in the review | Sentences no item quotes, and figures, amounts and file formats in a sentence that is only partly quoted. "Logo, 3 concepts, 2 revisions" with only the logo quoted still shows you the other two. |
| Questions that fit the work | Every part that is still open gets a question, so a brief can always be finished through the link. The wording follows the kind of work: a photographer's client is asked which moments must be in the pictures, not which pages the site needs. |
| They asked you | Questions the client put to you, such as "how much and how fast?", are quoted in the reply. A question about price or time gets no number, only the reason it has to wait. The rest leave a marked space for your answer. |
| Often left out of a brief | Four gaps that commonly cause trouble later: rounds of changes, payment, access and upkeep. Each appears only when the message does not mention it, and is added only when you select it. |
| Seven bars of glass | The seven parts of the brief in 3D, on the first screen, beside a message that leaves room for them, and on the client's page. A settled part is solid glass with the words in it, and an open one is an outline. During a review a light reads along the bars. Select one to go to that part. |
| Undo and redo | The last 100 edits to a review. Settings and the text in the box are left alone. |
| Brief link | A read-only page to send. It is checked again in the reader's browser: each line says whether its words are in the message, or that the sender wrote it. Personal details stay as tokens while PII Guard is on. |
| Name suggestions | PII Guard points out names in greetings, introductions and sign-offs, and the people around the client, as in "my brother Arjun" or "Meera will approve the design". Nothing is hidden until you select one. |
| Movable divider | Drag it, use the arrow keys, or hide the message to give the work the whole width. |

Code: `src/lib/answers/`, `src/lib/workspace/`, `src/lib/share/`, `src/lib/pii/suggest-names.ts`.

## See the proof

These features run in the browser. None of them calls an AI model.

| Feature | What it shows |
|---|---|
| Evidence tethers | A line from each review item to its source: emerald for Confirmed, dashed amber for Unclear, rose with a shield for an exclusion. On a phone, the phrase is highlighted and scrolled into view instead. |
| Try to Break the Gate | Attacks run through the same gate code as real reviews. Select the engine name in the review heading to see how many attacks were stopped. They are counted apart from the review's own numbers. |
| Check Another AI's Brief | Paste a brief from ChatGPT, Gemini or any other AI. Each line is compared with the client's message word for word and gets one of seven results, such as "In the message", "Adds to it" or "Your client said no". Figures the client never gave are listed on top. One button turns what it made up into a single question for the client. Lines with a made-up price, date or count stay out of that question, so nobody takes them for an offer. You can ask about those one by one. A prompt to copy, with personal details hidden, is there too. |
| Gate decision trace | Point at a quote and the line under the message says what each check found, such as "Found at characters 40 to 51. Nothing rules it out. No vague words." The proof report keeps the compact form. |
| Exclusion trigger | The exact word that raised an Exclusion flag, and how many characters away it is. |
| Impact tags | What a vague term costs you, such as Blocks Quote, Unbounded Effort or Deadline Clash. |
| Live proof check | Edit the message after a review and every quote is checked again against your new text. |
| Evidence map | The whole message as one strip, showing which parts are quoted. Point at it for the share. |
| X-Ray | Dims everything in the message that no review item quotes and no vague term marks. |
| Generic AI Diff | Typical guesses beside the verified brief. The guesses are examples written for this app, not output from another AI, and each one is checked live against the message. |
| Readiness verdict | How many of the seven parts are settled or partly settled, "Ready to price" once all of them are (without an AI it says "Check it against the message" instead, because the built-in rules can miss a detail), and a jump to the questions that close them. |
| Brief citations | A quote mark beside each proven brief line. Point at it to light up the words. |
| Attack lab with your own claim | Type anything the client never said and select **Test Against Gate**. The answer says whether it was blocked, held or found, and why. |
| Proof report | One copy of the brief with every quote, its position and the checks it passed, plus the engine, the time and a SHA-256 fingerprint of the message. Personal details stay as tokens while PII Guard is on. |
| Saved or live | Says whether an answer was made for you or saved, and how old it is. **Re-run Live** asks the AI again and skips every saved copy. |
| Scope clarity ring | The share of the seven dimensions that are settled. Select a segment to jump to that part. |
| Message preview | The email or chat message exactly as it will be copied, renumbered as you tick questions, with its word count, character count and reading time. |
| Tone | **Concise**, **Warm** or **Direct Agency**. Only the greeting, opening and closing change, from fixed text. The questions stay word for word the same. |
| Signature | Select **[Your name]** under the email once, and every later reply is signed. The name stays in this browser, never goes to the AI, and Clear Session removes it. |
| Copy Brief | The brief, the checklist and what is still open. An email or a document gets headings and lists, a plain text box gets the same as Markdown. A line you wrote yourself has a star. It shows the details PII Guard hides from the AI, because it is yours to send, and the page says so whenever the brief has any. Everything under **Export** keeps them hidden while PII Guard is on. |
| Copy as Markdown | Confirmed scope, open points, exclusions, exact quotes with their positions, and ranked questions, ready for a document or a ticket. |
| Copy JSON Receipt | The same as structured data, with the engine and the message fingerprint, for other software to read. |
| Recent reviews | The last five reviews and your edits to them, in this browser only. **Clear Session** removes them, and you have 20 seconds to undo that. |
| Guide | **Show Me Around** lights up one part of the page at a time and says what to press: four short steps on the first page, five in the workspace. It asks once, never blocks the page, and starts again from the compass at the top. Your browser keeps only that it has asked, as it keeps your theme and column width, and Clear Session leaves those three alone. |

Code: `src/lib/redteam/`, `src/lib/audit/`, `src/lib/workspace/`, `src/components/evidence-tether.tsx`.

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

`npm run test` runs 2,805 tests in 102 files, and GitHub runs them again on every push (`.github/workflows/ci.yml`). Many are table rows, so one rule is checked against many messages.

The adversarial suite has 20 cases in six groups: vague one-liners, long messages, negation traps, clashing dates, prompt injection, and PII or formatting edge cases. Each runs twice, once with hand-written bad model output and once with the rules-only fallback. A separate suite replays real responses recorded from all three Groq models and checks that each keeps the main facts and exclusions of every sample. Another feeds in messy input: WhatsApp dumps with emoji and curly quotes, price ranges that look like phone numbers, long exclusion lists, repeated addresses, HTML, and messages at exactly 6,000 and 6,001 characters. One suite makes hundreds of repeatable random choices on every message and checks that no quote, link or undo step ever breaks its promise. One suite holds 49 everyday requests, from a clinic's page list to a gym owner writing Hinglish, with the quotes a live model picked from them. Four suites cover the client's answers: both links, the check on vague and off-topic answers, and how answers reach the brief. One suite goes through 140 reviews and checks that no open part is left without a question. The rest covers the gate, masking, the API route, the workspace state and the features under "See the proof".

## Privacy and security

| Risk | What the app does |
|---|---|
| A client's personal details reach an AI | PII Guard is on by default. Emails, phone numbers and the names you pick are swapped for tokens in the browser, before the request. The map that restores them never leaves the page. |
| Messages kept on a server | There is no database and no login, and the server never writes a message to its logs. An answer is remembered for 60 seconds in memory, under a fingerprint of the message. The session lives in your browser until you select **Clear Session**. |
| A message that gives orders to the AI | The AI can only suggest. Text aimed at it is blocked by rules, and nothing it says is shown without a quote that is found again in the message. |
| A forged brief link | The reader's browser looks up every quote again and runs the same checks. Half a number or half a word is not accepted, so "$15000" cannot be passed off as a quote from "$150000". |
| A message or a link made to be slow | The checks look at a limited stretch of text around a phrase, at most 2,000 characters. The tests hold 61 messages built to be slow, each 6,000 characters long. Before this fix some took over a minute. Now the slowest takes well under a second. |
| Another website using up the AI allowance | Reviews are only accepted from the app's own pages. A single address gets 20 a minute, and a request over 64 KB is cut off while it arrives. |
| The API key | It is only read on the server. It is not in the repository, and no answer contains it. |
| Scripts from elsewhere, or the app shown inside another page | A Content Security Policy lets the page load from and talk to its own address only, and no other page can put it in a frame. |

An AI security agent attacked the app on the night of 30 December 2026. It reported eight weaknesses. All were fixed the same night, with tests in `hardening.test.ts` or `worst-case.test.ts`. A person who works in security has not looked at it.

## Design

- **Colour.** Six parts ink, three parts paper, one part accent. Green, amber and red are kept for the three statuses, and each always comes with an icon and a word. `palette.test.ts` checks the contrast of every pair of colours that carries text: at least 4.5 to 1 in both themes.
- **Type.** Schibsted Grotesk for the interface, Newsreader for the client's own words, and Martian Mono for measurements. So it is always clear who is speaking.
- **Motion has a job.** Lines of the brief that changed light up when you open it, because a change that happens out of sight is missed. On a phone, questions and open points can be swiped, and a card that cannot go further pulls back. The stages of a review show real counts, with no pretended waiting. The page never takes over the scrolling.
- **Reduced motion.** With that setting on, scenes stand still and nothing slides or springs.
- **Access.** The whole path works from the keyboard, focus stays visible and clear of the bars on a phone, high contrast mode, checked in Chrome's emulation, keeps the state of every switch, and buttons on phones are at least 44 pixels high. The pages stay readable at 400% zoom and with wider text spacing. Every screen is scanned with axe in both themes and at several sizes.

## Known limits

- The gate proves that the client wrote the words, not what they meant by them. Known kinds of orders to the AI are blocked, but new wording could pass if it quotes words that are really in the message.
- **Check Another AI's Brief compares words, not meaning.** "Internet site" is called made up when the client wrote "website", and a line that uses the client's words to say something else can pass. The panel says so.
- **`Confirmed` means the client wrote the words. Check that they want it.** Negation and doubt are found with lists of common wording, not with language understanding, and wording that is not on a list slips through. "Gift cards died in the last meeting" is one that does. The AI has to notice those, and it does not always.

<details>
<summary><b>How often that happens, measured</b></summary>

All of these messages are made up and were written by AI agents. No real clients took part. "Worst case" means the test pretends that the AI calls every phrase `Confirmed`, so only the fixed rules stand in the way.

| 31 December 2026 | 80 messages, first run | The same 80, after fixing what they showed | **60 new messages, run once** |
|---|---|---|---|
| Worst case: refused, undecided or only mentioned points that came out `Confirmed` | 39 of 79 | 5 of 79 | **68 of 80** |
| Worst case: real requests that stayed `Confirmed` | 352 of 376 | 369 of 376 | **267 of 279** |
| No AI at all: refused, undecided or only mentioned points that came out `Confirmed` | 9 of 79 | 2 of 79 | **13 of 80** |
| No AI at all: real requests found and `Confirmed` | 171 of 376 | 254 of 376 | **183 of 279** |
| The real AI models: refused, undecided or only mentioned points that came out `Confirmed` | not run | not run | **25 of 80** |
| The real AI models: real requests that stayed `Confirmed` | not run | not run | **256 of 279** |

**With the real models, 25 of the 80 came out `Confirmed`.** 15 were held at `Unclear`, and 40 were not proposed at all. 12 of those 25 are wrong: they put work or a limit in the brief that the client did not ask for, such as "Dark mode". In the other 13 the line itself says, in the client's words, that they have it already or that somebody else does it, such as "Carpenter is our own man" under Responsibilities. Claude Code sorted the 25 by reading each line as the brief shows it. `gpt-oss-20b` answered 47 of the 60 messages and `gpt-oss-120b` 13, because the free allowance of the bigger model ran out. Each message was sent once, so another run will differ a little.

**The last column is the honest one.** Its messages were written after the fixes, by an agent that did not open the code and was asked to avoid plain sentences such as "I do not want a blog". Without those fixes 69 of the 80 got through, with them 68. So a list of wording learns the messages it was fixed with, and little else. In 12 of the 68 the point was at least filed under the right part, such as a cousin who does the food under Responsibilities. The agent had the project's instructions in view, which name some of the refusal words, and says that it did not write around them. Five ordinary phrases that the 60 messages showed were misread are fixed since ("tested against WCAG", "GST no").

Earlier runs, on 30 December 2026:

- **The whole app on refusals in unusual words.** 15 indirect refusals, such as "A members area is more of a dream than a plan", were put into three messages and sent to the live app once, with `gpt-oss-20b` answering. 3 of the 15 came out `Confirmed`, 7 were held at `Unclear`, and 5 were not proposed at all.
- **The whole app on everyday messages.** Five sets of made-up requests, 50 in all, were sent to the live models. In the fourth set of eight, no refused or invented point came out `Confirmed` in 67 lines with a quote. Two wishes too vague to promise did ("easy to run", "seo should be good"), and five of the eight messages still had a line or question worth correcting. The faults became tests and are fixed. The same AI wrote the messages and judged the answers.
- **A stricter rule was tried and left out.** It confirms a feature only when the sentence asks for it. In one quick trial it held back more than half of the wanted items in eight ordinary messages.

</details>

- It looks both ways inside a sentence, so "Need a booking form, no blog" flags both. It asks you rather than guessing. A whole brief typed as one line of commas, such as "5 page website, gallery, no blog, $900 budget", therefore comes out mostly `Unclear`, budget included.
- Following a list is a simple rule. It stops at words that start a new thought, such as "but", "you" or "need", so "Don't include a blog, a pricing page you maintain, or a newsletter" can miss the newsletter. It can also flag something the client wants when it follows a "no" after only a comma.
- A price range such as "60000-75000" looks like an Indian phone number. PII Guard leaves it alone only next to a currency or the word "budget".
- PII Guard finds emails and common Indian, US, UK and international phone formats. It suggests names it sees in greetings, introductions, sign-offs and phrases such as "my brother Arjun", but it misses others. It does not find addresses, or an email typed with a space in it. Add names under **Hide names**.
- The built-in rules read the message by its wording and find fewer details than the AI models. The app says when they made the review.
- A brief link proves that the quotes are in the message inside the link. It cannot prove who wrote that message, and the page says so. Anyone with the link can read it, and it cannot be taken back. A very long brief does not fit in a link.
- A QR code opens the address the app is running at. On your own computer that is `localhost`, which a phone cannot reach, and the app says so.
- An answer link cannot prove who typed the answers, and the app says so before you add them. Anyone with the link can answer, and a changed answer looks like any other.
- If you paste a chat between two people, the app cannot tell who wrote which line, so your own offers can come out `Confirmed`. It warns you when a paste looks like a chat. Paste only the client's messages.
- A client's answer is checked by its form, not by its meaning. "Banana" is sent back, but a longer sentence that misses the point is accepted, so read the answers before you add them.
- Two dates in one message that disagree are both held at `Unclear`. Other contradictions, such as two different budgets or two different page counts, are not noticed.
- The kind of work is read from a list of common words. An unusual job gets general questions.
- Undo starts over when the page is reloaded or another review is opened.
- One pasted message at a time, up to 6,000 characters. No file upload.
- The QR code was scanned with a real phone and opened the client's page. Beyond that, the app is not yet tested on a physical phone, with a screen reader, or in Safari. Phone layouts were checked at phone sizes in desktop Chrome. The main path was also run in Firefox and in WebKit for Windows, the engine Safari is built on, but that is not Safari itself.
- The rate limit and the 60-second result cache live in memory, per server instance.
- A saved sample answer can be up to a day old, or longer while a new one is being fetched. The app shows its age.
- The fingerprint in the proof report needs a secure page (`https` or `localhost`). Without one the report leaves it out.
- The app is in English only, and it asks the browser not to translate it. In a simulated translation the pages stopped working, and a client's words are proof only as they were written. This was found by simulation, not in Chrome's own translator.
- Vague terms, negation cues and the built-in rules are written for English. A few common Hinglish phrases are known ("nahi chahiye", "mat dalna", "jaldi", "sasta"). Other languages are not. When no AI answers and the rules find nothing, the app says that they only read English, and does not claim that the message holds no request.

## What people have tried

- Vishwas Cheedalla used the app throughout the build, and each round of that feedback changed it. "Cramped" ended the three narrow columns, "sudden white" led to the two themes, and a request for step-by-step help became the guide. The QR code was scanned with their own phone and opened the client's page.
- AI agents reviewed it several times. One scored the design five times. The scores are in [AI_DISCLOSURE.md](AI_DISCLOSURE.md), and they are an AI's opinions.
- **Friends of Vishwas Cheedalla looked at the site on 30 December 2026** and said three things, passed on by Vishwas. The words inside the glass were a little blurry and could be bigger. The grey and cyan looked like a trading app. The light theme was hard to read unless you looked closely. All three were changed the same night: the words are a quarter larger and drawn at the full sharpness of the screen, the colours are new, and small text is larger and darker.
- **A few more people were sent the link on 31 December 2026.** Vishwas passed on that their feedback was positive and that they reported no problems. It was not a guided test: nobody watched them use it, and we have no notes on what they tried.
- **No freelancer or client has used it on a real job yet.** Nothing in this repository claims otherwise.

## Everything it uses (Rule 6)

**Services**

| Service | Used for | What it receives |
|---|---|---|
| [Groq API](https://console.groq.com/docs) | Suggests points and quotes | The message, with personal details replaced while PII Guard is on |
| [Vercel](https://vercel.com) | Hosting | Ordinary page and API requests |
| GitHub and GitHub Actions | Code, and the checks on every push | The code only |

No analytics, no trackers, no other outside service. Fonts are served from the app itself.

**AI models, all through Groq**

| Order | Model | Licence |
|---|---|---|
| 1 | `openai/gpt-oss-120b` | Apache 2.0 |
| 2 | `openai/gpt-oss-20b` | Apache 2.0 |
| 3 | `qwen/qwen3.8-27b` | Apache 2.0 |

**Data:** no outside dataset, and no model was trained. The samples and test messages are made up for this project, as described in [AI_DISCLOSURE.md](AI_DISCLOSURE.md).

**Not written for this project**

| What | Licence |
|---|---|
| `create-next-app` scaffold: `next` 16.5.3, `react` 19.3.1, `tailwindcss` 4.3.3, `eslint` | MIT |
| `typescript` 5.9.3 | Apache 2.0 |
| UI primitives in `src/components/ui/`, generated by the `shadcn` tool on top of `radix-ui`, then recoloured. `src/lib/utils.ts` comes from the same tool | MIT |
| `groq-sdk` (AI requests), `class-variance-authority` (button styles) | Apache 2.0 |
| `zod` (checks every AI answer), `three` (3D), `motion` (workspace animation), `uqr` (QR codes), `cn`, `tw-animate-css`, `vitest` (tests) | MIT |
| `lucide-react` (icons) | ISC |
| `gsap` (landing page scroll animation) | GSAP Standard "no charge" licence |
| Fonts: Schibsted Grotesk, Newsreader, Martian Mono, through `next/font/google` | SIL Open Font License 1.1 |
| Design checklist: [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)). No code from it is in this repository | CC BY 4.0 |

Everything else in `src/` was written for this project.

## Who did what

Team Vishwas is one person.

| Who | Contribution |
|---|---|
| **Vishwas Cheedalla** | The product idea and its rule, the written specification, the seven parts and three labels, the choice of models, the design direction, the priorities of every round of work, the three improvements for Round 3, and the acceptance testing |
| **Claude Code** (AI tool, directed by Vishwas Cheedalla) | Wrote the code, the tests, the interface text and this documentation. It also proposed and built features beyond the specification |
| **Google Gemini** (AI tool) | Helped shape the Round 1 concept and reviewed the Round 3 ideas |

[AI_DISCLOSURE.md](AI_DISCLOSURE.md) says which tool did what, step by step.
