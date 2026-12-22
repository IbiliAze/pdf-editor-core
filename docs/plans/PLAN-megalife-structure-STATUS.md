# STATUS: pdf-editor in megalife's structure
Hub: [docs/README.md](../README.md)

This file records what has happened to [PLAN-megalife-structure.md](PLAN-megalife-structure.md), session by session. Where the plan and the code disagree, the code wins, and this file says so.

Last updated: 2026-12-22, session 3.

## 1. Phase board

| # | Phase | State | Notes |
|---|---|---|---|
| 0 | Repositories and baseline | done (session 1) | Four repositories in a GitLab group of their own, each mirrored on GitHub (core public, the suites private). The old app in a worktree beside this checkout (`../.old-app`, `a2066e1`) with a MySQL of its own. The recorders are in `scripts/parity/`, what they recorded in `.data/baseline/` (git-ignored). See §2 and §4. |
| 1 | Skeleton | done (session 1) | The workspace, `packages/contracts`, `packages/tokens`, `configs/`, nine records, the hub and its checker. The test of the import banners lives in `apps/api`, so it comes with phase 2. |
| 2 | API | done (session 2) | `apps/api`: the kernel, four contexts, the commands, the account import. Its answers match 0.x's but for a list of differences that are meant, each with why (`scripts/parity/expected-api.json`). The import was rehearsed from a MySQL that 0.x itself had filled. See §2. |
| 3 | Editor engine | done (session 3) | `apps/client`: eleven contexts that plug into one registry, with the look of 0.x. The recorded exports match but for five that are meant to differ, each with why (`scripts/parity/expected-exports.json`). See §2 and §4. |
| 4 | Editor look | next | Stops for the owner to look at it running |
| 5 | Site | | |
| 6 | Deploy | | |
| 7 | Suites | | |
| 8 | Docs and clean-up | | |
| 9 | 1.0.0 | | The owner is asked right before the account move |
| 10-13 | 1.1.0 to 1.4.0 | | |

## 2. The numbers

Every row is a command that was run and what it printed.

| Session | Command | Result |
|---|---|---|
| 1 | `scripts/parity/exports.mjs` against the old production build, twice | 29 of 29 scenarios recorded cleanly, both times; about 37 s |
| 1 | `scripts/parity/compare-exports.mjs` over the two | 29 of 29 documents match |
| 1 | `scripts/parity/api.mjs` against the old API, twice | 68 answers, 8 limits, 8 mails; the recordings match. Recorded again in session 2, because signing up no longer signs in: 69, 8 and 8 |
| 1 | `scripts/parity/site.mjs` against the old production build, twice | 9 pages, 7 files; the recordings match |
| 1 | `scripts/parity/screens.mjs` | 38 of 38 pictures taken cleanly (19 views, desktop and phone) |
| 1 | `pnpm --filter @pdf-editor/contracts test:cov` | 31 tests, 100 % on all four measures |
| 1 | `pnpm --filter @pdf-editor/tokens test:cov` | 11 tests, 100 % on all four measures |
| 1 | `pnpm docs:check`, and its own test | 20 documents, no problems; 14 tests |
| 2 | `pnpm --filter @pdf-editor/api test:cov`, with a real Postgres | 280 tests; 99 % of lines, 98 % of branches, 97 % of functions. One is skipped: it runs in CI alone, to fail if the database suites skipped themselves |
| 2 | `scripts/parity/api.mjs` against the new API, compared with the old | 69 answers, 8 limits, 8 mails; nothing differs that is not meant to |
| 2 | `/code-review high` of the phase | 8 findings. 7 were in the new code and are fixed, each with a test that failed first; one is about the flow and waits for the owner |
| 2 | `scripts/parity/accounts.mjs`: five people sign up with 0.x, are imported, and use 1.0.0 | 4 accounts (one had left), 7 sessions, 2 links, 2 downloads. Rehearsal, import, and a second import that is refused. Their sessions, passwords and links all work |
| 3 | `pnpm client:test` | 500 tests; 99 % of lines, 95 % of branches, 96 % of functions, without what is seen (D12) |
| 3 | `scripts/parity/exports.mjs` against the new editor, under the content security policy it will have, compared with the old | 29 scenarios: 24 the same, 5 different as listed in `expected-exports.json`, each looked at by eye |
| 3 | `/code-review high` of the phase | 9 findings, all real and all fixed, each with a test that failed first. 4 came with the move (typing a password, the colour of shapes, Find losing its place, unsaved work); 5 are 0.x's own (F13 to F15). Tried again in Chrome afterwards |

## 3. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | The golden set is recorded through the editor's own buttons, at page coordinates, with the names of the controls in `adapters.mjs` | The look changes in phase 4 and the scenarios must not |
| D2 | The account API is answered by the recorder while exports are made | A recording then depends on the editor alone, and shows what the editor tells the API: a name and a page count |
| D3 | Any request to another host fails a scenario | It is the rule that outranks everything, watched from the first day |
| D4 | An account that is not confirmed cannot sign in. It is refused as a wrong password is, and sent its link again | The plan closes sign-up. Without this a stranger could sign up and then sign in, and learn from the second what the first no longer says ([ADR-0008](../adrs/0008-nobody-is-told-whether-an-address-has-an-account.md)) |
| D5 | Expected differences from the recorded API: sign-up and sign-in as in D4; the wording of `message`; the framework's own 400, 404, 413 and 429 in the shape of every other refusal; a download's `id` is a uuid; a field that is not known is refused | None of them is read by an editor that was open before the release ([ADR-0007](../adrs/0007-the-api-keeps-the-paths-shapes-and-reasons-of-0x.md)) |
| D6 | The site opens the editor with `/app?task=redact`, not with the name of a tool | A tool's name is the editor's own business and may change. A task is in links people share |
| D7 | A session no longer keeps the browser, the address and the last use that 0.x noted | Nothing read them. The privacy page says so with phase 5, and says too that addresses are counted for the limits and kept for up to about two hours |
| D8 | The import refuses a database that has an account, and has `--rehearse` | A second run would bring back whoever deleted their account since ([ADR-0010](../adrs/0010-accounts-are-copied-from-mysql-once-with-their-sessions.md)) |
| D9 | Mail over SMTP with a user name needs TLS | A password would travel in the open without it. Checked with a real email in phase 9 |
| D10 | Every process of the API's tests has a database of its own, `<TEST_DATABASE_URL>_<n>` | The suites empty the tables, and one after another they took twice as long |
| D11 | The wrapping of text, on the page and in the file, is one function (`document/domain/wrap.ts`) | Two that nearly agreed are how a text box came to look one way and download another |
| D12 | What is seen (`presentation`, `components`, `app`) is left out of the client's coverage gate until phase 4 | Phase 4 writes all of it again. Its tests come with it, and the exclusion goes |

## 4. Findings

What the baseline showed about the old app. A fix is listed as an expected difference where it is compared.

| # | Finding | What is done |
|---|---|---|
| F1 | Answers typed into a form are hidden in a rebuilt file (another PDF inserted, a blank page added) when the form's fields have a filled background: the values are painted on the page, and the original empty widgets are copied over them. Scenario `merge-form` | Fixed in phase 3, with a test |
| F2 | A multi-line field whose text size is automatic is written in very large type, and its later lines are cut off. Scenarios `forms-fill`, `forms-flatten` | Fixed in phase 3, with a test |
| F3 | On a page with a CropBox, what was added lands beside where it was placed. Scenario `cropped-source` | Fixed in phase 3, with a test (it was in the plan) |
| F4 | The settings that 0.x's server has name a port, and a level the new logger calls something else | The level is understood. The image sets its own port, which wins over the file: checked on the staging copy in phase 6 |
| F5 | The limits count the address that the one proxy before the API writes last | The staging copy's check asks for two visitors to be counted apart, in phase 6, and it is looked at on the server before 1.0.0 |
| F6 | A font the PDF brought along was used again for a second text without asking whether it has its letters | Fixed in phase 3, with a test |
| F7 | A page with a `/UserUnit` is shown larger by it, and what is added is not | A known limit, as in 0.x. Such files are plans and posters |
| F8 | A letter outside Western Europe's, such as "Ł", typed into a form made the download fail | Fixed in phase 3, with a test |
| F9 | A long text box wraps on the screen and was one line in the file, running off the page | Fixed in phase 3, with a test |
| F10 | The same failure as F8 for a watermark in a standard font | Fixed in phase 3, with a test |
| F11 | In a new file, and in the picture of a redacted page, an answered field lost its box | Fixed in phase 3, with a test |
| F12 | Smaller ones: a radio button chosen beforehand was not recognised; restyling a text used the toolbar's family; inserting a protected or damaged file failed without a word; no warning before unsaved work is lost; a box resized past its opposite edge slid away | Fixed in phase 3, with tests |
| F13 | A picture or a signature came out on its side and squashed on a page that is turned, by the file or in the editor | Fixed in phase 3, with a test. It turns with its page now, on the screen as well |
| F14 | A changed line could be missing from the download without a word: its page had been turned, or was still being read | Fixed in phase 3, with a test. A download reads what it needs first |
| F15 | After a turn was undone, the text of the page stayed where it had been. "Redact all" then covered the wrong place | Fixed in phase 3, with a test. "Redact all" also waits now until every page is read |

### For phase 9

The plan says that an editor open from before lets downloads through while the old API is stopped. It does not: an answer of 502 is read as "not signed in", so whoever has a tab open is asked to sign up and cannot download until the switch is made. The time between the two is therefore kept short, and the release says so.

## 5. How to run the baseline again

```sh
D=.data/parity-deps F=.data/baseline/fixtures
node scripts/parity/exports.mjs --deps $D --base http://localhost:5290 --adapter classic --fixtures $F --out .data/again/exports
node scripts/parity/compare-exports.mjs --deps $D --baseline .data/baseline/exports --candidate .data/again/exports
```

`.data/parity-deps` holds `playwright-core`, `pixelmatch`, `pngjs`, `pdf-lib`, `@cantoo/pdf-lib` and `@pdf-lib/fontkit`. The old app is its production build behind its own nginx file, on port 5290 (container `pdf-editor-old-web`); its MySQL is on port 3316 (container `pdf-editor-old-mysql`).
