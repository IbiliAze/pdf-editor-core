# ADR-0009: Every design value is written once, and marks on a page have no dark scheme
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

0.x has one stylesheet with some ninety colours written where they are used, in light only. Four of its text colours are too faint to pass WCAG AA. The owner asked for the family's look with this product's own colours, a dark scheme, and light as the one it opens in.

## Decision

- **`packages/tokens` has every value once**, as plain values. No stylesheet writes a colour.
- **The light scheme is 0.x's greys and its amber**, with the faint ones moved darker in the same hue. The dark scheme is made from the same hues.
- **Amber is the one main action of a view.** Amber as text is a darker one, `#92400E`, and so is the ring around what the keyboard is on.
- **Blue, `accent`, is for things chosen or found inside a document**, as in 0.x.
- **What the editor draws over a page (`CANVAS`) has one value and no scheme**, because the page under it is somebody's document and stays white in the dark.
- **A colour that is put into the document is not a token.** It belongs to the tool that puts it there, and never changes with the theme.
- Corners are Apple's continuous ones, `superellipse(1.4)` with radii grown by 1.25, where the browser draws them. The shape is given nowhere else.
- Blur is for the top bar, menus and dialogs. The sidebar and the panel beside the document are tinted only, because a blur next to a large canvas is drawn again with every scroll.

## Consequences

**Positive**

- Changing a colour is changing one line, and a test says whether it can still be read.

**Negative / trade-offs**

- Marks on a page were chosen for white paper. On a dark scan the amber outline still shows, and the blue ones less so.

## Alternatives considered

- **Invert pages in the dark.** Easier on the eyes at night. It lost because somebody placing a white box or matching a colour has to see the page as it is.

## How it shows up in the code

- `packages/tokens/src/index.ts`, and `tokens.test.ts`, which measures every pair of text and surface.
