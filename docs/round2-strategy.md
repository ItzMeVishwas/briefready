# Round 2: research and two-day strategy

Written 29 December 2026 on `feat/round2-polish-sprint`. It covers what holds the app at 27/40, what to build, and what to leave out.

## 1. What holds us at 27/40

Taken from the production build at 1440 × 900 and 390 × 844.

| Finding | Evidence | Fix |
|---|---|---|
| **One material, everywhere.** Every surface is navy with a hairline. Nothing on the page is bright, so nothing reads as the result. | Hero, all five landing sections and all three workspace columns share the same two values. | Give the output its own material (section 2). |
| **The message is shown twice.** After a review the text box and the Original pane hold the same words, one above the other. | About 135 px of the first screen repeats the pane under it. | Fold the box to one line once there is a review. |
| **Numbers compete with the verdict.** | One salon review shows about 30 figures before any click: gate counts, "2 of 7", four finished pipeline steps, 146 / 6,000, four filter counts, a match range on every row and again on every brief line. | Show each number once, when it is asked for. |
| **Too many boxes.** Quotes, badges, filters, steps and buttons all have outlines, so nothing stands out. | Nine outlined shapes in the first 300 px of the review column. | Quotes use the same underline as the message. "To be confirmed" loses its box. |
| **The 3D gate is a film, not an object.** It plays once. The glass is close to a wireframe, and the finished brief floats in empty space. | Only control: Pause / Replay. | Let the visitor scrub it, light it, and throw things at it. |
| **The best proof is buried.** The live gate is about 2,500 px down the page. | | Put it in the hero. |

## 2. Creative direction: one theme, two materials

> **Replaced on 30 December 2026.** The app now has a dark and a light theme, and no white sheet inside the dark one. See [round2-revamp.md](round2-revamp.md).

**No light theme.** A second theme doubles every contrast, breakpoint and 3D check two days before the deadline, and a switch in a header earns no rubric points.

Instead, light gets a meaning:

- **Obsidian** is where claims are checked. Dark, quiet, unproven.
- **Paper** is what you can send. Cool white, ink text, used only for the verified brief and the message to the client.

In the hero, the client's words cross the glass and turn to ink on a lit sheet, letter by letter. In the workspace, the third column is that same sheet. In the comparison further down the page, BriefReady's side is paper and the guesses are not. The page gains real contrast, and a first-time visitor can see where the result is without reading a label.

Unchanged: sky `#38BDF8` is the only accent. Emerald, amber and rose stay semantic. On paper all four use darker values that pass 6:1.

## 3. What to build in Wave 1

Ordered by rubric value.

| # | Change | Rubric line |
|---|---|---|
| 1 | **Gate fixes for the backup model.** "simple landing page" gives "landing page" Confirmed and "simple" Unclear. "Don't include a blog or newsletter" flags both, whichever model answers. | Reliability 25, core flow 30 |
| 2 | **Quota-safe samples.** The four samples get their own `GET` address, so Vercel's CDN can share one real answer between all visitors. The screen says when a result is a saved one and offers **Re-run live**. Pasted text never takes this path. | Core flow 30, reliability 25 |
| 3 | **Throw a claim at the gate.** In the hero, type a claim and the real gate code decides whether it lands on the sheet or shatters on the glass. | Usability 10, technical depth 25 |
| 4 | **Scrub the gate.** A slider with three stops: Message, Gate, Brief. Works by keyboard. | Technical depth 25 |
| 5 | **Proof report.** Copies the brief with each quote, its position, the checks it passed and a SHA-256 fingerprint of the message, as Markdown for Notion, Linear or GitHub. | Progress 20, technical depth 25 |
| 6 | **Workspace declutter.** Section 1, rows 2 to 4. | Usability 10 |

### How fix 1 keeps "never invent"

The gate itself does not change and still only lowers a claim. The change is in `buildReview`, which already looks for limits the model overlooked and sends them through the same gate. It will now also look in two narrow places:

- **Inside a quote that was capped only because of a vague word.** The built-in rules must recognise the concrete part by themselves, the model must have called it Confirmed, and every other word must be vague or filler. "simple landing page" qualifies. "a few pages" and "simple bespoke landing page" do not, and stay Unclear.
- **Excluded things.** These can only ever become Unclear with an Exclusion flag, so the worst case is one extra question for the client.

### Why the CDN and not `use cache: remote`

Both survive cold starts. Next's documentation lists an infrastructure cost for the remote directive. A `GET` response with `s-maxage` uses the CDN we already have. A backup model's answer is kept for minutes, not a day, and a rules-only answer is never kept. This can only be fully proven on a Vercel deployment, so it is on the Wave 2 list.

## 4. Cut, on purpose

- **Light theme switch.** Section 2. Built later, see [round2-revamp.md](round2-revamp.md).
- **Risk heatmap or any score.** The evidence map already shows this, and a score is a Round 3 promise.
- **WebGL behind the working panes.** It sits at 9% opacity behind solid panels. It stays on the empty workspace, where it can be seen, and unloads when a review starts.
- **Full glass transmission.** It needs a second render pass each frame and is poor on phones. The refraction is done in the text and glass shaders instead.
- **Recorded answers for samples.** Faster and safer, but it would not be live AI.
- **All three Round 3 features.** Not built, stubbed or hinted at.

## 5. Two-day split

**Wave 1, now:** everything in section 3, two audit passes, documentation.

**Wave 2, 31 December:** real phone, two or three people who have never seen the app, a preview deployment to prove the shared cache, `npm run smoke` after the Groq quota resets, then merge, deploy, PDF and submit.
