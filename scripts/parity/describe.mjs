// What an exported PDF is, read by programs that did not write it (PLAN-megalife-structure.md, phase 0): poppler for
// the words, their places, the fonts and the pictures; pdf-lib for the parts a page does not show. compare-exports.mjs
// compares two of these. Nothing here depends on the order of a file's bytes, its ids or its dates.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join, resolve } from 'node:path';

const round = (n) => Math.round(Number(n) * 100) / 100;
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'pipe'] });
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

/** Every word with the box it stands in, page by page. */
function words(file, key) {
  const xml = run('pdftotext', ['-bbox', ...key, file, '-']);
  return xml.split('<page ').slice(1).map((part) => [...part.matchAll(/<word xMin="([^"]+)" yMin="([^"]+)" xMax="([^"]+)" yMax="([^"]+)">([^<]*)<\/word>/g)]
    .map(([, x0, y0, x1, y1, text]) => ({ text: unescape(text), box: [x0, y0, x1, y1].map(round) })));
}

/** Font names without the random tag a subset carries, and whether each is embedded. */
function fonts(file, key) {
  return run('pdffonts', [...key, file]).split('\n').slice(2).filter(Boolean)
    .map((line) => {
      const [, name, rest] = /^(\S+)\s+(.*)$/.exec(line);
      const [emb, sub, uni] = /\s(yes|no)\s+(yes|no)\s+(yes|no)\s+\d+\s+\d+\s*$/.exec(rest).slice(1);
      return `${name.replace(/^[A-Z]{6}\+/, '')} embedded=${emb} subset=${sub} unicode=${uni}`;
    })
    .sort();
}

const images = (file, key) => run('pdfimages', ['-list', ...key, file]).split('\n').slice(2).filter(Boolean)
  .map((line) => line.trim().split(/\s+/)).map(([page, , type, width, height, color]) => `page ${page}: ${type} ${width}x${height} ${color}`).sort();

/** The pages as a reader draws them, one PNG each: what lies outside a CropBox is not shown. */
export function render(file, dir, password) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  run('pdftoppm', ['-r', '72', '-cropbox', '-png', ...(password ? ['-upw', password] : []), file, join(dir, 'page')]);
  return readdirSync(dir).filter((name) => name.endsWith('.png')).sort();
}

export async function describe(file, { deps, password }) {
  const require = createRequire(join(resolve(deps), 'package.json'));
  const { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString } = require('pdf-lib');
  const key = password ? ['-upw', password] : [];
  const info = run('pdfinfo', [...key, '-box', '-f', '1', '-l', '999', file]).split('\n');
  const field = (name) => info.find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1).trim() ?? null;
  const outside = {
    name: basename(file),
    encrypted: field('Encrypted'),
    title: field('Title'),
    author: field('Author'),
    subject: field('Subject'),
    keywords: field('Keywords'),
    producer: field('Producer'),
    creator: field('Creator'),
    pages: info.filter((line) => /^Page\s+\d+\s/.test(line)).map((line) => line.replace(/\s+/g, ' ').trim()),
    fonts: fonts(file, key),
    images: images(file, key),
    words: words(file, key),
  };
  // pdf-lib cannot read what a password hides.
  if (password) return { ...outside, structure: null };

  const doc = await PDFDocument.load(readFileSync(file), { updateMetadata: false });
  const { context } = doc;
  const pageRefs = doc.getPages().map((page) => String(page.ref));
  /** A PDF value in plain terms: a page by its number, so ids never show. */
  const plain = (value, depth = 0) => {
    if (value instanceof PDFRef) {
      const at = pageRefs.indexOf(String(value));
      if (at >= 0) return `page ${at + 1}`;
      return plain(context.lookup(value), depth);
    }
    if (value instanceof PDFHexString || value instanceof PDFString) return value.decodeText();
    if (value instanceof PDFName) return `/${value.decodeText()}`;
    if (value instanceof PDFNumber) return round(value.asNumber());
    if (depth > 4) return '…';
    if (value instanceof PDFArray) return value.asArray().map((item) => plain(item, depth + 1));
    if (value instanceof PDFDict) {
      return Object.fromEntries(value.entries().map(([k, v]) => [k.decodeText(), plain(v, depth + 1)]).sort(([a], [b]) => (a < b ? -1 : 1)));
    }
    return value === undefined ? null : String(value.constructor?.name ?? value);
  };
  const HIDDEN = new Set(['P', 'Parent', 'AP', 'M', 'CreationDate', 'NM', 'DR', 'Popup']);
  const annotations = doc.getPages().map((page) => (page.node.Annots()?.asArray() ?? []).map((ref) => {
    const dict = context.lookup(ref);
    if (!(dict instanceof PDFDict)) return String(dict);
    return Object.fromEntries(dict.entries().filter(([k]) => !HIDDEN.has(k.decodeText())).map(([k, v]) => [k.decodeText(), plain(v)]).sort(([a], [b]) => (a < b ? -1 : 1)));
  }));
  const fields = doc.catalog.has(PDFName.of('AcroForm')) ? doc.getForm().getFields().map((f) => ({
    name: f.getName(),
    kind: f.constructor.name,
    readOnly: f.isReadOnly(),
    value: f.getText?.() ?? f.getSelected?.() ?? f.isChecked?.() ?? null,
  })) : null;
  const outline = [];
  const walk = (ref, depth) => {
    for (let item = context.lookup(ref), i = 0; item instanceof PDFDict && i < 500; item = context.lookup(item.get(PDFName.of('Next'))), i += 1) {
      outline.push({ depth, title: plain(item.get(PDFName.of('Title'))), to: plain(item.get(PDFName.of('Dest'))) });
      if (item.has(PDFName.of('First'))) walk(item.get(PDFName.of('First')), depth + 1);
      if (!item.has(PDFName.of('Next'))) break;
    }
  };
  const outlines = doc.catalog.lookup(PDFName.of('Outlines'));
  if (outlines instanceof PDFDict && outlines.has(PDFName.of('First'))) walk(outlines.get(PDFName.of('First')), 0);
  return {
    ...outside,
    structure: {
      catalog: doc.catalog.keys().map((k) => k.decodeText()).sort(),
      attachments: run('pdfdetach', ['-list', file]).split('\n').filter((line) => /^\d+:/.test(line)),
      annotations,
      fields,
      outline,
    },
  };
}
