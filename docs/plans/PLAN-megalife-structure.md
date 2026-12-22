# PLAN: pdf-editor in megalife's structure and look, with new editing features
Hub: [docs/README.md](../README.md)

Approved by the owner on 2026-12-22. What has happened to it since is in [PLAN-megalife-structure-STATUS.md](PLAN-megalife-structure-STATUS.md).

## Context

megalife is the house reference: a GitLab group of `-core`, `-dast`, `-load` and `-qa` repositories, where core is a pnpm monorepo (NestJS API in bounded contexts, Mantine client, CSS Modules site, shared contracts and tokens). pencepal was rebuilt to match it on 18-19 December, and html2doc on 21-22 December, including the repo move, the suites and the redesign. **html2doc 2.0.1 is the closest template**, because it started as a single repo as pdf-editor does.

pdf-editor today is one repo (`projects4833423/pdf-editor`): a Vite + React 18 editor served by nginx, a Fastify + MySQL account API, one 1,962-line stylesheet with literal colours, and a deploy on every push to `main`. The goal is for it to share the family's structure, tests, release process and look, keep its own amber-on-grey colours, and gain a set of new features.

**The rule that outranks everything stays:** a document never leaves the browser. This work makes it stronger, with a content security policy and a QA test that watches the network.

### Decisions (yours, 2026-12-22)

| Topic | Decision |
|---|---|
| Database | Postgres 17 with Drizzle, as the family. Accounts copied from MySQL |
| URLs | Public site at `/`, editor at `/app`. Every current URL keeps working |
| GitHub | Core stays **public**; dast, load and qa private |
| Layout | Tools in megalife's folding sidebar, one right-hand panel, slim glass top bar |
| Theme | Light (default, today's colours), Dark, System |
| Features | All eight sets (see "Features") |
| Autonomy | Through to production. One stop to look at the design; I ask again right before the account move |

### My calls (tell me if any is wrong)

- **Release in steps, not one big release.** 1.0.0 is the rebuild, the new look and the account move, with today's features. New features follow in 1.1.0 to 1.4.0. If 1.0.0 has to be rolled back, no feature is tangled up in it.
- **No mobile app repo**: you named core, dast, load and qa only.
- **The open document stays in zustand; server data moves to RTK Query.** Document state holds raw PDF bytes and pdf.js objects and changes on every pointer move, which Redux is not built for. This is the one framework departure, and gets an ADR.
- **API paths and JSON shapes stay** (`/api/auth/*`, `/api/downloads`, cookie `em_session`), so a tab left open with unsaved work still functions after the release. The one exception is the sign-up answer (see "Fixes").
- **Nobody is signed out.** Sessions are stored as sha256 hashes, so they can be copied too. This is better than the one extra sign-in I described earlier.

## Target layout

```
projects/pdf-editor/                 plain folder; GitLab group projects4833423/pdf-editor
  pdf-editor-core/                   this repository, moved here with its history
    apps/api/       @pdf-editor/api      NestJS 12 on Fastify, Drizzle over pg     :5000 in the image
    apps/client/    @pdf-editor/client   Next 16, React 19, Mantine 9; basePath /app   :5001
    apps/site/      @pdf-editor/site     Next 16, CSS Modules, no Mantine              :5002
    packages/contracts, packages/tokens
    configs/ deploy/ docs/{adrs,plans,runbooks} scripts/ .githooks/ .claude/skills/
    AGENTS.md CLAUDE.md ARCHITECTURE.md CONTRIBUTING.md SECURITY.md README.md CHANGELOG.rst
  pdf-editor-qa/     Java 17, Selenium 4, JUnit 5, axe, PDFBox (to read downloaded PDFs)
  pdf-editor-dast/   TypeScript, vitest, undici
  pdf-editor-load/   k6 in TypeScript
```

Versions, import banners, module shape, error handling, 95 % coverage gate, docs star, ADR/runbook format and `CHANGELOG.rst` are html2doc-core's, unchanged. PDF libraries (`pdfjs-dist` 4, `pdf-lib`, `@cantoo/pdf-lib`, fontkit) keep their current versions during the move.

## Bounded contexts

**API** (`apps/api/src/modules/<context>/{domain,application,infrastructure,presentation}`):

| Context | Owns | Holds |
|---|---|---|
| `identity` | `users`, `sessions`, `email_tokens`, `attempt_counters` | sign-up, sign-in, lockout, verify, reset, delete account, session guard |
| `downloads` | `downloads` | record and list downloads |
| `leads` | `lead_profiles` | news opt-in, sign-up source, the CSV export command |
| `platform` | none | health |

`identity` reaches `leads` and mail only through ports in `shared/ports`. Account deletion runs one eraser per context, as in html2doc. Mail goes over SMTP with today's settings.

**Client.** The API is small; the real domain is in the browser, so the editor gets the same treatment (`apps/client/src/modules/<context>/` with the same four layers; `domain/` may not import React, pdf.js, pdf-lib or the DOM):

| Context | From today's code |
|---|---|
| `document` | `documentSlice`, page model, geometry, pdf.js loading, unlock, undo history |
| `pages` | `features/pages` |
| `text` | `features/text-edit`, `lib/textLayer`, `lib/fonts` |
| `markup` | annotate, shapes, images, signatures, notes and links |
| `forms`, `redaction`, `search`, `decorations` | the folders of the same purpose |
| `export` | `lib/export/*`, `actions/exportPdf`, encrypt |
| `account` | `features/auth` |
| `workspace` | App, Toolbar, PageView, hooks, the shell |

- `modules/boundaries.test.ts` in both apps fixes which context may import which. `tables.test.ts` and `users.test.ts` hold the API's tables and per-account scoping.
- **The registry grows first.** `registerFeature` takes only elements and tools today, and `registerExportPlugin` lets a second plugin silently replace the first. It gains `panels`, `commands`, `pageLayers`, `dialogs`, `exporters`, and *ordered* export steps including `finalize` and `postSave`. This removes today's cross-imports (`documentSlice` into forms and text, `buildPdf` into the registry, `App.tsx` mounting every panel by hand) and is what the new features plug into.

## Design

- **Colours.** Today's greys and amber `#ffa800` become tokens in `packages/tokens`. Four text shades fall short of 4.5:1 and move darker in the same hue (for example link amber `#b45309` to `#92400e`). Dark is derived from the same hues. Amber is the primary action, one amber moment per view, as in pencepal. Colours that belong to the user's PDF are never themed, and pages stay white.
- **Materials.** megalife's glass, shadows, radii, motion and Eight Mile Sans, ported from html2doc's `apps/client/src/theme`. Blur only on the top bar, menus and dialogs. The sidebar and right panel are tinted without blur, because they sit beside large canvases.
- **Corners.** The `continuous-corners` skill: `superellipse(1.4)`, radii × 1.25 where supported, round pills and circles.
- **Icons.** `@eightmile/icons` replaces today's text glyphs.

```
╭───────────╮ ╭─────────────────────────────────────────╮
│◆ PDF     ⇤│ │ invoice.pdf  ↶ ↷  − 100% +  ⌘K (Download)│
│ TEXT      │ ╰─────────────────────────────────────────╯
│ ▸Edit text│      ┌───────────────────┐   ╭───────────╮
│  Paragraph│      │                   │   │Pages Style│
│ INSERT    │      │     PDF page      │   │Find  Doc  │
│  Image    │      │                   │   ├───────────┤
│  Sign     │      │                   │   │ ▢ 1       │
│ PROTECT   │      │                   │   │ ▢ 2       │
│  Redact   │      └───────────────────┘   │ + Add page│
│(IH) Ibi  ⌃│                              ╰───────────╯
╰───────────╯  phone: tab bar Tools · Pages · Style · Find, panels slide up
```

- **Site.** `/`, the five task pages, legal pages and a public `/changelog`, statically rendered with the same titles, copy and structured data from `src/seo/pages.ts`. Each has a drop zone. A dropped file goes into IndexedDB, `/app?tool=redact` opens it and deletes that copy. `/verify` and `/reset` redirect to `/app/…` with their token, so links already in inboxes work.
- Titles, button labels and the Eight Mile links with their UTM tags stay.

## Fixes that come with 1.0.0

All confirmed in the code, except the visitor-address one, which I check against the live proxy first:

- **Sign-up tells a stranger whether an email is registered** (`server/src/routes/auth.ts:84-102`): a new address gets a session, a known one does not. New behaviour: everyone sees "check your email", and the emailed link signs them in. Sign-in also takes equal time for unknown addresses.
- **Added elements can land in the wrong place on cropped PDFs**: export uses the MediaBox (`buildPdf.ts:307`), the screen shows the CropBox.
- Inserting a protected or damaged PDF fails silently (`PageSidebar.tsx:186`).
- The download dialog says protected files cannot be reopened; they can.
- No warning on closing a tab with unsaved work.
- No security headers. Added, with a policy whose `connect-src` is this site only.
- Rate limits probably count Cloudflare's address rather than the visitor's; use html2doc's trusted-proxy rule.

## Repositories and mirrors

A project and a group cannot share the path `pdf-editor`, so the order matters:

1. `git fetch` and merge first: this checkout is 2 commits behind GitLab.
2. Move the checkout, `.git` included, into `pdf-editor/pdf-editor-core/`.
3. GitLab (`glab api`): rename the project to `pdf-editor-core`, create the group `pdf-editor`, transfer the project in. If GitLab refuses because of the registry image, delete that image; the host keeps the copy it runs.
4. Create `pdf-editor-dast`, `-load`, `-qa` (private), let core's job token clone them, protect `v*` tags in core.
5. GitHub (`gh`): rename `pdf-editor` to `pdf-editor-core` (stays public, old links redirect), create the three private ones.
6. Mirror as megalife does: `origin` fetches from GitLab and has two push URLs. The separate `github` remote goes. Compare both sides with `git ls-remote` after each push.

**Because core is public:**
- Runner names and host details come from CI variables, not files.
- Runbooks about the server, secrets and the account move go in the GitLab project's private wiki.
- The list of known failures and the threat model live in the private suites.
- Until 1.0.0 is live, the branch is pushed to GitLab only, since it shows how the sign-up leak works.

## Phases

Work happens on a branch `megalife-structure`, with a commit per finished part. Each phase ends with its gate green and a `/code-review`. The plan and a STATUS file live in `docs/plans/`. Subagents take separable parts; I re-run their checks before accepting them.

| # | Phase | Gate |
|---|---|---|
| 0 | **Repos and baseline.** The six steps above. Old app kept in a worktree. Record: every API route's answers, screenshots, and a **golden export set** (each verify-pdf fixture put through scripted edits, with the text positions, fonts and page images of the result) | Two recordings of the old app match each other |
| 1 | **Skeleton.** Workspace, contracts, tokens, conventions tests, `configs/`, ADRs for structure, contexts, zustand and public core | Typecheck and package tests |
| 2 | **API.** Kernel, schema, four contexts, boundary tests, CLI, account import | API answers match the baseline except sign-up; import rehearsed on a seeded MySQL |
| 3 | **Editor engine.** Contexts and registry moved to `apps/client`, no redesign yet. Leak tests (`withheldContent.test.ts`) move first | Golden exports match, CropBox cases excepted |
| 4 | **Editor look.** Theme, shell, sidebar, panels, dialogs, account pages, phone layout. **Stop: you look at it running** | Design, glass, corner and contrast tests; verify-pdf |
| 5 | **Site.** Pages, drop zone and hand-over, legal pages, redirects | Titles, canonicals, JSON-LD and sitemap equal today's |
| 6 | **Deploy.** Dockerfile, entrypoint, nginx, sealed staging copy (Postgres and Mailpit), tag-only CI | Staging copy boots and its check passes |
| 7 | **Suites**, below | All three pass on the release image |
| 8 | **Docs and clean-up.** Remaining docs, skills, verify-pdf paths, old tree removed | `docs:check` |
| 9 | **1.0.0**, below | `qa:e2e` on the live site |
| 10-13 | **1.1.0 to 1.4.0**, below | The same full pipeline each time |

**What each suite covers**
- **qa:** site and legal pages; the edge; sign-up to download through Mailpit; every tool, checking the downloaded PDF with PDFBox; keyboard and accessibility. One test edits a PDF holding a marker text and fails if any request carries it. On production it only reads, and never downloads.
- **dast:** account discovery, sessions, lockout, tokens reused or expired, one account reading another's downloads, request origin, hostile file names, headers, secrets in logs.
- **load:** site, editor assets, sign-in, recording and listing downloads.

## 1.0.0 and the account move

The new service runs beside the old ones under its own name (`pdf-editor-core`), so the switch is an nginx change and can be undone.

1. **You, once:** create the Postgres role and database (I give you the SQL) and add the new names to `PROD_ENV`. I cannot see or set those secrets.
2. The import is rehearsed on a dump of production MySQL. **I ask for your go here.**
3. The pipeline tests the image on the sealed copy and starts the new service. It is not public yet.
4. The old API stops. The old editor already lets downloads through when the API is away, so nobody is blocked.
5. `accounts:import` reads MySQL without writing to it, and in one Postgres transaction copies users, password hashes, opt-ins, live sessions, unexpired email links and download history. It checks the counts, and a second run does nothing.
6. nginx switches to the new service. `/assets/` and `/fonts/` still come from the old one, so open tabs keep working.
7. If any step fails, the old API starts again and nginx is not switched.

**Way back:** the old services and the MySQL data stay until 1.1.0. Accounts created after the switch would be missing from MySQL; a command lists them.

## Features (all in the browser)

| Release | Feature | Notes |
|---|---|---|
| **1.1.0** | Autosave and recent files | IndexedDB, Recent list, clear-all, size limit. Protected files are never stored, because they would be stored unlocked |
| | ⌘K palette, stamps, Bates numbering | Commands, an element, a decoration |
| | Redact by pattern | Emails, phones, cards (checksum), NI numbers, IBANs. Shows every match before marking, and says that scans are not searched |
| **1.2.0** | Crop, pages per sheet and booklet, bookmarks, measuring | Crop says that it hides content and does not remove it |
| | PNG/JPEG, text/Markdown, tables as CSV, compress, metadata view and removal | Compress re-encodes images in the browser; no AGPL engine |
| **1.3.0** | OCR | tesseract.js, engine and languages served from our own site. Adds an invisible text layer that Find and Redact can use |
| | Compare two PDFs | Side by side or overlaid, list of changes |
| **1.4.0** | Form builder | Text, checkbox, radio, dropdown, signature box; fields stay fillable |
| | Comments and review | Reads existing notes and highlights; reply, resolve, list |

Each larger feature also gets a task page on the site (`/ocr-pdf`, `/compare-pdf`, `/compress-pdf`, …), since those pages are how people find the tool. Each release updates the changelog, the suites and the legal pages.

**Wording for the cookies page, to approve with this plan:**
> *(1.0.0)* If you change how the editor looks, it keeps that choice in your browser: light or dark, how see-through its panels are, and whether the sidebar is folded. If you drop a file on one of our pages, your browser holds a copy just long enough to open it in the editor, then deletes it. None of this is sent to us.
>
> *(1.1.0)* The editor keeps the documents you work on in your browser, so that closing the tab does not lose your work. They stay on this device until you remove them from the Recent list or clear your site data, and are never sent to us. Password-protected files are not kept.

## Key files

- **Templates:** `../html2doc/html2doc-core/` (fetch first, the local copy is behind 2.0.1): `apps/api/src/{main,bootstrap,app.module}.ts`, `shared/**`, `db/**`, `modules/identity/**`, `apps/client/src/{theme,store,test,components/Shell}/**`, `apps/site/src/**`, `Dockerfile`, `deploy/**`, `.gitlab-ci.yml`, and its three suites. `../pencepal/pencepal-core/`: `scripts/local-router.mjs` (one local origin, which the file hand-over needs) and Mailpit in `deploy/staging/`. `../pencepal/pencepal-qa` for PDFBox and `Mailbox`.
- **Moved and split here:** `src/lib/export/{buildPdf,scrub,redacted}.ts`, `src/lib/{textLayer,pageModel,geometry,fonts}.ts`, `src/features/**`, `src/store/**`, `src/types.ts`, `src/seo/{pages,render}.ts`, `server/src/{auth,mail,migrations}.ts`, `server/src/routes/*`, `public/**`.
- **Replaced:** `src/styles.css`, `src/App.tsx`, `src/components/Toolbar.tsx`, `vite.config.js`, `docker-compose.yml`, `nginx/`, `pdf-editor.conf`, `.gitlab-ci.yml`.

## Verification

1. **Gate, in core:** `pnpm install --frozen-lockfile && pnpm packages:build && pnpm typecheck && pnpm test:cov && pnpm client:test && pnpm site:test && pnpm docs:check`, with no suite skipped.
2. **Exports:** the golden set replayed through the new editor in Chrome with the verify-pdf skill and compared with poppler. The leak tests pass unchanged.
3. **Privacy:** the marker-text test, and the browser refusing a request to another host.
4. **By eye:** every page in light and dark at 360, 820, 1280 and 1920 px, sidebar open and folded, reduced motion and transparency. Safari shows plain arcs.
5. **Accounts:** import rehearsed twice; counts equal, hashes identical, an existing session and password both work.
6. **Release image:** qa, accessibility, dast and load on the sealed copy, then `qa:e2e` on pdf-editor.eightmile.co.uk, and I follow the deploy to the end.

Long runs use `caffeinate -is`. Other projects' containers and dev servers on this Mac are left alone.

## Risks

- **Size.** This spans several sessions. The STATUS file lets each one pick up where the last stopped.
- **Next.js and pdf.js.** The worker and fonts need care under `/app`. Phase 3 starts with a small proof of this before anything is moved.
- **Export regressions** are the worst failure for this product. That is why the engine moves (phase 3) before the look changes (phase 4), against recorded output.
- **OCR and compare accuracy** varies by document. The interface says what was not recognised, above all before redacting.

## What I need from you

1. The look at the editor at the end of phase 4.
2. The Postgres role, database and `PROD_ENV` before phase 9, and a dump of the MySQL database for the rehearsal.
3. Your go before the account move.
4. A test account on the live site for `qa:e2e`.
