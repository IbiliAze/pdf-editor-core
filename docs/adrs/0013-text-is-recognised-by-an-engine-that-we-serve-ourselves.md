# ADR-0013: Text in a scan is recognised in the browser, by an engine that we serve ourselves
Hub: [docs/README.md](../README.md)

- **Status:** Proposed
- **Date:** 2026-12-23
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

A scan is a picture, so Find and Redact have nothing to look for in it. Most services send such a file to a server to have it read. [ADR-0004](0004-a-document-never-leaves-the-browser.md) rules that out.

Tesseract runs in a browser as WebAssembly. The library around it, tesseract.js, loads the engine and its languages from a public CDN unless it is told otherwise, and falls back to it. That request would tell somebody else that a person is reading a document here, and our content security policy refuses it.

## Decision

- **The engine and eight languages come from our own site.** A script copies them out of npm packages that the lockfile pins, takes the CDN's addresses out of the worker, and stops the build when another host is still named in it.
- **Nothing is loaded before somebody asks for it.** The dialog says how much that will be.
- **The engine is used through a port, and with a small client of our own.** The library waits for ever for a file that does not come, and cannot be ended while it starts.
- **What was read is part of the document**, kept in this browser with it.
- **It is said to be uncertain wherever it matters:** before it starts, page by page afterwards, and in both finders. In recognised text a card number or an IBAN is found by how it is printed, even when its check digits are wrong, because one of them may be misread.
- **A redaction in recognised text takes the whole word.**

## Consequences

**Positive**

- A scan can be searched and redacted, and no page of it is sent anywhere.

**Negative / trade-offs**

- The image grows by 19 MB, and somebody's first run loads about 5 MB.
- It takes seconds for each page on the visitor's own machine.
- A word that was missed or misread is not found. Somebody who redacts a scan still has to look through it.
- An update of the engine changes the name of its folder, and has to be tried on a scan by hand.

## Alternatives considered

- **The CDN, with an exception in the policy.** It lost because the policy is what makes the promise worth something.
- **The text recognition that some browsers have.** It lost because most do not have it.
- **More languages.** Each adds one to three megabytes to the image. These eight can be extended in the script.

## How it shows up in the code

- `apps/client/scripts/ocr-files.mjs`, `apps/client/src/modules/recognition/domain/engineFiles.ts` and its test.
- `apps/client/src/modules/recognition/infrastructure/engine.ts` behind the port in `domain/engine.ts`.
- `apps/client/src/modules/recognition/domain/measure.ts`, `apps/client/src/modules/text/domain/unseen.ts`: where a word is covered.
- `apps/client/src/modules/search/presentation/AboutScans.tsx`, `apps/client/src/modules/search/domain/cards.ts`.
- `deploy/nginx/pdf-editor.conf`: the year's cache for `/app/ocr/<hash>/`.
