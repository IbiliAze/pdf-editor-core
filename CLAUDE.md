@AGENTS.md
Hub: [docs/README.md](docs/README.md)

# Claude Code notes

Everything above applies. This page adds what is particular to working here with Claude Code.

## The rebuild is under way

On the branch `megalife-structure`, phase by phase. [The plan's status](docs/plans/PLAN-megalife-structure-STATUS.md) says what is done and what is next, and [the plan](docs/plans/PLAN-megalife-structure.md) is what the owner approved.

- A phase ends with its gate green, a `/code-review` and the status file updated. Then the next begins.
- The branch goes to GitLab only until 1.0.0 is live, by its address and not by `origin`, which pushes to GitHub as well.
- The owner looks at the design at the end of phase 4, and is asked right before the accounts are moved.
- `main` on GitLab has the new pipeline: a push to it is checked, and only a release's tag deploys. GitHub's `main` is still 0.x, and gets the rest once 1.0.0 is live.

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

- The old app is in a worktree beside this checkout, `../.old-app`. It is what the recordings were made from. Read it, and change nothing in it.
- Containers and servers that you did not start belong to somebody. Stop only what you started.
- Look at the output of a change to the exporter with your own eyes: render the PDF and look at the picture.
- Report what you ran and what it printed. What was skipped or not checked is said to be.
