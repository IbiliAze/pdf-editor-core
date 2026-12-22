# STATUS: pdf-editor in megalife's structure
Hub: [docs/README.md](../README.md)

This file records what has happened to [PLAN-megalife-structure.md](PLAN-megalife-structure.md), session by session. Where the plan and the code disagree, the code wins, and this file says so.

Last updated: 2026-12-22, session 1.

## 1. Phase board

| # | Phase | State | Notes |
|---|---|---|---|
| 0 | Repositories and baseline | done (session 1) | Four repositories in a GitLab group of their own, each mirrored on GitHub (core public, the suites private). The old app in a worktree beside this checkout (`../.old-app`, `a2066e1`) with a MySQL of its own. The recorders are in `scripts/parity/`, what they recorded in `.data/baseline/` (git-ignored). See §2 and §4. |
| 1 | Skeleton | next | |
| 2 | API | | |
| 3 | Editor engine | | |
| 4 | Editor look | | Stops for the owner to look at it running |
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
| 1 | `scripts/parity/api.mjs` against the old API, twice | 68 answers, 8 limits, 8 mails; the recordings match |
| 1 | `scripts/parity/site.mjs` against the old production build, twice | 9 pages, 7 files; the recordings match |
| 1 | `scripts/parity/screens.mjs` | 38 of 38 pictures taken cleanly (19 views, desktop and phone) |

## 3. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | The golden set is recorded through the editor's own buttons, at page coordinates, with the names of the controls in `adapters.mjs` | The look changes in phase 4 and the scenarios must not |
| D2 | The account API is answered by the recorder while exports are made | A recording then depends on the editor alone, and shows what the editor tells the API: a name and a page count |
| D3 | Any request to another host fails a scenario | It is the rule that outranks everything, watched from the first day |

## 4. Findings

What the baseline showed about the old app. A fix is listed as an expected difference where it is compared.

| # | Finding | What is done |
|---|---|---|
| F1 | Answers typed into a form are hidden in a rebuilt file (another PDF inserted, a blank page added) when the form's fields have a filled background: the values are painted on the page, and the original empty widgets are copied over them. Scenario `merge-form` | Fixed in phase 3, with a test |
| F2 | A multi-line field whose text size is automatic is written in very large type, and its later lines are cut off. Scenarios `forms-fill`, `forms-flatten` | Fixed in phase 3, with a test |
| F3 | On a page with a CropBox, what was added lands beside where it was placed. Scenario `cropped-source` | Fixed in phase 3, with a test (it was in the plan) |

## 5. How to run the baseline again

```sh
D=.data/parity-deps F=.data/baseline/fixtures
node scripts/parity/exports.mjs --deps $D --base http://localhost:5290 --adapter classic --fixtures $F --out .data/again/exports
node scripts/parity/compare-exports.mjs --deps $D --baseline .data/baseline/exports --candidate .data/again/exports
```

`.data/parity-deps` holds `playwright-core`, `pixelmatch`, `pngjs`, `pdf-lib`, `@cantoo/pdf-lib` and `@pdf-lib/fontkit`. The old app is its production build behind its own nginx file, on port 5290 (container `pdf-editor-old-web`); its MySQL is on port 3316 (container `pdf-editor-old-mysql`).
