#!/usr/bin/env node
// The golden export set (PLAN-megalife-structure.md, phase 0): every kind of edit, made by a scripted visitor in real
// Chrome, downloaded, and kept. The same script against the rebuilt editor must give documents that say and look the
// same; compare-exports.mjs is the check.
//
//   node scripts/parity/exports.mjs --deps .data/parity-deps --base http://localhost:5290 --adapter classic \
//     --fixtures .data/baseline/fixtures --out .data/baseline/exports [--only NAME,…] [--jobs 6] [--shots true]
//
// The account API is answered here, not by a server, so a recording depends on the editor alone. What the editor
// tells that API about each download is kept too (downloads.json): a name and a page count, and nothing else. A
// request to any other host is refused and reported: a document must never leave the browser.

import { createRequire } from 'node:module';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ADAPTERS } from './adapters.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []),
);
const { deps, base, fixtures, out } = args;
if (!deps || !base || !fixtures || !out) {
  console.error('usage: exports.mjs --deps DIR --base URL --fixtures DIR --out DIR [--adapter NAME] [--only NAME,…] [--jobs N] [--shots true]');
  process.exit(2);
}
const ui = ADAPTERS[args.adapter ?? 'classic'];
const JOBS = Number(args.jobs ?? 6);
const { chromium } = createRequire(join(resolve(deps), 'package.json'))('playwright-core');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const ORIGIN = new URL(base).origin;
const fixture = (name) => join(fixtures, name);

/** What a visitor does, in the page's own points: 0,0 is the top left corner of the page as shown. */
class Visitor {
  constructor(page) {
    this.page = page;
    this.saved = [];
  }

  async open(name, password) {
    const { page } = this;
    await page.goto(base.replace(/\/$/, '') + ui.path, { waitUntil: 'load' });
    await page.locator(ui.fileInput).first().setInputFiles(fixture(name));
    if (password) {
      const dialog = ui.dialog(page);
      await dialog.getByLabel('Password').fill(password);
      await dialog.getByRole('button', { name: 'Open', exact: true }).click();
    }
    await page.waitForSelector(ui.pageCanvas);
    await page.waitForSelector(ui.textReady);
    for (let i = 0; i < 8 && (await ui.zoom(page)) > 1; i += 1) await ui.zoomOut(page);
    this.zoom = await ui.zoom(page);
    await this.settled();
  }

  /** Rendering is done when no page on screen has changed for a moment. The pages are looked at through a small copy:
   *  reading their own canvases would change how Chrome draws them. */
  async settled() {
    await this.page.evaluate(async (selector) => {
      await document.fonts.ready;
      const copy = new OffscreenCanvas(96, 96);
      const ink = copy.getContext('2d', { willReadFrequently: true });
      const print = () => [...document.querySelectorAll(selector)].map((canvas) => {
        if (!canvas.width || !canvas.height) return 'empty';
        ink.clearRect(0, 0, 96, 96);
        ink.drawImage(canvas, 0, 0, 96, 96);
        const { data } = ink.getImageData(0, 0, 96, 96);
        let sum = canvas.width * 31 + canvas.height;
        for (let i = 0; i < data.length; i += 1) sum = (sum * 33 + data[i]) >>> 0;
        return sum;
      }).join();
      let last = '';
      for (let same = 0, i = 0; same < 3 && i < 80; i += 1) {
        const now = print();
        same = now === last ? same + 1 : 0;
        last = now;
        await new Promise((r) => setTimeout(r, 40));
      }
    }, ui.pageCanvas);
  }

  async at(index, x, y) {
    const box = await this.page.locator(ui.page).nth(index).boundingBox();
    return [box.x + x * this.zoom, box.y + y * this.zoom];
  }

  /** Scrolled to as the editor itself scrolls to a page that becomes active, so that a press moves nothing. */
  async show(index) {
    await this.page.locator(ui.pageShell).nth(index).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await this.settled();
  }

  tool(label) {
    return ui.tool(this.page, label);
  }

  async click(index, x, y, options) {
    await this.show(index);
    await this.page.mouse.click(...(await this.at(index, x, y)), options);
  }

  async drag(index, from, to, { shift = false, via = [] } = {}) {
    const { mouse, keyboard } = this.page;
    await this.show(index);
    await mouse.move(...(await this.at(index, ...from)));
    await mouse.down();
    if (shift) await keyboard.down('Shift');
    for (const point of [...via, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to]) {
      await mouse.move(...(await this.at(index, ...point)), { steps: 2 });
    }
    await mouse.up();
    if (shift) await keyboard.up('Shift');
  }

  async editLine(index, x, y, text, { style } = {}) {
    await this.tool('Edit text');
    await this.click(index, x, y);
    await this.page.waitForSelector(ui.lineEditor);
    await this.page.keyboard.press(`${MOD}+A`);
    if (text) await this.page.keyboard.insertText(text);
    else await this.page.keyboard.press('Backspace');
    for (const label of style ?? []) await ui.toggle(this.page, label);
    await this.page.keyboard.press('Enter');
    await this.page.waitForSelector(ui.lineEditor, { state: 'detached' });
  }

  async editParagraph(index, x, y, text) {
    await this.tool('Edit paragraph');
    await this.click(index, x, y);
    await this.page.waitForSelector(ui.blockEditor);
    await this.page.keyboard.press(`${MOD}+A`);
    await this.page.keyboard.insertText(text);
    await this.page.keyboard.press(`${MOD}+Enter`);
    await this.page.waitForSelector(ui.blockEditor, { state: 'detached' });
  }

  async addText(index, x, y, lines) {
    await this.tool('Add text');
    await this.click(index, x, y);
    await this.page.waitForSelector(ui.textBox);
    for (const [i, line] of lines.entries()) {
      if (i) await this.page.keyboard.press('Enter');
      await this.page.keyboard.type(line);
    }
    await this.page.keyboard.press('Escape');
    await this.page.waitForSelector(ui.textBox, { state: 'detached' });
  }

  async pickFile(name, action) {
    const [chooser] = await Promise.all([this.page.waitForEvent('filechooser'), action()]);
    await chooser.setFiles(fixture(name));
  }

  async download({ fileName, range, flatten, password, dpi } = {}) {
    await ui.downloadButton(this.page);
    const dialog = ui.dialog(this.page);
    await dialog.waitFor();
    if (fileName) await dialog.getByLabel('File name').fill(fileName);
    if (range) await dialog.getByLabel('Pages').fill(range);
    if (flatten) await dialog.getByLabel(/Flatten form fields/).check();
    if (password) {
      await dialog.getByLabel('Protect with a password').check();
      await dialog.locator('input[type=password]').fill(password);
    }
    if (dpi) await dialog.getByLabel('Quality').selectOption(String(dpi));
    await this.saving(1, () => dialog.getByRole('button', { name: 'Download', exact: true }).click());
  }

  async saving(count, action) {
    const files = [];
    const all = new Promise((done) => {
      const take = (d) => {
        files.push(d);
        if (files.length === count) {
          this.page.off('download', take);
          done();
        }
      };
      this.page.on('download', take);
    });
    await action();
    await all;
    this.saved.push(...files);
  }
}

const PARAGRAPH = 'The paragraph was written again as one block, with enough words in it that it has to wrap inside the column it came from more than once before it ends.';

/** One entry, one document (or one set of them). The name is the folder it is kept in. */
const SCENARIOS = {
  'text-line': async (v) => {
    await v.open('sample.pdf');
    await v.editLine(0, 120, 75, 'Annual Business Review');
    await v.editLine(0, 100, 104, 'Prepared by Finance & Operations');
    await v.editLine(0, 90, 714, 'Footnote: figures are audited.');
    await v.editLine(1, 100, 108, 'Regional detail is on page three – see “chart”.');
    await v.download();
  },
  'text-style': async (v) => {
    await v.open('sample.pdf');
    await v.editLine(0, 120, 75, 'Bold and italic heading', { style: ['Italic'] });
    await v.editLine(0, 100, 104, 'Now bold', { style: ['Bold'] });
    await v.addText(0, 60, 420, ['Styled text box']);
    await v.tool('Select');
    await v.click(0, 90, 430);
    await ui.setStyle(v.page, 'Font', 'Montserrat');
    await ui.setStyle(v.page, 'Font size', 24);
    await ui.setStyle(v.page, 'Colour', '#1d4ed8');
    await v.download();
  },
  'text-rotated-run': async (v) => {
    await v.open('sample.pdf');
    await v.editLine(0, 492, 640, 'PUBLIC COPY');
    await v.download();
  },
  'text-paragraph': async (v) => {
    await v.open('sample.pdf');
    await v.editParagraph(0, 150, 175, PARAGRAPH);
    await v.download();
  },
  'text-embedded': async (v) => {
    await v.open('embedded.pdf');
    await v.editLine(0, 120, 74, 'Embedded Heading Fonts');
    await v.editLine(0, 120, 238, 'Keep this prefix and change the end');
    await v.editParagraph(0, 120, 160, 'This body block uses the face that the document embeds. It was edited as one paragraph.');
    await v.download();
  },
  'text-erase': async (v) => {
    await v.open('sample.pdf');
    await v.editLine(0, 100, 104, '');
    await v.download();
  },
  markup: async (v) => {
    await v.open('sample.pdf');
    await v.addText(0, 60, 420, ['A text box with two lines', 'and accents: café, naïve, £5']);
    await v.tool('Whiteout');
    await v.drag(0, [55, 250], [300, 272]);
    await v.tool('Highlight');
    await v.drag(0, [58, 152], [420, 168]);
    await v.tool('Pen');
    await v.drag(0, [80, 480], [260, 500], { via: [[120, 460], [160, 520], [200, 470]] });
    await v.download();
  },
  shapes: async (v) => {
    await v.open('sample.pdf');
    await v.tool('Rectangle');
    await v.drag(0, [60, 400], [200, 460]);
    await v.tool('Ellipse');
    await v.drag(0, [240, 400], [340, 440], { shift: true });
    await v.tool('Line');
    await v.drag(0, [60, 500], [300, 540]);
    await v.tool('Arrow');
    await v.drag(0, [420, 540], [340, 480]);
    await v.tool('Rectangle');
    await v.drag(2, [100, 200], [300, 320]);
    await v.download();
  },
  'images-signatures': async (v) => {
    await v.open('sample.pdf');
    await v.tool('Image');
    await v.show(0);
    await v.pickFile('logo.png', async () => v.page.mouse.click(...(await v.at(0, 80, 400))));
    await v.page.waitForSelector('img[src^="blob:"], img[src^="data:"]');
    await v.tool('Sign');
    await v.click(0, 340, 420);
    let dialog = ui.dialog(v.page);
    await dialog.getByRole('button', { name: 'Type', exact: true }).click();
    await dialog.getByLabel('Your name').fill('Alex Morgan');
    await dialog.getByRole('button', { name: 'Place signature' }).click();
    await dialog.waitFor({ state: 'detached' });
    await v.tool('Sign');
    await v.click(0, 340, 520);
    dialog = ui.dialog(v.page);
    const pad = await dialog.locator('canvas').boundingBox();
    const { mouse } = v.page;
    await mouse.move(pad.x + 60, pad.y + 90);
    await mouse.down();
    for (const [x, y] of [[110, 40], [150, 120], [210, 50], [280, 100]]) await mouse.move(pad.x + x, pad.y + y, { steps: 3 });
    await mouse.up();
    await dialog.getByRole('button', { name: 'Place signature' }).click();
    await dialog.waitFor({ state: 'detached' });
    await v.page.waitForTimeout(400);
    await v.download();
  },
  'notes-links': async (v) => {
    await v.open('sample.pdf');
    await v.tool('Note');
    await v.click(0, 400, 300);
    await v.page.waitForSelector(ui.noteBox);
    await v.page.keyboard.type('Please check this figure');
    await v.page.keyboard.press('Escape');
    await v.tool('Link');
    await v.drag(0, [60, 60], [320, 90]);
    let dialog = ui.dialog(v.page);
    await dialog.getByLabel('Address').fill('example.com/handbook');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await v.drag(1, [60, 60], [200, 90]);
    dialog = ui.dialog(v.page);
    await dialog.getByRole('button', { name: 'Page in this file' }).click();
    await dialog.getByLabel('Go to').selectOption({ index: 2 });
    await dialog.getByLabel('Show a border around the link').check();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await v.download();
  },
  'forms-fill': async (v) => {
    await v.open('form.pdf');
    await fillForm(v);
    await v.download();
  },
  'forms-flatten': async (v) => {
    await v.open('form.pdf');
    await fillForm(v);
    await v.download({ flatten: true });
  },
  'redact-area': async (v) => {
    await v.open('form.pdf');
    await fillForm(v);
    await v.tool('Redact');
    await v.drag(0, [55, 495], [330, 520]);
    await v.addText(0, 60, 600, ['Added after the redaction']);
    await v.download({ dpi: 150 });
  },
  'redact-find': async (v) => {
    await v.open('form.pdf');
    await find(v, 'secret');
    await ui.findButton(v.page, 'Redact all');
    await v.download({ dpi: 200 });
  },
  'redact-one-of-three': async (v) => {
    await v.open('sample.pdf');
    await v.editLine(1, 100, 108, 'A line changed on a page that stays.');
    await v.tool('Redact');
    await v.drag(0, [55, 250], [540, 330]);
    await v.download({ dpi: 150 });
  },
  'find-highlight': async (v) => {
    await v.open('sample.pdf');
    await find(v, 'the', 'Whole word');
    await ui.findButton(v.page, 'Highlight all');
    await v.download();
  },
  'pages-rotate': async (v) => {
    await v.open('sample.pdf');
    await v.tool('Rectangle');
    await v.drag(0, [60, 400], [200, 460]);
    await v.addText(0, 60, 480, ['Placed before the turn']);
    await ui.openPages(v.page);
    await ui.thumbAction(v.page, 0, 'Rotate right');
    await v.settled();
    await v.page.waitForTimeout(300);
    await v.editLine(0, 767, 120, 'Edited after the turn');
    await v.tool('Arrow');
    await v.drag(0, [200, 300], [320, 380]);
    await v.download();
  },
  'pages-order': async (v) => {
    await v.open('sample.pdf');
    await v.addText(0, 60, 420, ['Copied with its page']);
    await ui.openPages(v.page);
    await ui.thumbAction(v.page, 0, 'Duplicate');
    await ui.thumbAction(v.page, 2, 'Delete');
    await v.page.locator(ui.thumb).nth(2).click({ position: { x: 30, y: 30 } });
    await ui.pagesButton(v.page, 'Blank page');
    await v.page.waitForFunction(([s, n]) => document.querySelectorAll(s).length === n, [ui.thumb, 4]);
    const from = await v.page.locator(ui.thumb).nth(2).boundingBox();
    const to = await v.page.locator(ui.thumb).nth(0).boundingBox();
    await v.page.mouse.move(from.x + 40, from.y + 30);
    await v.page.mouse.down();
    await v.page.mouse.move(to.x + 40, to.y + 40, { steps: 6 });
    await v.page.mouse.move(to.x + 40, to.y + 6, { steps: 3 });
    await v.page.mouse.up();
    await v.download();
  },
  merge: async (v) => {
    await v.open('sample.pdf');
    await ui.openPages(v.page);
    await v.page.locator(ui.thumb).nth(0).click({ position: { x: 30, y: 30 } });
    await v.page.locator(ui.insertInput).setInputFiles(fixture('letter.pdf'));
    await v.page.waitForFunction(([s, n]) => document.querySelectorAll(s).length === n, [ui.thumb, 5]);
    await v.show(1);
    await v.editLine(1, 100, 87, 'Letter page one, edited');
    await v.download();
  },
  'merge-form': async (v) => {
    await v.open('form.pdf');
    await fillForm(v);
    await ui.openPages(v.page);
    await v.page.locator(ui.insertInput).setInputFiles(fixture('letter.pdf'));
    await v.page.waitForFunction(([s, n]) => document.querySelectorAll(s).length === n, [ui.thumb, 3]);
    await v.download();
  },
  'extract-split': async (v) => {
    await v.open('sample.pdf');
    await ui.openPages(v.page);
    await v.page.locator(ui.thumb).nth(1).click({ position: { x: 30, y: 30 } });
    await v.saving(1, () => ui.pagesButton(v.page, 'Extract'));
    await ui.pagesButton(v.page, 'Split…');
    const dialog = ui.dialog(v.page);
    await dialog.getByLabel('Page ranges').fill('1-2, 3');
    await v.saving(2, () => dialog.getByRole('button', { name: /Download/ }).click());
  },
  decorations: async (v) => {
    await v.open('sample.pdf');
    await ui.openDocument(v.page);
    const mark = ui.documentSection(v.page, 'Watermark');
    await mark.locator('input[type=checkbox]').check();
    await mark.locator('.panel-fields > input').fill('SAMPLE');
    await mark.getByLabel('Pages').fill('1, 3');
    const numbers = ui.documentSection(v.page, 'Page numbers');
    await numbers.locator('input[type=checkbox]').check();
    await numbers.locator('select').selectOption('br');
    await numbers.getByLabel('Starts at').fill('5');
    const header = ui.documentSection(v.page, 'Header');
    await header.locator('input[type=checkbox]').check();
    await header.getByPlaceholder('left').fill('Left words');
    const footer = ui.documentSection(v.page, 'Footer');
    await footer.locator('input[type=checkbox]').check();
    await footer.getByPlaceholder('left').fill('Internal');
    await v.download();
  },
  protect: async (v) => {
    await v.open('sample.pdf');
    await v.editLine(0, 120, 75, 'Annual Business Review');
    await v.download({ password: 'golden set' });
  },
  'locked-open': async (v) => {
    await v.open('locked.pdf', 'open sesame');
    await v.editLine(0, 120, 116, 'This line was edited after unlocking.');
    await v.download();
  },
  'rotated-source': async (v) => {
    await v.open('rotated.pdf');
    await v.editLine(0, 702, 160, 'Edited on a page turned by 90');
    await v.tool('Rectangle');
    await v.drag(0, [300, 300], [420, 380]);
    await v.addText(1, 300, 300, ['Upright to the reader']);
    await v.addText(2, 200, 300, ['Upside down source']);
    await v.download();
  },
  'cropped-source': async (v) => {
    await v.open('cropped.pdf');
    await v.editLine(0, 80, 116, 'Edited inside the crop box.');
    await v.tool('Whiteout');
    await v.drag(0, [40, 60], [300, 90]);
    await v.addText(0, 60, 300, ['Placed on a cropped page']);
    await v.editLine(1, 100, 118, 'Edited on an offset page.');
    await v.addText(1, 60, 300, ['Placed on an offset page']);
    await v.download();
  },
  'rich-inplace': async (v) => {
    await v.open('rich.pdf');
    await v.editLine(0, 120, 118, 'The introduction was edited.');
    await v.download();
  },
  'rich-range': async (v) => {
    await v.open('rich.pdf');
    await v.download({ range: '1-2', fileName: 'two pages' });
  },
  'select-move-undo': async (v) => {
    await v.open('sample.pdf');
    await v.tool('Rectangle');
    await v.drag(0, [60, 400], [160, 460]);
    await v.drag(0, [300, 400], [400, 460]);
    await v.drag(0, [60, 520], [160, 580]);
    await v.tool('Select');
    await v.drag(0, [60, 430], [90, 450]);
    const handle = await v.page.locator(ui.resizeHandle('se')).boundingBox();
    const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2];
    await v.page.mouse.move(x, y);
    await v.page.mouse.down();
    await v.page.mouse.move(x + 40, y + 20, { steps: 4 });
    await v.page.mouse.up();
    await v.click(0, 300, 430);
    await v.page.keyboard.press('Delete');
    await v.click(0, 60, 550);
    await v.page.keyboard.press('Shift+ArrowRight');
    await v.page.keyboard.press('ArrowDown');
    await v.page.keyboard.press(`${MOD}+D`);
    await ui.undo(v.page);
    await ui.undo(v.page);
    await ui.redo(v.page);
    await v.download();
  },
};

async function fillForm(v) {
  await ui.field(v.page, 'applicant.name').fill('Alex Morgan');
  await ui.field(v.page, 'applicant.notes').fill('First line of notes\nSecond line');
  await ui.field(v.page, 'applicant.newsletter').click();
  await ui.field(v.page, 'applicant.tier').nth(1).click();
  await ui.field(v.page, 'applicant.country').selectOption({ label: 'Ireland' });
}

async function find(v, words, option) {
  await ui.openFind(v.page);
  if (option) await ui.findOption(v.page, option);
  await ui.findInput(v.page).fill(words);
  await ui.findCount(v.page).filter({ hasText: / of / }).waitFor();
}

const only = args.only?.split(',');
const unknown = only?.filter((name) => !SCENARIOS[name]) ?? [];
if (unknown.length) {
  console.error(`no such scenario: ${unknown.join(', ')}`);
  process.exit(2);
}
const names = Object.keys(SCENARIOS).filter((name) => !only || only.includes(name));
const browser = await chromium.launch({ executablePath: existsSync(CHROME) ? CHROME : undefined });

const run = async (name) => {
  const started = Date.now();
  const dir = join(out, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true, locale: 'en-GB', timezoneId: 'Europe/London' });
  context.setDefaultTimeout(15_000);
  const problems = [];
  const records = [];
  await context.addInitScript(() => {
    const go = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(options) {
      go.call(this, typeof options === 'object' ? { ...options, behavior: 'instant' } : options);
    };
  });
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (['blob:', 'data:'].includes(url.protocol)) return route.continue();
    if (url.origin !== ORIGIN) {
      problems.push(`request to another host: ${url.origin}`);
      return route.abort();
    }
    if (url.pathname === '/api/auth/me') {
      return route.fulfill({ json: { user: { email: 'golden@example.com', verified: true, createdAt: '2026-01-02 03:04:05', marketingOptIn: false } } });
    }
    if (url.pathname === '/api/downloads' && request.method() === 'POST') {
      const { byteSize, ...rest } = request.postDataJSON();
      records.push({ ...rest, byteSize: byteSize > 0 ? 'some' : byteSize });
      return route.fulfill({ status: 201, json: { ok: true } });
    }
    if (url.pathname.startsWith('/api/')) problems.push(`unexpected API call: ${request.method()} ${url.pathname}`);
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    // Chrome's hint about speed, for the editor sampling the colours behind a line of text.
    if (/^Canvas2D: Multiple readback/.test(m.text())) return;
    if (['error', 'warning'].includes(m.type())) problems.push(`console ${m.type()}: ${m.text()}`);
  });
  const visitor = new Visitor(page);
  try {
    await SCENARIOS[name](visitor);
    if (args.shots) await page.screenshot({ path: join(dir, 'screen.png') });
    for (const file of visitor.saved) await file.saveAs(join(dir, file.suggestedFilename()));
    await page.waitForTimeout(150);
    writeFileSync(join(dir, 'downloads.json'), `${JSON.stringify(records, null, 2)}\n`);
  } catch (error) {
    problems.push(`failed: ${error.message.split('\n').slice(0, 4).join(' | ')}`);
    await page.screenshot({ path: join(dir, 'failed.png') }).catch(() => undefined);
  }
  await context.close();
  console.log(`${problems.length ? 'PROBLEM' : 'ok     '} ${name} (${((Date.now() - started) / 1000).toFixed(1)}s, ${visitor.saved.length} file(s))${problems.map((p) => `\n        ${p}`).join('')}`);
  return problems.length;
};

const queue = [...names];
let bad = 0;
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
  while (queue.length) if (await run(queue.shift())) bad += 1;
}));
await browser.close();
console.log(`${names.length - bad} of ${names.length} scenarios recorded cleanly`);
process.exit(bad ? 1 : 0);
