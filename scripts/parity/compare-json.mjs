#!/usr/bin/env node
// Compares two recordings that are JSON, api.mjs's or site.mjs's (PLAN-megalife-structure.md, phase 0), and prints
// every value that differs by its place.
//
//   node scripts/parity/compare-json.mjs <baseline.json> <candidate.json> [--expect FILE]
//
// --expect names a JSON file of places, each with why it is meant to differ; a place also covers what is under it, and *
// in it stands for any one name.
// One that does not differ is reported, so that the list cannot go stale. Exits 1 when anything else differs.

import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const at = args.indexOf('--expect');
const expected = at < 0 ? {} : JSON.parse(readFileSync(args.splice(at, 2)[1], 'utf8'));
const [fileA, fileB] = args;
if (!fileA || !fileB) {
  console.error('usage: compare-json.mjs <baseline.json> <candidate.json> [--expect FILE]');
  process.exit(2);
}

/** A list of named records reads better by name than by number, and one more record then shifts nothing. */
const keyed = (value) => (Array.isArray(value) && value.length && value.every((v) => v?.name && v?.request) ? Object.fromEntries(value.map((v) => [v.name, v])) : value);
const found = [];
const walk = (a, b, place) => {
  [a, b] = [keyed(a), keyed(b)];
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[key], b[key], place ? `${place} › ${key}` : key);
    return;
  }
  if (a !== b) found.push([place, a, b]);
};
walk(JSON.parse(readFileSync(fileA, 'utf8')), JSON.parse(readFileSync(fileB, 'utf8')), '');

const covers = (key, place) => {
  const [want, have] = [key.split(' › '), place.split(' › ')];
  return want.every((name, i) => have[i] !== undefined && (name === '*' || name === have[i]));
};
const used = new Set();
let bad = 0;
for (const [place, a, b] of found) {
  const reason = Object.keys(expected).find((key) => covers(key, place));
  if (reason) used.add(reason);
  else bad += 1;
  console.log(`${reason ? 'EXPECTED' : 'DIFFERS '} ${place}${reason ? `: ${expected[reason]}` : `\n         was: ${JSON.stringify(a)?.slice(0, 300)}\n         now: ${JSON.stringify(b)?.slice(0, 300)}`}`);
}
for (const key of Object.keys(expected).filter((k) => !used.has(k))) console.log(`STALE    ${key}: expected to differ and does not (${expected[key]})`);
console.log(bad ? `${bad} values differ` : 'the recordings match');
process.exit(bad ? 1 : 0);
