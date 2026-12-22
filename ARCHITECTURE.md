# Architecture
Hub: [docs/README.md](docs/README.md)

Eight Mile PDF edits PDFs in the browser. The server keeps accounts and a list of what each downloaded, and never sees a document. This page is the map: what the parts are, what may depend on what, and what holds the shape. Why each part is as it is stands in the [records](docs/adrs/README.md).

It grows with [the rebuild](docs/plans/PLAN-megalife-structure-STATUS.md). The API and the editor are here; the site gets its section with its phase.

## The repository

| Path | What it is |
|---|---|
| `apps/api` | NestJS 12 on Fastify 5, Postgres 17 through Drizzle: accounts, sessions, downloads, the list of leads |
| `apps/client` | The editor: Next 16 and React 19, under `/app`. pdf.js reads and draws, pdf-lib writes, both in the browser |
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
| `src/modules` | The eleven contexts, and `all.ts`, the one list of them |
| `src/store` | The Redux store: what the server knows ([ADR-0005](docs/adrs/0005-the-open-document-lives-in-zustand-and-what-the-server-knows-in-rtk-query.md)) |
| `src/components` | What more than one context shows |
| `src/test` | Test helpers: PDFs written on the spot, an editor without a screen, a canvas to draw on |

A context has the API's four layers. Here `domain` has no React, pdf.js, pdf-lib or DOM in it, `infrastructure` is where the PDF libraries are, and `presentation` is what is seen.

A context adds itself by handing over a `Contribution` (`src/modules/workspace/application/contracts.ts`), and nothing else knows it by name ([ADR-0003](docs/adrs/0003-the-editor-is-split-into-bounded-contexts-that-plug-into-one-registry.md)):

| It can bring | For |
|---|---|
| `elements`, `sessions`, `tools` | what can be put on a page, typed into, and held in the hand |
| `panels`, `sections`, `barItems`, `commands` | its places in the interface, and its keys |
| `pageLayers`, `hosts` | what lies over every page, and what is always mounted, such as a dialog |
| `pageReaders` | what it reads from a page when a document is opened |
| `exporters`, `exportSteps`, `picturer` | its part in writing the file |

`src/modules/all.test.ts` says what the whole list adds up to. Two contributions with one name are an error when the editor starts.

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
  account --> workspace
  account --> export
  search --> document
  search --> workspace
  search --> markup
  search --> redaction
```

| Context | What it holds | Depends on |
|---|---|---|
| `document` | The open document: its pages, their text and geometry, opening and unlocking a file, undo | nothing |
| `workspace` | The shell, the registry and its contracts, tools, selection, zoom and keys | `document` |
| `export` | Writing the file: the strategy, the fonts, cutting pages loose from what is left out, the download dialog and the gate before it | `document`, `workspace` |
| `text` | Changing a line or a paragraph of the page, in the document's own font where that has the letters | `document`, `workspace`, `export` |
| `markup` | Text boxes, shapes, highlights, drawings, pictures, signatures, notes and links | `document`, `workspace`, `export` |
| `forms` | Reading and answering form fields | `document`, `workspace`, `export` |
| `redaction` | Marking what has to go, and turning its page into a picture without it | `document`, `workspace` |
| `decorations` | Page numbers, headers and footers, watermark | `document`, `workspace`, `export` |
| `pages` | Order, rotation, blank pages, inserting another file, splitting | `document`, `workspace`, `export` |
| `search` | Finding words, and marking or redacting what was found | `document`, `workspace`, `markup`, `redaction` |
| `account` | Signing up and in, the account pages, and who may download | `workspace`, `export` |

A context reaches another through its `index.ts` or its `domain`. The exporter names no feature: `redaction` gives it the pictures of pages through the registry, and `account` stands at its gate the same way.

## How a file is written

1. `chooseStrategy` keeps the original file while every page comes from it, none is left out and none has a redaction. Then its form, bookmarks and properties stay. Anything else is a new file.
2. In a new file, `scrub.ts` cuts every page loose first, on a list of what may come along. What was left out is not in the file ([ADR-0004](docs/adrs/0004-a-document-never-leaves-the-browser.md) is about where it goes, this about what it holds).
3. A page with a redaction is drawn, with everything that lay under the redaction, and goes in as a picture.
4. Each context draws its own elements, and the export steps run at their places: `beforeDrawing`, `onPage`, `finalize`, `postSave`.

Coordinates are those of the page as it is shown, from its top left corner. `document/domain/viewTransform.ts` alone turns them into the file's, with the page's rotation and its CropBox.
