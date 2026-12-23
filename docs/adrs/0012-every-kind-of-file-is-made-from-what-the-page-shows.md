# ADR-0012: Every kind of file is made from what the page shows, and none from the original
Hub: [docs/README.md](../README.md)

- **Status:** Proposed
- **Date:** 2026-12-23
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

The editor writes more than PDFs now: pictures, text, Markdown and tables, and it compares documents and recognises what is in a scan. A PDF holds more than it shows. The words under a redaction, a white-out or a changed line are in the original, and so are the words in bookmarks, details, attachments, comments, the names of fields and copies of all of these that nothing points at any more.

One feature that reads the original by a way of its own is enough to bring a redacted word back.

## Decision

- **Pictures are drawn from the PDF that the exporter wrote**, and never from the original.
- **Files of words are made from the words the editor shows**: the page's own less what is hidden, then what each element and each context tells. What is not certain to be free of a redaction is left out.
- **A file with a page that was made a picture gets nothing of the original's own words about itself**: no bookmarks, details, attachments, comments or field names. What somebody typed here is theirs and stays.
- **What is taken away is taken out of the file**, not only unlinked, because pdf-lib writes every object it has.
- **Every page is in a file once.** pdf-lib's own way of copying a page brings along whatever its links lead to, and so whole pages that nobody sees, with all that was taken off the ones that are seen.
- **Each feature that writes something has a test that puts a marker under a redaction** and looks for it in every byte.
- What only hides, and does not remove, is said to be so where it is done: cropping, a white-out, a changed line. When something in the document was redacted, the download says which pages are cropped.

## Consequences

**Positive**

- A new kind of file cannot leak what the PDF does not, as long as it is made this way.

**Negative / trade-offs**

- A redacted file loses its bookmarks, details and fields. Text files leave out more than they would have to.
- Films and three-dimensional pictures on pages without a redaction are part of what such a page shows, and stay in a redacted file as they are.
- Recognised words are not certain to be where the box says, so a whole word goes where a letter would do.

## Alternatives considered

- **Take the marked words out of the original's content streams.** The rest of the page would stay text. It lost because fonts, forms and copies of the same words elsewhere make it easy to miss one, and nobody would know.

## How it shows up in the code

- `apps/client/src/modules/convert/application/readPage.ts` and its test, which names the kinds of element that tell no words.
- `apps/client/src/modules/convert/infrastructure/drawPages.ts`, `apps/client/src/modules/export/infrastructure/scrub.ts`, `apps/client/src/modules/redaction/infrastructure/tellCropped.ts`.
- `apps/client/src/test/pdfs.ts`: `contains` and `everything`, which look for a marker in every stream of a file.
