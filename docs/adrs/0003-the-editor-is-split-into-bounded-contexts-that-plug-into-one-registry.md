# ADR-0003: The editor is split into bounded contexts that plug into one registry
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

The product is in the browser: 9,000 lines that read, change and write PDFs. 0.x already has a folder for each feature and `registerFeature` for its elements and tools, which is the right idea and stops half way. Panels are mounted by hand in `App.tsx`, the document's store imports the forms and the text editor, the exporter imports the registry, and a second export plugin for the same step silently replaces the first.

## Decision

`apps/client/src/modules/<context>/` has the API's four layers and these contexts: `document`, `pages`, `text`, `markup`, `forms`, `redaction`, `search`, `decorations`, `export`, `account`, `workspace`.

- **`domain` is pure**: no React, no pdf.js, no pdf-lib, no DOM. `infrastructure` is where the PDF libraries are.
- **A context adds itself through the registry** and is imported by no central file. It hands over one `Contribution`: elements, sessions, tools, panels, commands, page layers, what stays mounted (dialogs, cards), exporters and export steps.
- **Export steps have an order**, each with a name and a place in it. Two steps with one name are an error when the editor starts.
- An element belongs to its context, and joins the union of elements by declaration merging there.

## Consequences

**Positive**

- A new feature is a new folder. The features planned after 1.0.0 (stamps, OCR, comparing, comments) need no change to the exporter or to the shell.
- What may depend on what is a list in a test.
- Page arithmetic, text layout and redaction are tested without a browser.

**Negative / trade-offs**

- What a screen holds is read from registrations and not from one file. The registry's own test prints the list.

## Alternatives considered

- **One package for the PDF engine** (`packages/engine`). It would keep React out by force. It lost for now because nothing but the editor would use it, and the boundaries test does the same. It is a small step from here if something else needs it.

## How it shows up in the code

- `apps/client/src/modules/boundaries.test.ts`: `ALLOWED_EDGES`, and what `domain` may import.
- `apps/client/src/modules/workspace/application/contracts.ts` (`Contribution`) and `registry.ts`.
- `apps/client/src/modules/all.ts`: the one list of contexts, and `all.test.ts`: what they add up to.
