# The revamp of 30 December 2026

Asked for: no sudden white in the dark theme, a light theme to switch to, more room than three narrow columns, and better features. This replaces section 2 of [round2-strategy.md](round2-strategy.md).

## What similar tools do, and what we took

| Seen in | Pattern | Here |
|---|---|---|
| [&AI](https://help.tryandai.com/en/articles/14599663-viewing-and-editing-a-patent-document), [Acrobat](https://helpx.adobe.com/sg/acrobat/desktop/explore-pdf-spaces/view-citations.html) | The source stays open beside the work, and a citation jumps to its exact words | The message keeps its own side. Every brief line carries its position |
| [Atlas](https://www.atlasworkspace.ai/docs/how-to/use-tabs-and-split-view) | Tabs with a split view the user can resize | Review, Brief and Reply are steps in one wide panel, with a movable divider |
| [Next.js guide](https://nextjs.org/docs/app/guides/preventing-flash-before-hydration) | Set the theme before the first paint | A small script in the head, so there is no flash |

## Decisions

- **Two themes, one look each.** Every colour is a token with a value per theme. All text pairs were measured at 4.5:1 or more in both.
- **The 3D gate repaints, it is not rebuilt.** Both themes share one WebGL context. Its glass bends what is really behind it.
- **Open points come one at a time.** The first choice is the one that promises least.
- **Words picked by hand are judged like any other quote.** They carry "Added by you", and they can still end up Unclear.
- **The brief link holds the brief.** There is no database, so there is nothing to store or leak. The reader's browser trusts nothing the link says about itself.

## Left alone on purpose

- **The gate's principle.** It still only lowers a claim. Later the same day its wording lists were widened, after everyday test messages showed what they missed. The remaining gaps are in the README.
- **The three Round 3 improvements.** Nothing here reads files, compares replies, scores a brief or exports a PDF.
