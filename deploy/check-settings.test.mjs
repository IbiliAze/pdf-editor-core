// Run by test:deploy: node --test deploy/check-settings.test.mjs
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./check-settings.cjs', import.meta.url));
const ask = file => spawnSync(process.execPath, [script], { input: file, encoding: 'utf8' });
const CUT = /what comes after the # would be dropped/;

test('names every value that a # would cut short, and shows none', () => {
  const { status, stderr } = ask("# a comment\nSMTP_PASS=ab#cd\nexport DB_PASSWORD = x #y\nSMTP_USER='a#b'\nAPP_ORIGIN=https://pdf.test\n");
  assert.equal(status, 1);
  assert.match(stderr, /^SMTP_PASS, DB_PASSWORD: what comes after the # would be dropped/);
  assert.doesNotMatch(stderr, /ab|cd|x #y/);
});

test('leaves alone what Node reads whole', () => {
  // Without a built API it goes on and fails at that, which is another complaint.
  for (const line of ["SMTP_PASS='ab#cd'", 'SMTP_PASS="ab#cd"', 'SMTP_PASS=abcd', '# SMTP_PASS=ab#cd', 'SMTP_PASS=', '']) assert.doesNotMatch(ask(`${line}\n`).stderr, CUT, line);
});
