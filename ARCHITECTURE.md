# Architecture
Hub: [docs/README.md](docs/README.md)

Eight Mile PDF edits PDFs in the browser. The server keeps accounts and a list of what each downloaded, and never sees a document. This page is the map: what the parts are, what may depend on what, and what holds the shape. Why each part is as it is stands in the [records](docs/adrs/README.md).

It grows with [the rebuild](docs/plans/PLAN-megalife-structure-STATUS.md). The API, the editor and the site are here.

## The repository

| Path | What it is |
|---|---|
| `apps/api` | NestJS 12 on Fastify 5, Postgres 17 through Drizzle: accounts, sessions, downloads, the list of leads |
| `apps/client` | The editor: Next 16 and React 19, under `/app`. pdf.js reads and draws, pdf-lib writes, both in the browser |
| `apps/site` | The public pages: Next 16 and React 19, at `/`. Built once, with plain CSS Modules |
| `packages/contracts` | A zod schema for every request and answer, the route table `ROUTES`, the reasons for refusing, the limits, and words and links that more than one part needs. It imports nothing but zod |
| `packages/tokens` | Every colour, radius, size and duration, once |
| `configs` | `.env.example`. `configs/.env` is git-ignored |
| `scripts` | The documents' check, and the recorders that compare the rebuilt parts with 0.x |

The apps read the packages' build when they run and their source in tests. After a change in `packages/`: `pnpm packages:build`.

## Inside the API

`apps/api/src` has five parts:

| Folder | What it is |
|---|---|
| `config` | The environment, checked once as the API starts |
| `db` | The schema, one file for each context; the migrations and what runs them; the unit of work; the move of the accounts from 0.x |
| `shared` | The kernel: what the contexts meet through. It names none of them |
| `modules` | The four contexts |
| `cli` | Commands for whoever runs the server: the list of leads, new accounts, the account import |

Each context has up to four layers, and imports go inwards only:

- `presentation`: controllers, guards, and the mappers that turn a row into an answer
- `application`: one class for each use case, and the ports it needs
- `domain`: rules and types, with no Nest and no database in them
- `infrastructure`: what implements the ports: repositories, the password hasher, the timers

## The API's contexts

An arrow means "may depend on". `ALLOWED_EDGES` in `apps/api/src/modules/boundaries.test.ts` holds the code to it, and `pnpm docs:check` holds this page to `ALLOWED_EDGES`.

```mermaid
flowchart LR
  identity
  platform
  downloads --> identity
  leads --> identity
  leads --> downloads
```

| Context | What it holds | Depends on |
|---|---|---|
| `identity` | Signing up and in, the links in emails, sessions and the guard, limits, deleting an account. Owns `users`, `sessions`, `email_tokens`, `attempt_counters` | nothing |
| `downloads` | Recording a download and listing them: a name, a number of pages, a size. Owns `downloads` | `identity` |
| `leads` | Who wants news and where they came from, and the list of them. Owns `lead_profiles` | `identity`, `downloads` |
| `platform` | Health | nothing |

`identity` needs two things of other contexts and names neither. It says who wants news through `LEAD_BOOK`, and it deletes an account through `ACCOUNT_ERASERS`, to which each context adds the eraser of its own rows. Both are ports of `apps/api/src/shared/ports`, bound in `leads` and in `app.module.ts`.

## How a request goes through

1. The Fastify hook in `bootstrap.ts` sets the headers every answer has, and refuses a write that a page of another site made.
2. `RouteLimitGuard` counts it against its route's limit in `ROUTES`, by the visitor's address.
3. `SessionGuard`, on a route that `ROUTES` marks, looks the cookie up by its hash and attaches the account.
4. The controller parses the request with the schema `ROUTES` names, and calls one use case.
5. A refusal is a `DomainError` with a reason. `DomainExceptionFilter` alone turns it into a status, and writes down what was a fault, without secrets.

What an answer must not wait for, an email above all, is handed to `Afterwards` and runs once the answer has gone ([ADR-0008](docs/adrs/0008-nobody-is-told-whether-an-address-has-an-account.md)). Stopping the API waits for it.

## Inside the editor

`apps/client` is a page that Next sends once and that then runs in the browser alone. `src/EditorLoader.tsx` loads `src/EditorApp.tsx` without a server drawing any of it, because pdf.js needs a browser and a server has nothing to draw.

| Folder | What it is |
|---|---|
| `app` | The three addresses: the editor at `/app`, and `/app/verify` and `/app/reset` for the links in emails |
| `src/modules` | The eighteen contexts, and `all.ts`, the one list of them |
| `src/store` | The Redux store: what the server knows ([ADR-0005](docs/adrs/0005-the-open-document-lives-in-zustand-and-what-the-server-knows-in-rtk-query.md)) |
| `src/components` | What more than one context shows |
| `src/theme`, `src/hooks` | How the editor looks: Mantine's theme made from the tokens, the glass, the corners, and what somebody chose of it in this browser |
| `src/test` | Test helpers: PDFs written on the spot, an editor without a screen, a canvas to draw on |

A context has the API's four layers. Here `domain` has no React, pdf.js, pdf-lib or DOM in it, `infrastructure` is where the PDF libraries are, and `presentation` is what is seen.

A context adds itself by handing over a `Contribution` (`src/modules/workspace/application/contracts.ts`), and nothing else knows it by name ([ADR-0003](docs/adrs/0003-the-editor-is-split-into-bounded-contexts-that-plug-into-one-registry.md)):

| It can bring | For |
|---|---|
| `elements`, `sessions`, `tools` | what can be put on a page, typed into, and held in the hand |
| `panels`, `sections`, `footItems`, `welcomeItems`, `commands` | its places in the interface, the empty desk among them, and its keys |
| `pageLayers`, `hosts` | what lies over every page, and what is always mounted, such as a dialog |
| `pageReaders`, `makeWay` | what it reads from a page when a document is opened, and what it changes so that another file can be added |
| `exporters`, `exportSteps`, `downloadFields`, `picturer` | its part in writing the file, and what the download dialog asks |
| `pageWords` | the words it puts on pages besides its elements, for the files that hold nothing but words |
| `typing` | what is being typed somewhere other than on a page and is not finished: what there is of it, how it is taken back, and how it gets into the document |

`src/modules/all.test.ts` says what the whole list adds up to. Two contributions with one name are an error when the editor starts.

## How the editor is laid out

`src/modules/workspace/presentation/Editor.tsx` is the shell. It draws the places, and the registry fills them:

| Place | On a wide window | On a phone |
|---|---|---|
| Tools | in the sidebar, which folds to a rail of icons | the sheet of the first tab |
| Name of the file, undo, zoom, download | the bar at the top | the same bar, with less in it |
| One panel at a time: Pages, Style, Find, Comments, Document | beside the document | a sheet for each tab |
| Account, appearance, help, and the way to report a problem | the foot of the sidebar | the foot of the Tools sheet |

A context puts a whole panel (`panels`) or a part of one (`sections`) into it, and no context knows whether it is shown beside the document or in a sheet. Which of the two is one question, asked in one place: `PhonePanels` or `SidePanel`.

Every colour, radius and shadow is a token ([ADR-0009](docs/adrs/0009-every-design-value-is-written-once-and-marks-on-a-page-have-no-dark-scheme.md)). `backdrop-filter` is in `glass.module.css` alone and `corner-shape: superellipse()` in `corners.css` alone, and a test fails when another stylesheet has one.

What somebody chose, the theme, the transparency and whether the sidebar is folded, is kept in this browser and never sent. A script in the page's head applies it before anything is painted.

## The editor's contexts

An arrow means "may depend on". `ALLOWED_EDGES` in `apps/client/src/modules/boundaries.test.ts` holds the code to it, and `pnpm docs:check` holds this page to `ALLOWED_EDGES`.

```mermaid
flowchart LR
  workspace --> document
  export --> document
  export --> workspace
  text --> document
  text --> workspace
  text --> export
  markup --> document
  markup --> workspace
  markup --> export
  review --> document
  review --> workspace
  review --> export
  review --> markup
  forms --> document
  forms --> workspace
  forms --> export
  redaction --> document
  redaction --> workspace
  decorations --> document
  decorations --> workspace
  decorations --> export
  pages --> document
  pages --> workspace
  pages --> export
  outline --> document
  outline --> workspace
  details --> document
  details --> workspace
  details --> export
  recognition --> document
  recognition --> workspace
  recognition --> export
  convert --> document
  convert --> workspace
  convert --> export
  compare --> document
  compare --> workspace
  compare --> export
  compare --> text
  compare --> convert
  account --> workspace
  account --> export
  search --> document
  search --> workspace
  search --> markup
  search --> redaction
  library --> document
  library --> workspace
```

| Context | What it holds | Depends on |
|---|---|---|
| `document` | The open document: its pages, their text and geometry, opening and unlocking a file, undo | nothing |
| `workspace` | The shell, the registry and its contracts, tools, selection, zoom, keys and the commands palette | `document` |
| `export` | Writing the file: the strategy, the fonts, cutting pages loose from what is left out, making it smaller, the download dialog and the gate before it | `document`, `workspace` |
| `text` | Changing a line or a paragraph of the page, in the document's own font where that has the letters | `document`, `workspace`, `export` |
| `markup` | Text boxes, shapes, highlights, lines under and through words, drawings, pictures, signatures, stamps, notes, links and measurements | `document`, `workspace`, `export` |
| `review` | The comments: the list of them, those that came with a file, answers, and what became of each | `document`, `workspace`, `export`, `markup` |
| `forms` | Form fields: reading, answering, adding and taking away | `document`, `workspace`, `export` |
| `redaction` | Marking what has to go, and turning its page into a picture without it | `document`, `workspace` |
| `decorations` | Page numbers, Bates numbers, headers and footers, watermark | `document`, `workspace`, `export` |
| `pages` | Order, rotation, blank pages, inserting another file, splitting, cropping, several pages on a sheet and booklets | `document`, `workspace`, `export` |
| `outline` | The bookmarks: those that came with the files, and what was made of them here | `document`, `workspace` |
| `details` | What the document says of itself and what is hidden in it: shown, changed, or taken out of the download | `document`, `workspace`, `export` |
| `recognition` | Reading the words in a scan or a photo, in this browser, and writing them into the file as text that is not seen | `document`, `workspace`, `export` |
| `convert` | The document as other kinds of file: pictures of its pages, text, Markdown and its tables as CSV | `document`, `workspace`, `export` |
| `compare` | What is different between the open document and another PDF: their words, how their pages look, and the two side by side or over each other. The other file is only read | `document`, `workspace`, `export`, `text`, `convert` |
| `search` | Finding words, or what looks like an email address, a phone, card, bank or National Insurance number, and marking or redacting what was found | `document`, `workspace`, `markup`, `redaction` |
| `account` | Signing up and in, the account pages, and who may download | `workspace`, `export` |
| `library` | Keeping the documents that are worked on in this browser, and the list of recent ones | `document`, `workspace` |

A context reaches another through its `index.ts` or its `domain`. The exporter names no feature: `redaction` gives it the pictures of pages through the registry, and `account` stands at its gate the same way.

## What is kept in the browser

`library` writes the open document into IndexedDB (`em-pdf-library`) soon after it was opened, a second and a half after its last change, and at once when its tab goes out of sight. It is opened again as it was left, without the steps back. Nothing of it is sent ([ADR-0004](docs/adrs/0004-a-document-never-leaves-the-browser.md)).

- **One save is one transaction.** `documents` has a small record of each document, and `blobs` its files, its pictures and its snapshot. A change writes the record and the snapshot, and never a file again. A tab that is closed in the middle of a save leaves what was there before.
- **A document with a file in it that was protected is never kept**, because what would be kept is the unlocked file. When one is added to a document that is kept, what was kept of it goes at once.
- **What is being typed beside the pages is kept as it is** (`typing`), in the record and not in the snapshot: it is not posted by that, and is no step that can be undone. What the record says of the document's own changes (`work`) does not depend on it. It is there again when the document is opened, and gone from the record with the first save after it was posted or thrown away. Where the document is not kept, the question before another one takes its place names it.
- **What is marked for redaction is kept whole**, or the mark could not be taken back. Only the small picture in the list has it black. The written file is what must not hold it.
- **There is a limit**: 100 MB for a document and 300 MB for all of them. The one that was left alone for longest makes room, and never one that is open in some tab, has changes that are in no file, or has something in it that is not finished. When nothing can make room, the open document is not kept, and that is said.
- **One tab writes one record.** A Web Lock (`em-pdf-document-<id>`) is held for as long as the document is open, and a second tab opens a copy. A `BroadcastChannel` tells the other tabs what was removed.
- **Nothing here stops anybody from editing.** A browser that keeps nothing, a full disk and a damaged record are said, and work goes on. The question before a tab is closed, or before another document is opened, is asked only when the work is neither in a file nor kept.

A change to what a snapshot holds has to be able to read an older one: what is missing gets its default in `completed` (`document/domain/snapshot.ts`), and a record of a later release (`VERSION` in `library/domain/record.ts`) is listed and left as it is.

## How a file is written

1. `chooseStrategy` keeps the original file while every page comes from it, none is left out and none has a redaction. Then its form, bookmarks and properties stay. Anything else is a new file.
2. In a new file, `scrub.ts` cuts every page loose first, on a list of what may come along. What was left out is not in the file ([ADR-0004](docs/adrs/0004-a-document-never-leaves-the-browser.md) is about where it goes, this about what it holds). Pages are copied by `pagesInto` in `assemble.ts` and not by pdf-lib's `copyPages`, which brings every page that a link leads to a second time, unseen, with all that is on it. A file of which every page comes along is cut as well when it has fields with answers, because a new file has no form for them. Push buttons and boxes for a signature are no reason for it: they stay on their pages as they are, and the links between the pages go on working. A field that has a box on no page is found by nothing that looks through pages. It stays with the original, and is in no new file, so in none with a redaction.
3. A page with a redaction is drawn, with everything that lay under the redaction, and goes in as a picture.
4. Each context draws its own elements, and the export steps run at their places: `beforeDrawing`, `onPage`, `finalize`, `postSave`.
5. The bookmarks are written anew into a new file, and into the original once somebody changed them. A file with a picture of a page in it gets only those that were typed here: the others may say what was redacted.
6. When all details are to go, everything that a page does not show is taken out of the finished document (`details/infrastructure/hidden.ts`), and then every object that nothing names any more (`sweep`). pdf-lib writes each object it has, so without the second step the first would hide a detail and not remove it.
7. When the file is to be smaller, the finished bytes are opened once more. Each picture is measured where the pages show it, drawn again by pdf.js at the size that is needed, and kept only if that takes less room (`export/infrastructure/smaller`). A picture whose place or kind is not known stays as it is, and the file is never larger than it would have been.

## Other kinds of file

A kind of file is an `Exporter`, and the download dialog offers whatever is registered. What is under a redaction, a white-out or a changed line must not be in any of them, so none is made from the original:

- **Pictures** are drawn from the PDF that `buildPdf` wrote, one page at a time.
- **Text, Markdown and CSV** are made from what the editor knows and shows. `convert/application/readPage.ts` gathers the words of a page in the order in which they are drawn: the page's own lines, then what each `ElementKind` tells through `words`, and what `pageWords` adds, such as answers and page numbers. Whatever `hides` part of the page takes the letters under it away. An element that shows words and does not tell them is missing from these files, and `readPage.test.ts` names the kinds that tell none.
- **A table** needs lines around its cells, or enough that speaks for one: figures below each other, a heading, the number of its rows and columns. Two columns of prose are no table, and a file without one gives no download and says so.

Coordinates are those of the page as it is shown, from its top left corner. `document/domain/viewTransform.ts` alone turns them into the file's, with the page's rotation and its CropBox.

## Two PDFs beside each other

`compare` reads another PDF and lists what is different. The file is opened for that alone, never enters the open document, `library` or the undo history, and is destroyed when the view closes.

1. The open document is compared as `buildPdf` would write it now, so nothing that a feature adds is forgotten, and nothing that was redacted is there. When nothing was changed, the original is read as it is.
2. The words of both files are found with the same walk through a page's drawing instructions, and only letters that are seen count: a line that was changed here covers the old one, which is still in the file. A page with a redaction is a picture in the written file. Its words are read from the same document written without its redactions, which is never shown and is closed at once, and every word that a redaction touches is hidden: its spelling is held against the other file's words and can be read by nothing else (`Hidden` in `domain/hidden.ts`). Before anything is said, `domain/covered.ts` takes out what the other file has for it, where that stands and wherever it says it again. Only what comes from there can be quoted, which the types see to (`Told`). Rather too much is hidden than a word too few, and the list says no more than that a place is redacted and was not compared.
3. Pages are paired by their words, or by a small picture where they have hardly any, and stay in order. So a page that was put in has no other, and the ones after it have theirs.
4. The words are compared over all pages in one row, because text runs on from page to page. Heads and feet are compared page by page. What stands exactly where it stood is not called moved.
5. Then the pages are drawn and compared, pair by pair: each word beside its other, and everything that is no word in its place or where the words around it went. What is only drawn a little differently is left out. Where one of the two has a redaction it is a picture in the written file, so both are drawn as fine as the export writes them and then made smaller in the same way; otherwise every edge would look changed. A word that went to another page is never in one picture with its other, so the two are held against each other by what is remembered of each (`domain/apart.ts`).

The view says which pages it could not compare in full, and what it never compares. **A limit in there is a decision about what somebody would see**: `domain/nothingMissed.test.ts` makes documents at random, changes them, and holds the list to every change.

## The words in a scan

`recognition` reads pages that are pictures, with Tesseract as WebAssembly in a worker. Nothing is loaded before somebody asks for it, and nothing comes from another host: `apps/client/scripts/ocr-files.mjs` copies the engine and its languages out of their npm packages into `public/ocr/<hash>/` before each build. The hash is that of the files, so a browser may keep them for a year. The script stops the build when it is not the `ENGINE_FOLDER` that the client asks for, and that is what to change after an update.

- **What was read is a part of the document** (`parts.recognised`), kept by the page of the file it came from. It is undone, saved and opened again like everything else, and it stays right when a page is turned or cropped.
- **It is a page's text, marked `recognised`.** A `PageReader` adds it in `addTo`, so that Find and the finder by kind need to know nothing of it. Tools that rewrite text leave such a line alone, because there is no text in the file to rewrite.
- **A redaction covers the whole word**, never a part of it. The engine's boxes are too tight, so `domain/measure.ts` measures the ink itself, and a word's `cover` is what it found with a margin around it.
- **In the PDF it is invisible text under everything else** (`infrastructure/writeInvisible.ts`), each word where its picture is. A page that goes in as a picture because of a redaction gets none.
- **Opened again, they are text of the file**, ours or another program's. pdf.js joins such words into level pieces, so `text/domain/unseen.ts` puts each back over its picture, with the lean of the page. Without that a redaction would lie beside the words.
- **It misses words and misreads others**, and says so: the dialog before, the Document panel page by page, and both finders.

The tests put an engine of their own behind the port in `domain/engine.ts`, so none of them says how well the real one reads.

## Comments

A comment on a page is an annotation of the file, and an answer to it is one more that names it (`IRT`, ISO 32000-1, 12.5.6). What became of it, such as that it is resolved, is an answer with a `State`.

- **What was said here about something that was added here** is kept with that element (`markup/domain/comments.ts`): a note is a comment, and a highlight or a line under words may have one. A mark that nobody said anything about is drawn on the page as ink; with a comment it is an annotation that looks the same.
- **What was said here to a comment of the file** is kept beside it, in the part `review`, by the page of the file and the name of the annotation (`document/domain/annotationNames.ts`). One that is no object of its own is known by what it says, and not by its place: pdf.js leaves out what it cannot build, and pdf-lib counts it. What was removed is in `removedComments`, which `document` knows because the page is drawn without it. The file's own comments are never copied into the document's state.
- **A comment that nobody touched goes out as it came in.** One that is removed is taken out of the page, its answers, its window and the outline for screen readers, and then `sweep` takes the object itself. One with other words loses its rich text and any drawing that may have the old words in it.
- **Once something in the document is redacted, no file of it has the original's words**, nor a file or a recording that is stuck on a page, unless somebody asks for them in the download dialog. That holds for a part of the document without the redacted page too. The comments of the redacted page itself are never in it, whatever is asked for.
- **Nothing that was typed here is left out without a word.** What was said to the comments of a redacted page, and what a later redaction lies on, cannot be in the file: the list, the dialog and the note after the download say so. So does a comment that was changed, answered or removed here and is not found in the original. An answer that is still being typed goes along with a download (`commitTyped`). Until then it is a draft: neither looking at another tab nor opening another document posts it. When what it was for is removed, the list shows it as text that can be copied.
- **Whoever made the file wrote its comments.** They are shown as text. Answers that go round in a ring, and thousands of comments, are read in one pass (`review/domain/fileComments.ts`).

## Inside the site

`apps/site` is everything at `/` that is not `/app` or `/api`: the home page, a page for each task in `TASKS`, the legal pages, the list of changes, and the page for an address that does not exist. Each is built once and calls nothing.

| Folder | What it is |
|---|---|
| `app` | The addresses, `sitemap.ts`, and the layout with the script that applies the theme before anything is painted |
| `src/content` | The words: `landings.ts` for the home page and the tasks, `releases.ts` for `/changelog` |
| `src/components` | What the pages are made of. Four parts run in the browser: `DropZone`, `Arrival`, `TaskNav` and `ThemeToggle` |
| `src/theme`, `src/styles` | The tokens as CSS variables, the typeface, and what holds for every page |
| `src/test` | Test helpers: every page as it is built, the source of the apps, and the house style for words |

The site shares its origin with the editor, and so what a browser keeps. It reads the theme and the glass under the editor's names, so that a choice made in one holds in the other.

**A file dropped on a page is opened by the editor, and goes nowhere else.** `src/handover.ts` leaves its bytes in IndexedDB, under the names in `HANDOVER`, and the browser goes to `/app?task=redact&dropped=1`. There `apps/client/src/modules/workspace/infrastructure/handover.ts` takes the file out and deletes it in one transaction, along with anything older than `maxAgeMs`. The parameter leaves the address, so that a reload does not ask for the file again. A browser that keeps nothing gets an empty editor, which asks for the file. Without JavaScript the zone is a link to the editor.

This needs one origin. In production nginx gives it, and on a laptop `pnpm dev:router` does.

Four things are held by tests:

- `packages/contracts` stays out of the site's browser code, because zod would come with it. A page reads the values and hands them down as props (`src/conventions.test.ts`).
- A link to another page of the site is a `PageLink`, which fetches nothing before it is followed. Fetched ahead, the pages behind the links of one page were 21 requests, and nginx counts each against the visitor's address (`app/design.test.tsx`).
- The legal pages name every key that the code keeps in a browser, and their words cannot change without their date (`src/legal.test.ts`).
- Every address of 0.x still leads where it did. `src/addresses.ts` has those that moved, and `/verify` and `/reset` take the token of an old email along (`src/addresses.test.ts`).
