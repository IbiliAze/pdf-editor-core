#!/usr/bin/env node
// Compares two golden export sets made by exports.mjs (PLAN-megalife-structure.md, phase 0), document by document:
// the words and where each stands, fonts, pictures, page boxes, fields, annotations, bookmarks and properties, then
// every page as poppler draws it.
//
//   node scripts/parity/compare-exports.mjs --deps .data/parity-deps --baseline .data/baseline/exports \
//     --candidate .data/candidate/exports [--expect scripts/parity/expected-exports.json] [--only NAME,…]
//     [--move 0.6] [--pixels 0.25]
//
// --move is how far, in points, a word or an annotation may stand from where it stood; --pixels is the share of a
// page, in percent, that may be drawn otherwise. --expect names scenarios that are meant to differ, each with why:
// such a scenario is printed as EXPECTED and fails nothing, and one that does not differ is reported, so that the
// list cannot go stale. Exits 1 when anything else differs.

import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, render } from './describe.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []),
);
const { deps, baseline, candidate } = args;
if (!deps || !baseline || !candidate) {
  console.error('usage: compare-exports.mjs --deps DIR --baseline DIR --candidate DIR [--expect FILE] [--only NAME,…] [--move POINTS] [--pixels PERCENT]');
  process.exit(2);
}
const MOVE = Number(args.move ?? 0.6);
const PIXELS = Number(args.pixels ?? 0.25);
const PASSWORDS = { protect: 'golden set' };
const expected = args.expect ? JSON.parse(readFileSync(args.expect, 'utf8')) : {};
const only = args.only?.split(',');
const require = createRequire(join(resolve(deps), 'package.json'));
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch').default ?? require('pixelmatch');

/** The first place two values differ, numbers within MOVE of each other counting as the same. */
function difference(a, b, path = '') {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= MOVE ? null : `${path}: ${a} became ${b}`;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return a === b ? null : `${path}: ${JSON.stringify(a)?.slice(0, 160)} became ${JSON.stringify(b)?.slice(0, 160)}`;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) {
    const text = (list) => list.map((item) => item?.text ?? JSON.stringify(item)).join(' ').slice(0, 220);
    return `${path}: ${a.length} became ${b.length}\n          was: ${text(a)}\n          now: ${text(b)}`;
  }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const found = difference(a[key] ?? null, b[key] ?? null, `${path}${path ? '.' : ''}${key}`);
    if (found) return found;
  }
  return null;
}

function pictures(fileA, fileB, password) {
  const [dirA, dirB] = [`${fileA}.pages`, `${fileB}.pages`];
  const [a, b] = [render(fileA, dirA, password), render(fileB, dirB, password)];
  const found = [];
  for (const name of a.filter((n) => b.includes(n))) {
    const [one, two] = [join(dirA, name), join(dirB, name)].map((path) => PNG.sync.read(readFileSync(path)));
    if (one.width !== two.width || one.height !== two.height) {
      found.push(`${name}: ${one.width}x${one.height} became ${two.width}x${two.height}`);
      continue;
    }
    const diff = new PNG({ width: one.width, height: one.height });
    const percent = (100 * pixelmatch(one.data, two.data, diff.data, one.width, one.height, { threshold: 0.15 })) / (one.width * one.height);
    if (percent > PIXELS) {
      writeFileSync(join(dirB, name.replace('.png', '.diff.png')), PNG.sync.write(diff));
      found.push(`${name}: ${percent.toFixed(2)}% of the page is drawn otherwise`);
    }
  }
  return found;
}

async function compare(name) {
  const [a, b] = [join(baseline, name), join(candidate, name)];
  if (!existsSync(b)) return ['not recorded'];
  const pdfs = (dir) => readdirSync(dir).filter((file) => file.endsWith('.pdf')).sort();
  const found = [];
  if (pdfs(a).join() !== pdfs(b).join()) found.push(`files: ${pdfs(a).join(', ')} became ${pdfs(b).join(', ')}`);
  const told = difference(...[a, b].map((dir) => JSON.parse(readFileSync(join(dir, 'downloads.json'), 'utf8'))), 'told the API');
  if (told) found.push(told);
  for (const file of pdfs(a).filter((f) => pdfs(b).includes(f))) {
    const password = PASSWORDS[name];
    const [one, two] = await Promise.all([a, b].map((dir) => describe(join(dir, file), { deps, password })));
    for (const key of Object.keys(one)) {
      const said = difference(one[key], two[key], key);
      if (said) found.push(`${file} ${said}`);
    }
    found.push(...pictures(join(a, file), join(b, file), password).map((said) => `${file} ${said}`));
  }
  return found;
}

const names = readdirSync(baseline).filter((name) => (!only || only.includes(name)) && existsSync(join(baseline, name, 'downloads.json')));
let bad = 0;
for (const name of names) {
  const found = await compare(name);
  const why = expected[name];
  if (found.length && !why) bad += 1;
  if (!found.length && why) console.log(`STALE    ${name}: expected to differ and does not (${why})`);
  if (found.length) console.log(`${why ? 'EXPECTED' : 'DIFFERS '} ${name}${why ? `: ${why}` : ''}${found.map((said) => `\n         ${said}`).join('')}`);
}
console.log(`${names.length - bad} of ${names.length} documents match`);
process.exit(bad || !names.length ? 1 : 0);
