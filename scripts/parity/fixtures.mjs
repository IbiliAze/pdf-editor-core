#!/usr/bin/env node
// The PDFs the golden export set starts from (PLAN-megalife-structure.md, phase 0), beside the ones the verify-pdf
// skill makes (sample.pdf, embedded.pdf, form.pdf, logo.png): page boxes, rotation, a protected file, and a file
// whose bookmarks, attachment and properties an export either keeps or drops.
//
//   node scripts/parity/fixtures.mjs --deps .data/parity-deps --out .data/baseline/fixtures
//
// Made once and kept: every recording, old app or new, reads the same bytes.

import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []),
);
if (!args.deps || !args.out) {
  console.error('usage: fixtures.mjs --deps DIR --out DIR');
  process.exit(2);
}
const require = createRequire(join(resolve(args.deps), 'package.json'));
const { PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString, StandardFonts, degrees, rgb } = require('pdf-lib');
const secure = require('@cantoo/pdf-lib');

const WHEN = new Date('2026-01-02T03:04:05Z');
mkdirSync(args.out, { recursive: true });

const save = async (name, doc, options) => {
  doc.setCreationDate(WHEN);
  doc.setModificationDate(WHEN);
  writeFileSync(join(args.out, name), await doc.save(options));
  console.log(`wrote ${name}`);
};

/** Pages the source already turns: /Rotate 90, 270 and 180. */
async function rotated() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const angle of [90, 270, 180]) {
    const page = doc.addPage([595, 842]);
    page.drawText(`This page is turned by ${angle} degrees`, { x: 80, y: 700, size: 16, font });
    page.drawText('A second line to edit or to cover.', { x: 80, y: 660, size: 12, font });
    page.drawRectangle({ x: 80, y: 500, width: 200, height: 80, color: rgb(0.9, 0.94, 1) });
    page.setRotation(degrees(angle));
  }
  await save('rotated.pdf', doc);
}

/** A CropBox inside the MediaBox, and a MediaBox that does not start at 0,0. */
async function cropped() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage([700, 900]);
  first.drawText('Cropped page heading', { x: 90, y: 760, size: 18, font });
  first.drawText('Body text inside the crop box.', { x: 90, y: 720, size: 12, font });
  first.drawText('Printer marks outside the crop', { x: 200, y: 20, size: 9, font });
  first.setCropBox(50, 60, 595, 780);
  const second = doc.addPage([595, 842]);
  second.setMediaBox(100, 100, 595, 842);
  second.drawText('Offset page heading', { x: 160, y: 860, size: 18, font });
  second.drawText('Body text on an offset page.', { x: 160, y: 820, size: 12, font });
  await save('cropped.pdf', doc);
}

/** Bookmarks, an attachment, properties, and annotations of its own. */
async function rich() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const pages = ['Introduction', 'Findings', 'Appendix'].map((title) => {
    const page = doc.addPage([595, 842]);
    page.drawText(title, { x: 60, y: 760, size: 22, font });
    page.drawText(`The text of the part called ${title}.`, { x: 60, y: 720, size: 12, font });
    return page;
  });
  doc.setTitle('Annual findings');
  doc.setAuthor('A. Writer');
  doc.setSubject('Fixture');
  doc.setKeywords(['one', 'two']);
  await doc.attach(Buffer.from('name,value\nalpha,1\n'), 'figures.csv', { mimeType: 'text/csv', description: 'Figures', creationDate: WHEN, modificationDate: WHEN });

  const { context } = doc;
  const outlines = context.nextRef();
  const items = pages.map(() => context.nextRef());
  ['Introduction', 'Findings', 'Appendix'].forEach((title, i) => {
    context.assign(items[i], context.obj({
      Title: PDFHexString.fromText(title),
      Parent: outlines,
      Dest: [pages[i].ref, PDFName.of('Fit')],
      ...(i > 0 ? { Prev: items[i - 1] } : {}),
      ...(i < items.length - 1 ? { Next: items[i + 1] } : {}),
    }));
  });
  context.assign(outlines, context.obj({ Type: 'Outlines', First: items[0], Last: items[2], Count: PDFNumber.of(3) }));
  doc.catalog.set(PDFName.of('Outlines'), outlines);

  const annots = [
    { Type: 'Annot', Subtype: 'Link', Rect: [60, 600, 260, 620], Border: [0, 0, 1], Dest: [pages[2].ref, PDFName.of('Fit')] },
    { Type: 'Annot', Subtype: 'Link', Rect: [60, 560, 260, 580], Border: [0, 0, 1], A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.com/report') } },
    { Type: 'Annot', Subtype: 'Text', Rect: [300, 600, 320, 620], Contents: PDFHexString.fromText('A reviewer’s remark'), Name: 'Comment' },
  ].map((dict) => context.register(context.obj(dict)));
  pages[0].node.set(PDFName.of('Annots'), context.obj(annots));
  await save('rich.pdf', doc);
}

/** A second document, to insert into the first. */
async function letter() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Courier);
  for (const n of [1, 2]) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Letter page ${n}`, { x: 72, y: 700, size: 16, font });
  }
  await save('letter.pdf', doc);
}

/** Opens with the password "open sesame". */
async function locked() {
  const doc = await secure.PDFDocument.create();
  const font = await doc.embedFont(secure.StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('Protected page heading', { x: 60, y: 760, size: 18, font });
  page.drawText('This line can be edited once it is open.', { x: 60, y: 720, size: 12, font });
  doc.encrypt({ userPassword: 'open sesame', ownerPassword: 'open sesame', permissions: {} });
  await save('locked.pdf', doc, { useObjectStreams: false });
}

await rotated();
await cropped();
await rich();
await letter();
await locked();
