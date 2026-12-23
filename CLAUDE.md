@AGENTS.md
Hub: [docs/README.md](docs/README.md)

# Claude Code notes

Everything above applies. This page adds what is particular to working here with Claude Code.

## Where things stand

The rebuild is live since 2026-12-23, and `/api/health` of the site says which release. [The status of the rebuild](docs/plans/PLAN-megalife-structure-STATUS.md) says what was done, what was measured and what is known to be missing, and [the plan](docs/plans/PLAN-megalife-structure.md) is what the owner approved.

- A push to `main` is checked. Only a release's tag deploys ([release](docs/runbooks/release.md)).
- `origin` pushes to GitLab and to GitHub, where this repository is public. What repairs a weakness that is still live goes to GitLab alone, by its address, until the release that repairs it is out.
- Both services of 0.x and its MySQL stay until 1.1.0, for the way back in [first-deploy](docs/runbooks/first-deploy.md).

## Traps that have already cost time

- **Text editing never rewrites content streams.** It covers the old run with a
  rectangle in the sampled background colour and draws the replacement at the
  run's original baseline and angle (`apps/client/src/modules/text/infrastructure/drawEdits.ts`). The
  covered text is still in the file. Only redaction removes content.
- **pdf-lib writes every object it has loaded**, referenced or not. A redacted
  page must be a fresh page holding a raster in a rebuilt document. Copying the
  original page would leak what was redacted.
- **`copyPages` drops the AcroForm, outlines and metadata.** That is why
  `chooseStrategy` keeps single-source, unredacted exports in place.
- **pdf.js only puts fonts in `page.commonObjs` after `getOperatorList()`**, and each only when the
  browser has loaded it, which may be later. `operatorsOf` waits for them: ask through it. pdf.js keeps
  their bytes only with `fontExtraProperties: true`. Skip any of it and real font names, embedded-font
  reuse and the places of the letters silently disappear.
- `@pdf-lib/fontkit` has only a default export: `import fontkit from '@pdf-lib/fontkit'`.
- `fontUsable` must check every character, spaces included. Subset fonts often
  lack a space glyph and draw `.notdef` boxes.
- pdf.js reports `maxLen: 0` for a text field with no limit. Passed on as
  `maxlength`, it makes the field reject every keystroke.
- pdf.js knows a radio button by the name of its on-state, and pdf-lib selects by `/Opt` label. Labels
  may be there twice, and a button's place on the pages is not always its place in the list.
  `selectRadio` goes by the on-state alone.
- **pdf.js tells how long a piece of text is, and not where in it a letter is.** An estimate
  from a stand-in font is off by a letter with narrow or wide type, and *Redact all* then leaves
  one to be read. `letterEdges.ts` takes the places from the glyphs that are drawn. Whatever
  removes text uses a match's `cover`, never its `rect`.
- `form.flatten()` leaves xref gaps that poppler rejects. `fillObjectGaps` fills
  them.
- `@cantoo/pdf-lib` (encrypting, opening protected files) is only ever loaded
  with a dynamic `import()`. Everything else uses `pdf-lib`.

## Working here

- The old app (0.x) is the commit `a2066e1`, and what the recordings were made from. Read a file of it with `git show a2066e1:<path>`. To run it, see §5 of [the status of the rebuild](docs/plans/PLAN-megalife-structure-STATUS.md).
- Containers and servers that you did not start belong to somebody. Stop only what you started.
- Look at the output of a change to the exporter with your own eyes: render the PDF and look at the picture.
- Report what you ran and what it printed. What was skipped or not checked is said to be.
