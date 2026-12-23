# ADR-0011: Documents are kept in the browser they were opened in
Hub: [docs/README.md](../README.md)

- **Status:** Proposed
- **Date:** 2026-12-23
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

0.x kept nothing. Whoever closed the tab, or whose browser ran out of memory, began again. Every other editor answers this with a copy on a server, and [ADR-0004](0004-a-document-never-leaves-the-browser.md) rules that out.

A browser can keep files of its own (IndexedDB). What it keeps is there for everybody who uses that browser, whoever is signed in, and the browser may throw it away when the disk is full.

## Decision

- **The open document is kept in IndexedDB while it is worked on**, and is opened again as it was left. It is on to begin with, and one tick turns it off.
- **A document with a protected file in it is never kept.** What is worked with is the unlocked file, and keeping that would undo the password.
- **What is marked for redaction is kept whole**, so that the mark can be taken back. The page about cookies and storage says so, and tells whoever shares a computer to turn this off.
- **There is a limit** of 100 MB for a document and 300 MB for all of them. The one left alone for longest makes room, and never one with changes that are in no file.
- **Nothing of it is sent, counted or tied to an account.**
- When a document cannot be kept, that is said, and the question before a tab is closed comes back.

## Consequences

**Positive**

- Closing the tab loses nothing, and a document can be gone on with the next day.

**Negative / trade-offs**

- A document stays on a shared computer until somebody removes it. A change of the snapshot has to be able to read an older one.
- It is no backup. A browser can delete it.

## Alternatives considered

- **Ask first.** It lost because the work is lost before anybody knows that they want this, and a question before the first page is in the way. The list says what is kept, where, and how to stop it.
- **Keep the changes and ask for the file again.** Smaller, and nothing of the document would stay. It lost because the file has often moved or changed, and changes do not fit another one.
- **Encrypt what is kept.** The key would lie in the same browser.

## How it shows up in the code

- `apps/client/src/modules/library`: `domain/limits.ts` for what is kept and what makes room, `application/keeping.ts` for when.
- `apps/client/src/modules/library/application/restoring.test.ts` holds that a document that is opened again gives the same file to the last byte.
- `apps/site/src/legal.test.ts` holds that the page about storage names it.
