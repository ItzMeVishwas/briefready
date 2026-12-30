# CLAUDE.md — BriefReady (CodeOfDuty Round 2: The Build)

## 1. Product Law
Build **BriefReady — Project Brief Review** (Team Vishwas, solo entry by Vishwas Cheedalla).
Core law: **Extract. Verify. Never invent.**
- Paste ONE raw client request (chat/email) -> get side-by-side original text, 7-dimension review, editable Confirmed-only draft brief, deliverables checklist, and prioritized client questions.
- 7 fixed dimensions: `Deliverables/Pages`, `Features`, `Content & Assets`, `Timeline/Dates`, `Responsibilities`, `Constraints/Limits`, `Definition of Done`.
- 3 status labels ONLY: `Confirmed`, `Unclear`, `Missing`.
- Every `Confirmed` and `Unclear` item MUST cite an exact verbatim `source_quote` from the pasted text.
- Unverified AI claims NEVER reach `Confirmed` (blocked to `Missing`). Unresolved brief/checklist fields MUST read `"To be confirmed"`.
- Zero login screen, zero database, zero external integrations. Judges must use the full paste-to-copy workflow immediately with zero assistance.

## 2. Stack & Verification Rules
- Next.js 16 (App Router), React, TypeScript (strict), Tailwind CSS, shadcn/ui, Lucide icons, Zod, `groq-sdk`.
- Storage: Browser `localStorage` only + one-click `Clear Session`.
- Testing: Vitest (fixture-based unit/gate tests) + Playwright MCP (real browser E2E).
- ALWAYS query **Context7 MCP** before writing Next.js 16, Tailwind, Zod, or `groq-sdk` code.
- **Mandatory 2x Audit & Refine Rule:** For EVERY phase, follow: `Plan -> Build -> Audit & Refine Pass #1 -> Audit & Refine Pass #2 -> Verify`. Never finish a phase until `npm run typecheck`, `npm run test`, and `npm run build` pass cleanly.

## 3. Groq API & Failover Contract (`/api/review`)
- Stateless Route Handler, server-only `GROQ_API_KEY` (ZDR enabled on account), 6,000-char input cap, basic rate limiting, short-lived in-memory dedup (bypassable via `x-bypass-cache: 1`).
- 429-aware failover chain: `openai/gpt-oss-120b` -> `openai/gpt-oss-20b` -> `qwen/qwen3.8-27b` -> deterministic `rules-only` fallback.
- Structured Outputs (`stream: false` ALWAYS): every object sets `additionalProperties: false`, lists EVERY key in `required`, uses `.nullable()` (never `.optional()`), and instructs system prompt: *"Return `null` for any detail not explicitly stated; never guess."*
- Use `strict: true` for `gpt-oss-120b` and `gpt-oss-20b`; `strict: false` + Zod parse for `qwen/qwen3.8-27b`.
- Model-specific reasoning params (DO NOT MIX):
  - `openai/gpt-oss-120b` & `openai/gpt-oss-20b`: `reasoning_effort: "low"`, `include_reasoning: false`.
  - `qwen/qwen3.8-27b`: `reasoning_effort: "none"`, `reasoning_format: "hidden"`.
- Keep system prompt byte-for-byte identical across calls for Groq automatic prompt caching (8K TPM protection).

## 4. The 3 Named Improvements (Must Ship Working)
1. **Deterministic Quote-Span Verification Gate (`src/lib/gate/`):** Normalized exact substring matching returning real `[start, end]` offsets; unquoted claims blocked to `Missing`; ±35-char sentence-bounded negation guard (stops at `.`, `!`, `?`, `\n`; cues: `don't`, `do not`, `no`, `without`, `skip`, `exclude`, `not needed`, `avoid`, `never`) routes matches to `Unclear` with `Exclusion flag`; quotes overlapping flagged vague terms cap at `Unclear`.
2. **Bidirectional Provenance & Vagueness Risk Inspector (`src/components/`):** Clicking/hovering a review item highlights its exact source phrase inline (and clicking a span focuses its review item); every vague term displays a concise delivery-risk tooltip.
3. **Client-Side PII Guard & Follow-Up Composer (`src/lib/pii/` + `src/components/`):** `PII Guard: ON` by default masks emails, phones, and user-marked names locally (`[EMAIL_1]`, `[PHONE_1]`, `[NAME_1]`) before API calls via a reversible token-offset map; ranks questions (`P1 • Scope`, `P2 • Timeline`, `P3 • Polish`) with `Email | Chat` toggle, `Copy Questions`, and `Copy Brief`.

## 5. Design, Accessibility & Judge UX
- Two themes with one switch, dark by default. Palette "ink and letter" (asked for on 31 December 2026, 60-30-10; it replaces slate and cyan). Six parts desk, three parts sheets and letter, one part accent. Dark: desk `#0A1129`, cards `#131C3E`, hairlines `#283463`, recessed `#1B2650`, letter `#1C2547`, text `#FBF7EC` / `#DFE2EB` / `#B0BAD4`, accent `#96B7FF`, main button cream `#F7EFDB`. Light: desk `#E7EEFA`, cards `#FFFFFF`, letter `#FFFCF4`, text `#0A1433` / `#1D294E` / `#414D74`, accent and main button `#1D46C8`. `palette.test.ts` guards contrast, hue and that the 3D scenes use the same desk colour.
- WCAG AA (>=4.5:1): status badges ALWAYS combine **icon + word + color** + keyboard nav + ARIA labels (`Confirmed` emerald, `Unclear` amber, `Missing`/`To be confirmed` rose).
- 4 one-click sample pills above input: Case 1 (`"Build a modern website quickly"`), Case 2 (Salon WhatsApp), Case 3 (Coaching Email), Case 4 (Negation Demo).
- Review header Gate Telemetry pill: active engine, verified quotes count, blocked/negated count.
- Full human oversight: inline-editable brief, checklist, and questions; status overrides; `"Added by you"` tag on user edits; zero auto-send.

## 6. Build Order & Disclosure
- Order: **Phase 1: Core Engine TDD -> Phase 2: `/api/review` + Failover -> Phase 3: Split-Screen UI -> Phase 4: E2E Audit, WCAG AA & Vercel Deploy.**
- Maintain `AI_DISCLOSURE.md` (Rule 7) and boilerplate notes in `README.md` (Rule 6).
