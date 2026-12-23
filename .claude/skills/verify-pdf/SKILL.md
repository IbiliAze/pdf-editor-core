---
name: verify-pdf
description: End-to-end check of Eight Mile PDF in real Chrome. Use after changing text editing, rendering, fonts, page operations, images, forms, redaction, decorations or the export pipeline, or whenever unit tests can't show the downloaded PDF is right. Generates fixture PDFs, runs the editor and API, seeds a confirmed account, drives the editor with Playwright, and inspects the output with poppler.
---

# Verify a change end to end
Hub: [docs/README.md](../../../docs/README.md)

Unit tests prove the maths. This proves the file: a real browser edits a real PDF, the download passes the account gate, and the result is read back by poppler, which did not write it.

Work in a scratch folder outside the repository (`$SCRATCH` below). Nothing this makes is committed. Run the commands from the repository's root, with `mise exec --` in front where your shell does not have mise's tools.

## 1. Tools

- Google Chrome.
- poppler: `pdfinfo`, `pdftotext`, `pdftoppm`, `pdffonts` (`brew install poppler`).
- `playwright-core`, installed once in a folder of its own. It drives the Chrome you have, so it downloads no browser:

  ```sh
  export DEPS=$SCRATCH/deps && mkdir -p $DEPS && (cd $DEPS && npm init -y >/dev/null && npm i playwright-core)
  ```

## 2. Fixtures

```sh
node .claude/skills/verify-pdf/scripts/fixtures.mjs $SCRATCH
```

| File | What it exercises |
|---|---|
| `sample.pdf` | Three pages, the last landscape. Heading, four-line paragraph, table, a run rotated 90°, and a 9pt footnote on a tinted box |
| `embedded.pdf` | Non-standard TrueType faces embedded without subsetting, for font reuse and partial edits |
| `form.pdf` | Text, multiline, checkbox, radio group and dropdown fields, plus words to find and redact |
| `logo.png` | 200×200 with a transparent background, for placing images |

## 3. Run the API and the editor

Both run against a database of their own. First see that the ports are free: `lsof -i :5371 -i :5370`. Never stop a process that you did not start; take other ports. `APP_ORIGIN` has to be the editor's origin exactly, or the API refuses every write with 403.

```sh
pnpm packages:build && pnpm db:up
export DATABASE_URL=postgres://pdf_editor:pdf_editor@localhost:5438/pdf_editor_verify
docker compose -f docker-compose.dev.yml exec postgres createdb -U pdf_editor pdf_editor_verify   # once
pnpm db:migrate
PORT=5371 APP_ORIGIN=http://localhost:5370 SECURE_COOKIES=false MAIL_TRANSPORT=json pnpm api:dev > $SCRATCH/api.log 2>&1 & echo $! > $SCRATCH/api.pid
PORT=5370 API_URL=http://localhost:5371 pnpm client:dev > $SCRATCH/client.log 2>&1 & echo $! > $SCRATCH/client.pid
```

Go on once `curl -s localhost:5370/api/health` answers `{"ok":true,…}`. If it does not, read the two logs.

To begin again without accounts, `scripts/reset-db.mjs` drops that database and makes it anew. It takes no database whose name does not end in `_verify`.

## 4. A confirmed account

```sh
node .claude/skills/verify-pdf/scripts/seed-account.mjs > $SCRATCH/session.json
```

It writes a confirmed account and a live session into the database, and prints the cookie, the email and the password. Signing in through the page instead spends the limit of ten in fifteen minutes, and a run of 429s looks just like a broken app.

## 5. Drive the editor

`scripts/drive-example.mjs` opens a PDF, rewrites its first line and downloads the result. Copy it, extend it for the change you are checking, and run the copy:

```sh
cp .claude/skills/verify-pdf/scripts/drive-example.mjs $SCRATCH/drive.mjs
(cd $SCRATCH && APP=http://localhost:5370/app PDF=sample.pdf OUT=out.pdf node drive.mjs)
```

It fails on an error of the page or in its console, and on a request to another host. It leaves pictures beside the output. Open them and look.

Worth knowing when you extend it:

- Take controls by their role and name. On the page itself there are hooks: `[data-page]` is a page, `[data-line]` a line that can be edited, `[data-text-box]` a text box, `[data-handle]` a handle of what is selected, `[data-field]` a form field, `[data-insert-pdf]` the field for another PDF. In the panel `[data-bookmark]` is a bookmark.
- A page is drawn once `[data-page] canvas` is there. Its text can be edited once there is a `[data-line]`, which takes a moment longer.
- `scripts/parity/adapters.mjs` has a working gesture for every tool.
- **Download PDF** opens the dialog. The file comes from the dialog's **Download**, so wait for the download before you press it.
- On a Mac, select all is `Meta+A`.
- Some names stand on more than one button. Use `exact: true`, or look inside a dialog or a panel.

## 6. Read the output back

```sh
pdfinfo out.pdf                       # page count and size; complains about a broken xref
pdftotext -layout out.pdf - | head -40
pdffonts out.pdf
pdftoppm -r 72 -png out.pdf page      # then look at page-1.png
```

| Change | Evidence it worked |
|---|---|
| Text edit | The render shows the new text on the original baseline at the same size, with no trace of the old text. `pdftotext` finds the new text. It also still finds the old text, which is expected: covering is not removing. In `-layout` mode the two can come out interleaved on one line |
| Font reuse | For output from `embedded.pdf`, `pdffonts` lists the document's own font for the replacement text |
| Rotation | Edit the rotated run, and a run on a rotated page. The render shows each replacement at its run's angle |
| Pages | `pdfinfo -f 1 -l 99 out.pdf` lists every page's size and rotation, in the new order |
| Forms | Values appear in the render. Reloaded with pdf-lib, `getForm().getFields()` holds them. A flattened file has no fields and still reads cleanly |
| Redaction | `pdftotext` output has no match for the redacted words, and that page renders as a single image |
| Password | `pdftotext out.pdf -` refuses to open it, and `pdftotext -upw <password> out.pdf -` succeeds |
| Notes and links | Reloaded with pdf-lib, the page's `/Annots` contain `/Text` and `/Link` subtypes |

Treat any `Syntax Error` or `Invalid XRef` line from a poppler tool as a failure,
even when it exits 0.

## 7. All tools at once

`scripts/parity/exports.mjs` puts 29 scenarios through the editor, a tool or a kind of file each, and `compare-exports.mjs` compares the text, the fonts, the structure and the picture of what comes out with a recording. Make one before your change and one after it. [The plan's status](../../../docs/plans/PLAN-megalife-structure-STATUS.md) says how they are run. What is different has to be what you meant to change.

## 8. Clean up

Stop the two servers that you started, by their ids: `kill $(cat $SCRATCH/api.pid $SCRATCH/client.pid)`. The database can stay.
