# STATUS: pdf-editor in megalife's structure
Hub: [docs/README.md](../README.md)

This file records what has happened to [PLAN-megalife-structure.md](PLAN-megalife-structure.md), session by session. Where the plan and the code disagree, the code wins, and this file says so.

Last updated: 2026-12-23, session 5.

The owner has reviewed phases 4 to 8 and the features, and released them on 2026-12-23. They were committed together that day, by area and not by phase.

## 1. Phase board

| # | Phase | State | Notes |
|---|---|---|---|
| 0 | Repositories and baseline | done (session 1) | Four repositories in a GitLab group of their own, each mirrored on GitHub (core public, the suites private). The old app in a worktree beside this checkout (`../.old-app`, `a2066e1`) with a MySQL of its own; both are gone since, and §5 makes them again. The recorders are in `scripts/parity/`, what they recorded in `.data/baseline/` (git-ignored). See §2 and §4. |
| 1 | Skeleton | done (session 1) | The workspace, `packages/contracts`, `packages/tokens`, `configs/`, nine records, the hub and its checker. The test of the import banners lives in `apps/api`, so it comes with phase 2. |
| 2 | API | done (session 2) | `apps/api`: the kernel, four contexts, the commands, the account import. Its answers match 0.x's but for a list of differences that are meant, each with why (`scripts/parity/expected-api.json`). The import was rehearsed from a MySQL that 0.x itself had filled. See §2. |
| 3 | Editor engine | done (session 3) | `apps/client`: eleven contexts that plug into one registry, with the look of 0.x. The recorded exports match but for five that are meant to differ, each with why (`scripts/parity/expected-exports.json`). See §2 and §4. |
| 4 | Editor look | done (session 4) | Theme, shell, panels, dialogs, account pages and the phone's layout. The gate is green and the review's findings are fixed. The owner has looked at it running and approved it. See §2 to §4. |
| 5 | Site | done (session 5) | `apps/site`: the home page, five task pages, three legal pages, the public changelog, the way in for old addresses, and a drop zone that hands a file to the editor inside the browser. Titles, canonicals, structured data and the site map equal 0.x's (`scripts/parity/expected-site.json`). See §2 to §4. |
| 6 | Deploy | done (session 5), as far as it can be without the server | One image, its stack, nginx's conf, the sealed copy, the pipeline, the move of the accounts and the ways back, four runbooks. Not tried: a real Swarm, a build for amd64. See §2 and §4. |
| 7 | Suites | done (session 5); two of their runs are left to the pipeline | Three private repositories beside this one. `qa`: every tool with the downloaded PDF read back, the phone, the keyboard and axe, accounts through Mailpit, and one test that watches the network for the words of a document. `dast`: 106 checks. `load`: five kinds of run, of which only the small one has been tried, because the others want a quiet machine. `qa` and `dast` ran on the image with the features. The accessibility tests and `load` did not: the owner left them to the pipeline on 2026-12-23. There both only report and hold up no release, so somebody has to read what they say before 1.0.0 goes live. |
| 8 | Docs and clean-up | done (session 5) | `CONTRIBUTING`, `SECURITY`, `README`, the changelog, the runbooks and the verify-pdf skill describe what is there. The old app has left the tree; it is in the history, at `a2066e1`. |
| 10-13 | The eight feature sets | done (session 5); reviewed by the owner on 2026-12-23 | All of them go into 1.0.0, so they come before phase 9 (D23): autosave and recent documents, the palette, stamps, Bates numbers and redacting by kind; cropping, sheets, bookmarks and measuring; other kinds of file, compression and details; recognising text; comparing; the form builder; comments. Seven more task pages on the site. See §2 for what was run, and phase 7 for what was not. |
| 9 | 1.0.0 | done (session 5) | Live since 2026-12-23, 13:35 UTC. The three suites and the image passed the whole pipeline, the owner gave the go, and the accounts were moved: 11 of them with 17 sessions and 49 downloads, the same numbers as in the rehearsal, and 7 seconds between 0.x's API stopping and the switch. Both services of 0.x and its MySQL stay until 1.1.0 |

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
| 2 | `/code-review high` of the phase | 8 findings. 7 were in the new code and are fixed, each with a test that failed first; one is about the flow, and the owner decided that it stays as it was |
| 2 | `scripts/parity/accounts.mjs`: five people sign up with 0.x, are imported, and use 1.0.0 | 4 accounts (one had left), 7 sessions, 2 links, 2 downloads. Rehearsal, import, and a second import that is refused. Their sessions, passwords and links all work |
| 3 | `pnpm client:test` | 500 tests; 99 % of lines, 95 % of branches, 96 % of functions, without what is seen (D12) |
| 3 | `scripts/parity/exports.mjs` against the new editor, under the content security policy it will have, compared with the old | 29 scenarios: 24 the same, 5 different as listed in `expected-exports.json`, each looked at by eye |
| 3 | `/code-review high` of the phase | 9 findings, all real and all fixed, each with a test that failed first. 4 came with the move (typing a password, the colour of shapes, Find losing its place, unsaved work); 5 are 0.x's own (F13 to F15). Tried again in Chrome afterwards |
| 4 | `pnpm client:test` | 839 tests; 99 % of lines, 96 % of branches, 98 % of functions, with everything that is seen counted (D12) |
| 4 | `pnpm test:cov`, with a real Postgres | 43 tests of the packages, 280 of the API, and the one that is skipped outside CI |
| 4 | `scripts/parity/exports.mjs` through the new look, under the content security policy, compared with the old | 29 scenarios: 24 the same, and the same 5 different as in session 3 |
| 4 | The editor in Chrome, looked at | Light and dark at 360, 820, 1280 and 1920 px; the sidebar open and folded; every panel, dialog and sheet; the three levels of transparency. Not looked at: Safari and Firefox |
| 4 | `/code-review high` of the phase | 8 findings, all in the new code and all fixed, each with a test that failed first. The worst: the first signature drawn on the pad came out stretched and cut off, because the dialog is put in the page later than the pad was sized. 7 were seen in Chrome before and after; the eighth, an email sent again that opened a closed dialog, by its tests |
| 5 | `pnpm client:test` | 890 tests; 99 % of lines, 96 % of branches, 98 % of functions |
| 5 | `pnpm site:test` | 353 tests; 100 % of lines, 97 % of branches, 98 % of functions |
| 5 | `pnpm test:cov`, with a real Postgres | 43 tests of the packages, 287 of the API, and the one that is skipped outside CI |
| 5 | `scripts/parity/site.mjs` against the new site, compared with the old | The recordings match, but for what `expected-site.json` lists |
| 5 | `scripts/parity/exports.mjs` after the repairs to *Redact all* and to forms | 29 of 29 match, with the same 5 different as in session 3 |
| 5 | Where each letter is, on nine real files (Chrome, Quartz, Word; Latin, Hebrew, Arabic) | 38,532 of 38,532 pieces of text agree letter by letter |
| 5 | *Redact all* in Chrome with six fonts, on a page of two units, over a raised piece of type and one at an angle, looked at | Every letter covered |
| 5 | `/code-review high` of phase 5 with the repair of *Redact all* | 6 findings, all real and fixed, each with a test that failed first |
| 5 | The deploy's tests: `deploy/ci/*.test.sh`, `deploy/nginx/test/*.sh`, `deploy/check-settings.test.mjs`, shellcheck, Semgrep | All exit 0 |
| 5 | GitLab's own check of `.gitlab-ci.yml` | Valid. No pipeline has run |
| 5 | `/code-review high` of phase 6 | 12 findings, all real and fixed (F24 to F26 and D20 to D22 have the ones worth knowing). The new parts have tests: a cancelled switch, a conf that nginx refuses without a word, a database that is away |
| 5 | `/code-review high` of the client and the API since phase 4 | 5 findings, all real and fixed (F29 to F31), each with a test that failed first |
| 5 | `pdf-editor-dast` on the release image | 106 checks, none failed or skipped; its own gate: 262 tests |
| 5 | `pdf-editor-qa` on the release image | 240 tests of every tool and page: one failed (F32), one is for the live site alone. 35 of accessibility: none failed. Its own: 64 |
| 5 | `/code-review high` of autosave, the palette, stamps, Bates numbers and redacting by kind | 13 findings, all real. 12 are fixed, each with a test that failed first; the last was the legal pages, which were being written |
| 5 | `/code-review high` of cropping, sheets, bookmarks, measuring, other kinds of file, compression, details and the form builder | 10 findings, all real (F36 has the ones worth knowing) |
| 5 | `scripts/parity/exports.mjs` with the features in, before recognition, comparing and comments were done | 29 of 29 match, 7 different as listed in `expected-exports.json`. The two new ones: bookmarks come along, and a file with a password names this editor as what wrote it |
| 5 | Recognising text in Chrome under the content security policy: seven sheets, straight, leaning, turned, cropped and on their side | 1,875 words, 1,873 of them right, each over its own ink. The 121 that were redacted and measured are covered whole, also in a file that was saved and opened again. Nothing was asked of another host. The sheets were made for this; no real scan or photo was tried |
| 5 | `/code-review high` of recognising text, and of how recognised words are found and redacted | 8 findings, most of them about words that would have stayed readable or gone unmentioned (F41) |
| 5 | `/code-review high` of comments and of other programs' marks on sheets | 14 findings. Most were about words of a comment that stayed in the file by a way nobody had thought of, or typed words that went missing without a word (F42) |
| 5 | `/code-review high` of forms, radio buttons, duplicated pages and the repairs before it | 9 findings, all real (F48) |
| 5 | `/code-review high` of comparing, and of layers that are off | 18 findings (F49) |
| 5 | `scripts/parity/exports.mjs` with all eight feature sets in, before the last repairs of comparing and forms | 29 of 29 match, 11 different as listed in `expected-exports.json`. The four new ones: pages that share a font share it in a new file too. The three files with a form were looked at |
| 5 | `/code-review high` of the repairs that followed the reviews, three times | 7, 9 and 5 findings. All but those about comparing are fixed, each with a test that failed first |
| 5 | `pnpm client:test` with all eight feature sets in | 3,239 tests, none skipped; 99.7 % of lines, 97 % of branches, 99 % of functions. Comparing is changed once more after this |
| 5 | `pnpm test:cov`, with a real Postgres, after the features | 43 tests of the packages at 100 %, 286 of the API at 99 % of lines and 98 % of branches, and the one that is skipped outside CI |
| 5 | `pdf-editor-qa` on an image with the features that were done by 02:00, before the repairs | 320 tests of every tool and page: five failed, each written for a fault that a review had found and that was repaired after that image. 50 of accessibility: ten failed, for two faults (F50) |
| 5 | `/code-review high` of the last repairs, three times: what is not comparing, and twice how comparing hides what is redacted | 6, 12 and 14 findings, all fixed, each with a test that failed first (F49, F53, F54) |
| 5 | `neverQuoted.test.ts` by hand: documents rolled at random in five layouts, of which one is redacted | 180,000 in the last three rounds, for the rule that no redacted word is quoted. Two failed that are not repaired: both quote a new word of the other file near a redacted one, and no redacted word (see what comparing does not do, in §4). The two weaker rules, that other changes are still listed and that the list does not depend on what is redacted, were said here to fail about once in 5,000; counted again it is once in some 700 documents, nearly always with two columns, because too much is hidden |
| 5 | The same after the last repairs | 45,000 documents for the first rule: no redacted word quoted, and twice a new word of the other file, both in two narrow columns. Before that it had found a foot whose redacted address was kept without being told: repaired, and that document is in the test now. The weaker rules, on 9,000 documents: 13 fail, the same 13 as before the repairs |
| 5 | `scripts/parity/exports.mjs` on the last tree | 29 of 29 match, the same 11 different as listed in `expected-exports.json` |
| 5 | `pnpm test:cov` and `pnpm site:test` on the last tree | 43 tests of the packages, 286 of the API and the one that is skipped outside CI, 503 of the site; all measures above 97 % |
| 5 | `pnpm client:test` on the last tree | 3,398 tests in 248 files, none skipped; 99.7 % of lines, 97.3 % of branches, 99.3 % of functions |
| 5 | `pdf-editor-qa` on the image before the last repairs of comparing | 409 tests: none failed, one is for the live site alone. Its own: 79. Accessibility has no result: the disk of the machine was full |
| 5 | `CompareTest`, `RedactionTest` and `PrivacyTest` of `pdf-editor-qa` on the image with those repairs | 30 tests, none failed |
| 5 | `pdf-editor-dast` on the image before the last repairs of comparing | 106 checks and 2 of the logs, none failed or skipped |
| 5 | `/code-review medium` of what was repaired after the third review of comparing | 10 findings. Nine are fixed, and one slip in those repairs, each with a test that failed first (F49). The tenth is a limit that was known: see what comparing does not do, in §4 |
| 5 | `pdf-editor-load`, its own tests | 317 tests. With twelve task pages the way it spread its visits would have left four of them out; it takes them in turn now |
| 5 | The DAST suite on the sealed copy: `pnpm dast` | 106 checks, none failed, none skipped; its known failures are an empty list. Its own gate: 262 tests, 99 % of lines and 98 % of branches, all 13 operations of the API named by a check |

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
| D12 | What is seen (`presentation`, `components`, `app`) is left out of the client's coverage gate until phase 4 | Phase 4 writes all of it again. Its tests come with it, and the exclusion goes. It went, in session 4 |
| D13 | The phone's bar has five tabs, one more than in the plan: Tools, Pages, Style, Find, Document | Watermark, page numbers and the form's fields need a place on a phone as well |
| D14 | "Report a problem or idea" opens the public repository's issues on GitHub, from the sidebar, the phone's Tools sheet and Help | The owner asked for it. The forms say that everything there is public, that no private PDF belongs in it, and that a weakness goes by email. They appear once 1.0.0 is on `main` |
| D15 | The recorder of exports waits for exact sizes and asks for reduced motion | Two differences it showed were its own: a rounded zoom, and a dialog still moving |
| D16 | A size of type is shown and taken in tenths | 0.x showed 11.7 as 12, and a 10.5 that was typed as 11 |
| D17 | Links between the public pages are not fetched ahead | Next fetches every page a link in sight leads to. A reader of one page then made ten requests, for pages that load in a blink |
| D18 | "Open editor" in the header of the public pages is a quiet button | The main action of those pages is the drop zone, and there is one main button in a view |
| D19 | The runbooks about the server are here and not in a private wiki. They name CI variables and never their values | A release cannot be read about in one place and run from another ([ADR-0006](../adrs/0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md)) |
| D20 | The container is healthy while the database is away | The pages and the editor work without it. Swarm would have stopped them, and waited for the database before it started them again |
| D21 | 0.x's API runs again after the accounts have been moved, with nobody sent to it | 0.x's static service, which open tabs still need, looks its name up as it starts |
| D22 | What a document may need is loaded two seconds after it is opened | A release takes the files of the one before away. Somebody who then asked for a password had unsaved work and no way to save it |
| D23 | One release. The features planned as 1.1.0 to 1.4.0 are part of 1.0.0 | The owner decided so on 2026-12-22. What the plan and the runbooks keep "until 1.1.0" (the services of 0.x, its files, the way back) stays until the release after this one, whatever its number |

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
| F7 | A page with a `/UserUnit` is shown larger by it, and what is added is not | A known limit, as in 0.x, for what is added. Changed text of the page is right since F31. Such files are plans and posters |
| F8 | A letter outside Western Europe's, such as "Ł", typed into a form made the download fail | Fixed in phase 3, with a test |
| F9 | A long text box wraps on the screen and was one line in the file, running off the page | Fixed in phase 3, with a test |
| F10 | The same failure as F8 for a watermark in a standard font | Fixed in phase 3, with a test |
| F11 | In a new file, and in the picture of a redacted page, an answered field lost its box | Fixed in phase 3, with a test |
| F12 | Smaller ones: a radio button chosen beforehand was not recognised; restyling a text used the toolbar's family; inserting a protected or damaged file failed without a word; no warning before unsaved work is lost; a box resized past its opposite edge slid away | Fixed in phase 3, with tests |
| F13 | A picture or a signature came out on its side and squashed on a page that is turned, by the file or in the editor | Fixed in phase 3, with a test. It turns with its page now, on the screen as well |
| F14 | A changed line could be missing from the download without a word: its page had been turned, or was still being read | Fixed in phase 3, with a test. A download reads what it needs first |
| F15 | After a turn was undone, the text of the page stayed where it had been. "Redact all" then covered the wrong place | Fixed in phase 3, with a test. "Redact all" also waits now until every page is read |
| F16 | Typing "24" as a font size gave 44: each key was corrected to the smallest size that is allowed before the next one came | Fixed in phase 4, with a test. A number is corrected when the field is left |
| F17 | While a paragraph was typed in, its last line was hidden once the text wrapped further than before | Fixed in phase 4, with a test |
| F18 | A checkbox of a form was read out as "✓", and an empty one as nothing | Fixed in phase 4, with a test. It has the field's name |
| F19 | After a choice in a form's list was undone, the page went on showing it, though the document no longer had it | Fixed in phase 4, with a test |
| F20 | The first Undo after writing a note did nothing, and reading a note without changing it added such an empty step | Fixed in phase 4, with a test |
| F21 | A link to a page that was then deleted was saved again with that page while its dialog showed the first one, and the file had no link. A signature picture that could not be read was refused without a word | Fixed in phase 4, with tests |
| F22 | "Redact all" could leave the first or the last letter of a word to be read. Where the letters are was worked out from the widths of a stand-in font, and with a font as narrow as Impact or as wide as Verdana it was off by a letter. The box that somebody drew by hand was always right | Fixed in session 5, with tests. Each letter's place is now read from the page as pdf.js draws it, and taken only when the letters agree one by one. Where they do not, the whole piece of text is removed. Tried with six fonts in Chrome, and on 38,532 pieces of text in nine files of different makers: all were placed exactly |
| F23 | Flattening a form lost ticks whose pictures stand in an object of their own, drew boxes that were not there, brought hidden fields to light, and gave the file back unflattened, without a word, when one box had no picture. An answer ignored a size that the form sets for all its fields | Fixed in session 5, with tests. The QA suite found it |
| F24 | A file with a password was said to have another one, and a restricted file was taken for an open one and came out garbled, when the part of the editor that unlocks could not be loaded | Fixed in session 5, with tests. It is now said as what it is |
| F25 | nginx takes a conf that its own test has passed, and may still refuse it as it loads it, telling only its log | The switch looks whether new workers have started, and puts the conf before back if not. Tried on a real nginx |
| F26 | A `#` in a value of 0.x's env file was part of it. The new version would read it as the beginning of a comment | Refused by name before a deploy changes anything |
| F27 | The buttons of a radio group had one name between them, the button that takes a colour from the screen had none, and a document without a form could not be scrolled with the keyboard | Fixed in session 5, with tests. The QA suite found it |
| F28 | An address that cannot be decoded was answered in the framework's own words; a download's numbers were taken as text; Next's server for pictures was open though no page uses it | Fixed in session 5, with tests. The DAST suite found it |
| F29 | The places of the letters (F22) could be missing for a font that the browser had not loaded yet, and *Redact all* then took the whole piece of text away instead of the word. A piece that begins with a narrow letter could take the last letter of the piece before for its first | Fixed in session 5, with tests that failed first. The editor waits for the fonts, and takes the glyph that lies nearest |
| F30 | Flattening a form lost a tick that only the field's value told of, and dropped an answer that could not be drawn, without a word | Fixed in session 5, with tests that failed first. A form with such an answer is not flattened, and the editor says which field it is |
| F31 | On a page with a `/UserUnit`, changed text was covered and set at twice its size and away from its place | Fixed in session 5, with tests that failed first |
| F32 | When a font did not arrive during a download, the file was written without the words that were set in it, and the editor said that it was downloaded. Any other thing that could not be written was left out just as quietly | Fixed in session 5, with tests that failed first. Without a font there is no file, and the editor says to try again. Of anything else that is missing it names the page. The QA suite found it |
| F33 | A letter that the chosen font lacks was an empty box in the file, or was left out | Fixed in session 5, with tests that failed first. A font like it that has the letter is taken, and what none has is named |
| F34 | Find and *Redact all* did not look into the answers of a form | Fixed in session 5, with a test that failed first. The whole field is marked. The QA suite found it |
| F35 | A file that had a password lost its title and its author, because the library that unlocks it forgets where they are | Fixed in session 5, with tests that failed first |
| F36 | A page that was cropped and redacted became a picture of the whole page, with what was cropped off behind its window. A bookmark whose name was opened and left as it was counted as typed here, and so went into a redacted file. A field that was taken away stayed on a copy of its page, and in the XFA part of an old form. A new field took its name from words that a white-out hides | None of it was ever released. Found by the review of the features, each repaired with a test that failed first |
| F37 | A page that is cropped keeps what is cut off, and so does one that a file brought cropped. Find does not reach what a file brought cut off | Meant: cropping hides. When something in the document was redacted, the download names such pages |
| F38 | A browser that guards against being followed hands out noise or white in place of what was drawn, and a page that is made a picture would be that | Refused in session 5: the download stops and says why |
| F39 | pdf.js joins the level words that lie over a leaning scan into one level piece. A redaction by it lay beside the words of a searchable scan, ours or another program's | Fixed in session 5, with a test that failed first, before recognising text was released |
| F40 | In a scan one digit is easily misread, and then a card number or an IBAN fails its own sum and was not found by kind | Fixed in session 5, with tests that failed first. In recognised text they are told by how they are printed |
| F41 | Pages of a file that was still being added could go into a document that was opened meanwhile. In recognised text the beginning of one number could be taken for that of another, and the end of the second stayed readable | Fixed in session 5, with tests that failed first |
| F42 | The words of a comment lie in a file in more places than one: its window, its drawing, a second copy of its page behind a link, an attachment, a second entry of the same comment | Repaired in session 5, before comments are released, with tests that failed first |
| F43 | An older answer to "what is kept" could come after a newer one, and the list of recent documents then showed what was no longer so. A test that failed now and then on a busy machine had it right | Fixed in session 5, with a test that failed first |
| F44 | A radio button was chosen by its place. In a group that runs over pages that were moved, and in one with two equal labels, too few labels, a hidden button or one without a picture, the file had another button on than the screen | Fixed in session 5, with tests that failed first: 17 shapes of groups in four orders of pages, each button chosen and the file compared with the screen. The public changelog asks people to look at such files |
| F45 | A duplicated page kept the answers that the form had before | Fixed in session 5, with tests that failed first. Its boxes belong to the form's own fields now. A signature belongs to one place, so the copy has none, and that is said |
| F46 | A page that was put into a new file brought along, unseen, a copy of every page its links lead to. Links then led to the copy and not to the page, the file was several times larger, and what was taken off a page was still on its copy | Fixed in session 5, with tests that failed first. A file of five pages had seventeen in it |
| F47 | A layer that is off when a document is opened was seen in every file that was written anew, and in the picture of a redacted page. Its words were in text and Markdown files | Fixed in session 5, with tests that failed first. In a redacted document the layers lose their names |
| F48 | An answer that could not be written into a form was left out without a word, a field was named after words that a covering or a crop hides, and two pages that share one list of annotations changed together. Find and *Redact all* did not reach the answer of a field that is hidden, is on a layer that is off, or has no name | Fixed in session 5, before the form builder is released, with tests that failed first. What stays: a field in the form's list without any box is found by nobody, and is gone from every file that is written anew |
| F49 | Comparing could quote words that lie under a redaction when the pages of the two files did not pair, or when two words beside it had changed their colour. It missed some changes without a word, and kept a document open when it was closed too early | Fixed in session 5, before comparing is released. How it hides words was written anew: a word that is redacted keeps its spelling in one class that gives it to nobody (`compare/domain/hidden.ts`), and what the other file has for it is taken out before anything is said (`covered.ts`). A second review then found eleven ways in which a redacted name or number could still be known when the other file writes it differently ("98,417" and "98,417.00", "Smith" and "Smiths", an account number in groups, a name parted at the end of a row). Each is fixed with a test that failed first (`saidOtherwise.test.ts`, `redactedPages.test.ts`), and so are the fourteen of a third review: sums with other pence, numbers that are part of a longer one, titles and initials, and new sentences that went without a word because something redacted was in them. A fourth review found nine more, some of them made by those repairs: "98.50" that was taken for 985, a count and a price in two cells that were taken for one sum, the rest of a name behind "& Co.", a cell that goes on in the row below, and letters that a font does not know. On a page with a redaction letters and lines were called different that were only drawn as a picture; that is repaired, too. `neverQuoted.test.ts` rolls documents to look for more |
| F50 | The list of tools could not be scrolled from the keyboard before a document was open, and the button that folds a bookmark was 22 px wide. The files in a zip were called after the document and not after what was typed | Fixed in session 5. The QA suite found them |
| F51 | A half-written answer to a comment was posted when somebody looked at another tab | Fixed in session 5, with tests that failed first. It stays a draft now, which is kept with its document in the browser and goes along in a download |
| F52 | In a window lower than some 744 pixels the whole editor could be scrolled a little way, because the names of the tools that only a screen reader hears stood under it. The warning of a redaction in the download dialog was squashed to a strip once the dialog was full | Fixed in session 5. The QA suite found the second. `theme/scrolling.test.ts` holds both for every stylesheet, and every command was run in a low window and on a phone's size to look for more |
| F53 | Two tables with one heading on two pages became one in the CSV, whatever stood between them, and an answer to a comment or in a form did not count as an edit in the bar | Fixed in session 5, with tests that failed first. A review found that the first repair still joined tables under titles such as "Table 1" and "Table 2" and parted one that says "Continued on next page"; both are repaired. Tables of two files are never joined. Where a title cannot be told from the head of a page, they stay two |
| F54 | *Highlight all* drew over a field that nobody sees when it had no name either, a comment that was only opened was called unfinished, and one that was removed counted as an edit for each of its replies | Fixed in session 5, with tests that failed first |

### What comparing does not do

It hides rather too much beside a redaction than a word too few. What follows from that, and what else is known:

- New text right beside a redacted place may count as redacted, and then the list says only that the place was not compared. A new sentence behind a redacted "Ltd.", "Co." or "p.m." is told when it begins with a word that is nobody's name, such as "The" or "It", and else it is taken for the rest of what was redacted.
- In a few layouts, mostly of two columns, a change near a redaction is not listed for the same reason.
- A redacted paragraph that the other file has in another place, and so changed that no three words in a row are left, is not known again. In a table that goes for each row by itself.
- Where narrow columns are read in the wrong order, a name that the other file has beside a redaction may be listed like any other new word. Documents rolled at random show it about once in 50,000.
- A line through a small part of a word that is parted at the end of a row is not listed. Neither is a thin one that runs along the bar of an "a" or an "e".
- A file whose letter table is wrong may draw an "8" and call it a "3". In small type the picture of the word often does not show it.

### From phase 9

- The first run of the new pipeline found three tests that leaned on the machine they were written on: a database that another test had made, the fonts of the system, and what `localhost` is in a container. It also found that a search of a page with thousands of alike findings took time with their square. All four are repaired, with the failure seen first.
- `test:client` failed once in the release's own pipeline, by 7 ms of a limit of 2,000, and passed when it was started again on the same tag. The tests of long lines now measure how the work grows (`fairWork` in `apps/client/src/test/work.ts`). That commit came after the tag.
- `qa:e2e` on the live site: 208 tests, of which 6 failed, in 4 checks. Everything a visitor uses passed: signing in, the editor, the phone's layout, the API, the public and the legal pages. Three failures are Cloudflare's own time for keeping pictures and scripts in the browser, which it puts in the place of nginx's; one is an error page that 0.x's static files answer with; and two are tests of the network watcher itself, which see Chrome's own requests on a machine that has the internet. The first three are gone since a rule in Cloudflare of the same day ([release](../runbooks/release.md)), the last two with a repair of the suite, and the page of 0.x's with 1.0.2, on which all 208 pass.
- 1.0.2 is live since 2026-12-23, 15:51 UTC. 1.0.1 was tagged and never deployed. `dast:staging` stopped it: our own answer for a missing file of 0.x's was called a script when its address ended in `.js`.
- From 1.0.2 the pipeline has no `accounts:move` and no `accounts:back`. The second is still in the pipeline of `v1.0.0`, as the way back until 1.1.0 ([first-deploy](../runbooks/first-deploy.md)). What copied the accounts (`apps/api/src/db/legacy`, `pnpm accounts:import`, the `DB_*` settings) goes with 0.x, in 1.1.0.
- Not checked yet: Safari and Firefox, a real screen reader, a real telephone, Acrobat, and real scans.

## 5. How to run the baseline again

The old app and its containers were removed once 1.0.2 was live. It is the commit `a2066e1`. From this repository's root, this makes it again beside the checkout and serves its production build, behind its own nginx file, on port 5290:

```sh
git worktree add --detach ../.old-app a2066e1
(cd ../.old-app && mise trust && mise install && mise exec -- npm ci && mise exec -- npm run build)
docker run -d --rm --name pdf-editor-old-web -p 127.0.0.1:5290:80 --add-host pdf-editor-api:127.0.0.1 \
  -v "$PWD/../.old-app/dist:/usr/share/nginx/html:ro" -v "$PWD/../.old-app/nginx:/etc/nginx/conf.d:ro" nginx:1.27-alpine
```

Then record it, and compare:

```sh
D=.data/parity-deps F=.data/baseline/fixtures
node scripts/parity/exports.mjs --deps $D --base http://localhost:5290 --adapter classic --fixtures $F --out .data/again/exports
node scripts/parity/compare-exports.mjs --deps $D --baseline .data/baseline/exports --candidate .data/again/exports
```

`.data/parity-deps` holds `playwright-core`, `pixelmatch`, `pngjs`, `pdf-lib`, `@cantoo/pdf-lib` and `@pdf-lib/fontkit`. To record its API as well (`scripts/parity/api.mjs`), it needs its MySQL, on port 3316. That one keeps its data in memory, so it always starts empty:

```sh
docker run -d --rm --name pdf-editor-old-mysql -p 127.0.0.1:3316:3306 --tmpfs /var/lib/mysql \
  -e MYSQL_ROOT_PASSWORD=old -e MYSQL_DATABASE=pdf_editor_old \
  mysql:8.0 --character-set-server=utf8mb4 --collation-server=utf8mb4_0900_ai_ci
```

Take all of it away again:

```sh
docker stop pdf-editor-old-web pdf-editor-old-mysql
git worktree remove ../.old-app
rm -rf .data/again
```
