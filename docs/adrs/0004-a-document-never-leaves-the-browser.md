# ADR-0004: A document never leaves the browser
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

People open contracts, payslips and medical letters here, and the home page tells them that nothing is uploaded. This was the first rule of 0.x, kept by care alone: nothing in the code or on the server would have stopped a mistake.

## Decision

No byte, word, form answer or picture of a PDF is sent anywhere, for any reason. The server is told the file's name, its number of pages and its size when it is downloaded by somebody signed in, and nothing else.

It is held in four places:

- **The contract.** `zRecordDownload` has three fields and refuses any other. A test names them.
- **The browser.** The content security policy lets the editor connect to its own origin only, so a library that calls home is refused.
- **The tests.** The recorder of exports fails on a request to another host. The QA suite edits a PDF that holds a marker, and fails if any request carries it.
- **What is served.** Fonts, the pdf.js worker, and the engine and languages of text recognition come from our own host.

What a browser keeps for its owner (signatures, recent files) stays in that browser, and the page about cookies says so.

## Consequences

**Positive**

- The promise can be checked by anybody with the developer tools open.

**Negative / trade-offs**

- Large documents are limited by the browser's memory, and heavy work such as text recognition runs on the visitor's machine.
- When an export goes wrong for somebody, we see nothing. They have to tell us.

## Alternatives considered

- **Offer heavy work on a server, for those who agree.** It lost because the promise is worth more unqualified.

## How it shows up in the code

- `packages/contracts/src/downloads.ts`, and in `contracts.test.ts` "is a name, a number of pages and a size, and nothing else at all".
- `scripts/parity/exports.mjs`: a request to another host fails the scenario.
- The policy is in nginx's file for the site, under `deploy/nginx/`.
