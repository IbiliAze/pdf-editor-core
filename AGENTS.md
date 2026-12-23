# AGENTS.md
Hub: [docs/README.md](docs/README.md)

For any coding assistant, and any person, about to change this repository. `CLAUDE.md` imports this page.

## What this is

Eight Mile PDF edits PDFs in the browser: text, forms, signatures, redaction, pages. It is free, and lives at https://pdf-editor.eightmile.co.uk. A small API keeps accounts, because a download needs one.

**A document never leaves the browser.** No byte, word, form answer or picture of a PDF is sent anywhere. The server is told a file's name, its number of pages and its size, and nothing else. A change that sends more is a bug, whatever the reason ([ADR-0004](docs/adrs/0004-a-document-never-leaves-the-browser.md)).

**This repository is public.** No host name, runner name, address, secret or known weakness goes into it ([ADR-0006](docs/adrs/0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md)).

## Layout

| Path | What lives there |
|---|---|
| `apps/api` | the account API: `config`, `db`, `shared` (the kernel) and `modules` (four contexts, each `domain`, `application`, `infrastructure`, `presentation`) |
| `apps/client` | the editor, under `/app`: `modules` (its contexts, with the same four layers), `theme`, `store`, `components` |
| `apps/site` | the public pages, at `/` |
| `packages/contracts` | schemas, `ROUTES`, reasons, limits, shared words, links to eightmile.co.uk |
| `packages/tokens` | the design's values |
| `scripts` | the local router, the documents' checker, the static analysis; in `parity` the recorders of what 0.x did, and what compares the editor with them |
| `deploy`, `Dockerfile`, `.gitlab-ci.yml` | the image, the stack, nginx, the sealed copy a release is tested on, the pipeline |

## Commands

```bash
mise install && pnpm install
cp configs/.env.example configs/.env
pnpm packages:build
pnpm db:up && pnpm db:migrate
pnpm api:dev                             # 5011; pnpm client:dev is 5010, pnpm site:dev 5012, pnpm dev:router 5013
```

| Command | What it does |
|---|---|
| `pnpm --filter @pdf-editor/api test <file>` | one test file |
| `pnpm typecheck` | builds the packages, then checks every workspace |
| `pnpm test:cov` | the packages and the API, each gated at 95 % |
| `pnpm client:test`, `pnpm site:test` | a typecheck, then the tests with the same gate |
| `pnpm db:generate --name <what>` | writes a migration |
| `pnpm contracts:openapi` | writes `docs/openapi.json` again |
| `pnpm docs:check` | the documents: linked, and every link leading somewhere |

## Rules that are never broken

Breaking one is a bug even if everything works. In brackets, what notices.

1. **A document never leaves the browser.** (`contracts.test.ts`, the recorder of exports, the QA suite)
2. **Contracts first.** A request, an answer or a route starts in `packages/contracts`. A controller parses with the schemas `ROUTES` names and declares none of its own. Then `pnpm contracts:openapi`. (`routes.e2e.test.ts`, `openapi.test.ts`)
3. **The paths, shapes and reasons of the API stay**, for the tab that was open before a release. (`contracts.test.ts`)
4. **Nobody is told whether an address has an account**: not by an answer, a cookie, or the time it took. ([ADR-0008](docs/adrs/0008-nobody-is-told-whether-an-address-has-an-account.md))
5. **A context keeps to its own tables**, and reaches another through a port. Domain code is pure. (`boundaries.test.ts`, `tables.test.ts`)
6. **The account comes from the session**, never from the request. (`users.test.ts`)
7. **Refusals are `DomainError`s with a reason.** Only the exception filter gives a status.
8. **`@Inject(TOKEN)` on every constructor parameter.** `tsx` and vitest have no decorator metadata, so without it the parameter is `undefined`.
9. **Ids come from `ID_GENERATOR` and times from `CLOCK`**, never from the database.
10. **A feature adds itself through the registry.** No central file imports one. (`boundaries.test.ts`)
11. **An element or a piece of text names its page by `pageId`**, never by an index, so that moving pages is a change of data and nothing else.
12. **Only redaction removes content.** Everything else covers it, and the words on the page must not promise more.
13. **No colour, radius or shadow outside `packages/tokens`.** A colour that goes into the document belongs to its tool and never follows the theme. ([ADR-0009](docs/adrs/0009-every-design-value-is-written-once-and-marks-on-a-page-have-no-dark-scheme.md))
14. **No secret and nobody's data in a log or an answer.** Session ids and the tokens in emails are kept as SHA-256.
15. **What is stored, logged or limited is on the legal pages.** Change the code and you change the page and its date.

An entry in `ALLOWED_EDGES` or a list like it is a decision, with its reason beside it. It is not a way to quieten a test.

## Import banners

In `apps/*` and `packages/*`, the imports at the top of a file stand under banners in a fixed order. A banner is exactly 90 characters: slashes, then `?` before a label of odd length or `??` before one of even length, then the label. After the last import come 88 slashes and `??`. A section without imports is left out. `apps/api/src/conventions.test.ts` checks it.

- **api:** `PACKAGES`, `CONFIG`, `DB`, `INFRA`, `PRESENTATION`, `SUPPORT`, `SHARED`, `ERRORS`, `TOKENS`, `TYPES`, `PORTS`, `USE-CASES`, `DOMAIN`
- **client and site:** `PACKAGES`, `TEST`, `STORE`, `SERVER`, `SOCKETS`, `CONTEXTS`, `USE-CASES`, `DOMAIN`, `INFRA`, `HOOKS`, `TYPES`, `UTILS`, `FACTORIES`, `THEME`, `STYLES`, `COMPONENTS`
- **packages:** `PACKAGES`, `TYPES`, then one of `SCHEMAS`, `DOMAIN`, `UTILS`

## Writing

British English, plain words, second person in the interface. No exclamation marks and no emoji. A comment says why, not what. A button says what it does, and an error says what to do next.

## Tests

- Beside the code: `*.test.ts`, and `*.int.test.ts` with a real Postgres. Through the routes: `apps/api/test/*.e2e.test.ts`.
- **The suites empty the database in `TEST_DATABASE_URL`.** Two runs at once need two of them.
- Without that database they skip themselves. A skipped suite is not a pass: say that it was skipped.
- Tests green and typecheck red means that a package's `dist` is old: `pnpm packages:build`.
- See a new test fail before you see it pass. Never skip one, loosen one or lower the gate.
- A unit test cannot show that an edit landed in the right place in the file. For anything touching rendering, text, fonts, pages, forms, redaction or export: [verify-pdf](.claude/skills/verify-pdf/SKILL.md), and the recorded exports.

## Definition of done

```bash
pnpm install --frozen-lockfile && pnpm packages:build && pnpm typecheck && pnpm test:cov && pnpm client:test && pnpm site:test && pnpm docs:check
```

Every command exits 0, with no suite skipped. And the documents say what the code now does.

## Do not

- Deploy, or run a deploy step from a development machine. A release tag does it.
- Print, copy or `source` `configs/.env`, or write a secret into a file.
- Edit a migration that has been released.
- Push a branch that shows a weakness still live to GitHub.
