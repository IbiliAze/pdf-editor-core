#!/usr/bin/env node
// Pictures of the old editor and its pages (PLAN-megalife-structure.md, phase 0), to look at while the new look is
// made: every control and every word in them needs a place there. They are never compared by a program, since the
// look changes on purpose.
//
//   node scripts/parity/screens.mjs --deps .data/parity-deps --base http://localhost:5290 \
//     --fixtures .data/baseline/fixtures --out .data/baseline/screens

import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []),
);
const { deps, base, fixtures, out } = args;
if (!deps || !base || !fixtures || !out) {
  console.error('usage: screens.mjs --deps DIR --base URL --fixtures DIR --out DIR');
  process.exit(2);
}
const { chromium } = createRequire(join(resolve(deps), 'package.json'))('playwright-core');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const USER = { email: 'reader@example.com', verified: true, createdAt: '2026-01-02 03:04:05', marketingOptIn: false };
const open = async (page, file = 'sample.pdf') => {
  await page.locator('input[type=file]').first().setInputFiles(join(fixtures, file));
  await page.waitForSelector('.page-wrap canvas, [role=dialog]');
  await page.waitForTimeout(700);
};
const press = (name) => (page) => page.getByRole('button', { name, exact: true }).first().click();

/** name: [path, who is signed in, what to do first] */
const SHOTS = {
  home: ['/', null],
  redact: ['/redact-pdf', null],
  privacy: ['/privacy', null],
  terms: ['/terms', null],
  cookies: ['/cookies', null],
  'verify-failed': ['/verify?token=nothing-here', null],
  reset: ['/reset?token=nothing-here', null],
  editor: ['/', null, open],
  'editor-signed-in': ['/', USER, open],
  'account-menu': ['/', USER, async (page) => { await open(page); await page.getByTitle(USER.email).click(); }],
  pages: ['/', null, async (page) => { await open(page); await page.getByTitle('Page thumbnails').click(); await page.waitForTimeout(500); }],
  find: ['/', null, async (page) => { await open(page); await page.getByTitle('Find text (Cmd/Ctrl+F)').click(); await page.getByPlaceholder('Find in document').fill('the'); await page.waitForTimeout(300); }],
  document: ['/', null, async (page) => { await open(page); await page.getByTitle('Watermark, page numbers, header and footer').click(); for (const box of await page.locator('.panel-section input[type=checkbox]').all()) await box.check(); }],
  help: ['/', null, async (page) => { await open(page); await press('Help')(page); }],
  form: ['/', null, (page) => open(page, 'form.pdf')],
  locked: ['/', null, (page) => open(page, 'locked.pdf')],
  sign: ['/', null, async (page) => { await open(page); await page.getByTitle('Sign', { exact: true }).click(); await page.locator('.overlay').first().click({ position: { x: 300, y: 500 } }); }],
  download: ['/', USER, async (page) => { await open(page, 'form.pdf'); await press('Download PDF')(page); await page.getByLabel('Protect with a password').check(); }],
  'sign-up': ['/', null, async (page) => { await open(page); await press('Download PDF')(page); await page.getByRole('dialog').getByRole('button', { name: 'Download', exact: true }).click(); await page.waitForTimeout(300); }],
};
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };

const browser = await chromium.launch({ executablePath: existsSync(CHROME) ? CHROME : undefined });
const jobs = Object.keys(SIZES).flatMap((size) => Object.keys(SHOTS).map((name) => [size, name]));
const failed = [];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (jobs.length) {
    const [size, name] = jobs.shift();
    const [path, user, prepare] = SHOTS[name];
    const context = await browser.newContext({ viewport: SIZES[size], hasTouch: size === 'phone', locale: 'en-GB' });
    context.setDefaultTimeout(8_000);
    await context.route('**/api/**', (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/api/auth/me') return user ? route.fulfill({ json: { user } }) : route.fulfill({ status: 401, json: { error: 'unauthenticated' } });
      if (pathname === '/api/downloads') return route.fulfill({ json: { downloads: [{ id: 1, filename: 'contract-edited.pdf', pageCount: 3, byteSize: 48_213, createdAt: '2026-01-02 03:04:05' }] } });
      return route.fulfill({ status: 400, json: { error: 'bad_token', message: 'That confirmation link has expired or was already used.' } });
    });
    const page = await context.newPage();
    mkdirSync(join(out, size), { recursive: true });
    try {
      await page.goto(base + path, { waitUntil: 'load' });
      await page.waitForTimeout(300);
      await prepare?.(page);
      await page.waitForTimeout(250);
    } catch (error) {
      failed.push(`${size}/${name}: ${error.message.split('\n')[0]}`);
    }
    await page.screenshot({ path: join(out, size, `${name}.png`), fullPage: !prepare });
    if (size === 'desktop') writeFileSync(join(out, size, `${name}.txt`), await page.locator('body').innerText());
    await context.close();
  }
}));
await browser.close();
console.log(`${Object.keys(SHOTS).length * 2 - failed.length} of ${Object.keys(SHOTS).length * 2} pictures taken cleanly${failed.map((f) => `\n  ${f}`).join('')}`);
process.exit(failed.length ? 1 : 0);
