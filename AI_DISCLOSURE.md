# AI disclosure (Rule 7)

## AI inside the product

BriefReady sends the message to a model on Groq: `openai/gpt-oss-120b`, then `openai/gpt-oss-20b`, then `qwen/qwen3.8-27b` if the earlier ones are unavailable. With PII Guard on, detected emails, phone numbers and any names you list are replaced before sending.

The model only suggests points and quotes. It does not decide what is Confirmed and does not write the brief or the questions. Those come from fixed rules in `src/lib/gate/`, `src/lib/scanner/` and `src/lib/composer/`. The app never sends anything to a client.

## AI used to build it

### Round 1: concept and blueprint

- **Tool:** Google Gemini.
- **Used for:** refining the problem statement, reviewing the architecture and structuring the pitch deck.
- **Decided by Vishwas Cheedalla:** all final decisions and edits.

### Round 2: the build

- **Tool:** Claude Code (Claude Opus 5.6), with Context7 for library documentation and Playwright for browser checks.
- **Directed by Vishwas Cheedalla:** the product idea and rules, the seven dimensions, the three core features, the model chain, the palette, the layout, the sample messages and the acceptance tests. These were given as a written specification.
- **Interface upgrade, also specified by Vishwas Cheedalla:** the glass visual system, evidence tethers, scan animation and review stages, the PII scramble, "Try to Break the Gate", X-Ray, "See What Generic AI Would Invent", the message preview, the clarity ring and the command palette.
- **Produced by Claude Code from that specification:** the application code, tests, interface copy and this documentation.
- **Added by Claude Code beyond the specification:** blocking of text aimed at the AI, the clashing-date rule, exclusion headings over bullet lists, building the brief from quotes only, the in-browser fallback, the live proof check, the evidence map, the character readout and the way to bring back edits that a new review replaced.
- **Landing page and redesign:** Vishwas Cheedalla specified the landing page, its sections, the `/workspace` route, the single accent colour, the libraries and the audit steps, and asked Claude Code to make the design decisions. Claude Code designed and wrote the 3D gate scene, the live gate, the readiness verdict, the brief citations and the page copy. "See What Generic AI Would Invent" is now labelled "Generic AI Diff".
- **Also used in this step:** the Impeccable and unslop design review skills, GSAP's official skills, and a separate Claude review agent that critiqued the result.

- **Final audit:** Vishwas Cheedalla wrote the audit checklist and asked for the gate decision trace, the exclusion trigger, the impact tags, the self-test steps and Undo Remove. Claude Code tested the running app against it, fixed what failed and wrote the tests.

- **Round 2 polish:** Vishwas Cheedalla asked for a research memo and an upgrade within set limits. Claude Code chose and built the paper and glass design, the hero that visitors can scrub and throw claims at, the proof report, the saved or live label with Re-run Live, the shared sample answers, and the second look by the built-in rules. A separate Claude review agent scored the result five times: 30/40 for design and 15/20 technical, then 31 and 16, 32 and 16, 34 and 17, and last 34 and 18. The first four scores came before the fixes that followed them. The reviewer is an AI, and these are its opinions. It also wrote the first set of 15 hard phrases mentioned in the README.

- **Overnight work, 29 to 30 December 2026:** Vishwas Cheedalla wrote the list of features and limits. Claude Code worked through it alone and built the phrases you can point at in the 3D scene, the proof trace, the claim field in the attack lab, the message tones, the Markdown and JSON copies, the list of recent reviews and the messy-input tests.

- **Second polish, 30 December 2026:** Vishwas Cheedalla asked for a full test, a stronger first view, a transition between the landing page and the workspace, and a cleaner workspace. Claude Code tested the app, chose the design and built it: the glass that wipes one page into the other, the single top bar, the frameless review, the empty brief on the first screen and the full-width 3D scene.

- **Revamp, 30 December 2026:** Vishwas Cheedalla asked for a light and a dark theme, an end to the white panel and to the cramped three columns, and stronger features throughout. Claude Code researched comparable tools, chose the design and the feature list, and built them: the two themes, the wide panel with steps, the open points, words added by hand, undo, name suggestions, the brief link and its check, the landing page tour and the tamper demo. The screenshots in the tour replay one real answer from `openai/gpt-oss-120b`.

- **Judging round, 30 December 2026:** Vishwas Cheedalla asked for a strict review from a judge's point of view, online research into what people need, and fixes without waiting for approval. Claude Code wrote 43 made-up client messages, sent them to the live models, judged the answers itself, and rewrote the parts of the gate and the question writer that failed. It also chose and built "They asked you", "Often left out of a brief", the scope stack and the automatic checks on GitHub. No real users were asked.

- **Final Round 2 upgrade, 30 December 2026:** Vishwas Cheedalla asked for three major upgrades, better 3D and a simpler product, and left the choices to Claude Code. Google Gemini reviewed the Round 3 ideas, and Vishwas Cheedalla passed its review on. Claude Code chose and built the link that lets a client answer one question at a time, the check that sends vague answers back, the live reading beside the message box, the new glass scene with its shaders, and the landing page scene where the answers fill the brief.

- **Premium pass, 30 December 2026:** Vishwas Cheedalla asked for a strict review from a judge's point of view, fixes for whatever could cost marks, and a larger, more premium design. Claude Code reviewed the live site, read what hackathon judges say they look for, and chose and built the changes: the scene with seven bars of glass, the bar at the top of the page, the section on what the check gets wrong, the question beside every open part, the new layout of the shared brief, and faster loading on phones.

- **Fixes after a second strict review, 30 December 2026:** Vishwas Cheedalla asked for another harsh review and for everything it found to be fixed. Claude Code found the faults by using the app with messages of its own, wrote the tests first, and built the check on off-topic answers, a question for every open part, questions worded for the kind of work, the list of unused details, the note for a message with no request in it, and buttons that work before the page has finished loading.

- **Visual upgrade, 30 December 2026:** Vishwas Cheedalla asked for the interface, the 3D and the scroll animations to be taken much further, and for more features. Claude Code chose the design and built it: one glass scene from the headline to the client's answers, the guesses that break on it, the deck of screenshots, the plate that shows the check at work, the same glass in the workspace and on the client's page, the QR code and the reminder. It checked the result with automated browser tests and by looking at screenshots.

- **Guide and clean-up, night of 30 December 2026:** Vishwas Cheedalla asked for one more strict review against the official problem statement, a step-by-step guide that asks first, and fixes for everything found, and left the choices to Claude Code. Claude Code wrote more made-up messages, fixed how lists of changes, delivery dates, conditions and things the client does not have are read, checked those fixes with 28,107 generated sentences, designed and built the guide on both pages, made the 3D scene start on phones when the reader gets to it, and added the README sections on decisions, services and contributions.

- **Overnight work, 31 December 2026:** Friends of Vishwas Cheedalla had looked at the site. Vishwas passed on what they said (blurry words in the glass, colours like a trading app, a light theme that was hard to read), named motion ideas to look into, asked for a palette in the proportion 60-30-10, for security and bug tests and for a better README, and left the choices to Claude Code for the night. Claude Code chose and built the larger and sharper words in the glass, the ink and letter palette, the motion and the sheets of the landing page. Separate Claude agents attacked the app, reviewed the code, wrote client messages the engine had never seen, and looked at the site as first-time visitors. Claude Code fixed what they found and wrote the tests. Another one then visited the site on a phone and in the light theme and reported ten more findings, which were fixed the same way. A third used it on a tablet and without a mouse, and a second code review looked at that night's own changes and found twelve faults, some of them new. The faults from the review were all fixed. A few of the visitor's points were left as they are. The fixes made from the first 80 messages hardly helped with 60 new ones, and the README gives both numbers. No outside person took part that night.

- **Daytime work, 31 December 2026:** Vishwas Cheedalla asked for better 3D in the light theme, more 3D and motion, and a major feature that sets the product apart, and left the choices to Claude Code. Claude Code rebuilt the light glass, made the 3D block something you can take hold of and turn, and chose and built "Check Another AI's Brief". That check calls no AI model: it compares words. In the afternoon Vishwas asked for one more round on the 3D with no new features, and for two harsh reviews before submitting. Last, Vishwas asked for one more review of the features, the interface and the code, and left it to Claude Code whether Copy Brief should show the details PII Guard hides. Claude Code did that work too. It kept them in Copy Brief and made the page say so.

- **Last checks, 31 December 2026:** Vishwas Cheedalla asked for one more full check with the skills that fit. Claude Code read public checklists for web quality, web performance and exploratory testing (Addy Osmani, Cloudflare, Vercel), ran the whole path in the engines of Chrome, Firefox and Safari, reviewed the day's code, and fixed what it found.

## Example content

The guesses in "Generic AI Diff", the example briefs in "Check Another AI's Brief" and the attacks in "Try to Break the Gate" were written by Claude Code as examples. They are not output from another AI product, and the app says so on screen for the guesses and the briefs.

## Test data

The four samples, all adversarial messages and the sample client's answers on the landing page are made up. `src/lib/__tests__/fixtures/adversarial.ts` holds hand-written bad model output. `src/lib/__tests__/fixtures/recorded-groq.json` holds real responses to the four samples, recorded on 29 December 2026. `src/lib/__tests__/fixtures/real-messages.json` holds 49 made-up requests, written by Claude Code, with the quotes the live models picked from them on 30 December 2026.
