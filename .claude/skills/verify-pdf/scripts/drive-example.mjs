// Opens a PDF, rewrites its first line and downloads the result through the export dialog. A start: copy it into the
// scratchpad, and extend it for the change you are checking.
//
//   DEPS=.data/parity-deps APP=http://localhost:5010/app PDF=sample.pdf OUT=out.pdf SESSION=session.json node drive.mjs
//
// DEPS is a folder in which `playwright-core` is installed. It drives the Chrome of this computer.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const { DEPS = '.', APP = 'http://localhost:5010/app', PDF = 'sample.pdf', OUT = 'out.pdf', SESSION = 'session.json', TEXT = 'Edited by verify-pdf' } = process.env;
const { chromium } = createRequire(join(resolve(DEPS), 'package.json'))('playwright-core');
const shot = name => `${OUT.replace(/\.pdf$/, '')}-${name}.png`;

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, reducedMotion: 'reduce' });
const { cookie } = JSON.parse(readFileSync(SESSION, 'utf8'));
await context.addCookies([{ ...cookie, url: new URL(APP).origin }]);

const page = await context.newPage();
const faults = [];
page.on('console', message => message.type() === 'error' && faults.push(message.text()));
page.on('pageerror', error => faults.push(`pageerror: ${error.message}`));
// A document never leaves the browser.
page.on('request', request => {
  if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(APP).origin) faults.push(`asked another host: ${request.url()}`);
});

await page.goto(APP);
await page.getByLabel('Open a PDF').setInputFiles(PDF);
await page.locator('[data-line]').first().waitFor({ timeout: 20_000 });
await page.screenshot({ path: shot('1-open') });

await page.locator('[data-line]').first().click();
await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
await page.keyboard.type(TEXT);
await page.keyboard.press('Enter');
await page.screenshot({ path: shot('2-edited') });

// This button opens the dialog. The file comes from the dialog's own.
await page.getByRole('button', { name: 'Download PDF' }).click();
const dialog = page.getByRole('dialog', { name: 'Download PDF' });
const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), dialog.getByRole('button', { name: 'Download', exact: true }).click()]);
await download.saveAs(OUT);
console.log(`saved ${OUT}`);

await browser.close();
if (faults.length) {
  console.error(`faults:\n${faults.join('\n')}`);
  process.exit(1);
}
