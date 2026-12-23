// How a scripted visitor finds the editor's controls (PLAN-megalife-structure.md, phase 0). A scenario in exports.mjs
// says what a person does, in page points; an adapter says which button that is. The look changes in phase 4 and the
// scenarios must not, so a new look is a new adapter here and nothing else.

/** The editor as it was at 0.2.2: Vite, one toolbar over two rows, side panels. */
const classic = {
  path: '/',
  fileInput: 'input[type=file][accept="application/pdf"]',
  page: '.page-wrap',
  pageShell: '.page-shell',
  pageCanvas: '.page-wrap canvas',
  textReady: '.line-hit',
  lineEditor: '.line-editor',
  blockEditor: '.block-editor',
  textBox: '.text-el.editing',
  noteBox: '.note-popover textarea',
  thumb: '[data-thumb-index]',
  resizeHandle: (corner) => `.handle-${corner}`,
  field: (page, name) => page.locator(`[title="${name}"]`),
  tool: (page, label) => page.locator('.toolbar').getByTitle(label, { exact: true }).click(),
  toggle: (page, label) => page.locator('.toolbar').getByTitle(label, { exact: true }).click(),
  setStyle: async (page, label, value) => {
    const control = page.locator('.toolbar').getByTitle(label, { exact: true });
    if (label === 'Font') await control.selectOption(value);
    else await control.fill(String(value));
  },
  zoom: async (page) => Number((await page.locator('.zoom-label').innerText()).replace('%', '')) / 100,
  /** A size whose label is exact, since every press is worked out from it. A fitted page is seldom that. */
  exactSize: async (page) => {
    for (let i = 0; i < 8 && (await classic.zoom(page)) > 1; i += 1) await page.getByTitle('Zoom out').click();
  },
  undo: (page) => page.getByTitle('Undo', { exact: true }).click(),
  redo: (page) => page.getByTitle('Redo', { exact: true }).click(),
  openPages: async (page) => {
    if (!(await page.locator('.sidebar').isVisible())) await page.getByTitle('Page thumbnails').click();
    await page.waitForSelector('.sidebar');
  },
  thumbAction: (page, index, label) => page.locator('[data-thumb-index]').nth(index).getByTitle(label, { exact: true }).click(),
  pagesButton: (page, label) => page.locator('.sidebar-foot').getByRole('button', { name: label }).click(),
  split: 'Split…',
  insertInput: '.sidebar-foot input[type=file]',
  openFind: (page) => page.getByTitle('Find text (Cmd/Ctrl+F)').click(),
  findInput: (page) => page.getByPlaceholder('Find in document'),
  findCount: (page) => page.locator('.panel .hint').first(),
  findButton: (page, label) => page.locator('.panel').getByRole('button', { name: label }).click(),
  findOption: (page, label) => page.locator('.panel').getByLabel(label).check(),
  openDocument: (page) => page.getByTitle('Watermark, page numbers, header and footer').click(),
  documentSection: (page, label) => page.locator('.panel-section').filter({ has: page.locator('strong', { hasText: new RegExp(`^${label}$`) }) }),
  watermarkWords: (section) => section.locator('.panel-fields > input'),
  onTheLeft: (section) => section.getByPlaceholder('left'),
  dialog: (page) => page.getByRole('dialog'),
  /** One of the ways a dialog offers: to type a signature, to lead a link to a page. */
  way: (dialog, label) => dialog.getByRole('button', { name: label, exact: true }).click(),
  downloadButton: (page) => page.getByRole('button', { name: 'Download PDF' }).click(),
};

const tools = (page) => page.getByRole('complementary', { name: 'Tools' });
const panel = (page) => page.getByRole('complementary', { name: 'Side panel' });
const openPanel = (name) => (page) => page.getByRole('tab', { name, exact: true }).click();

/** The rebuilt editor: tools in a sidebar, one panel with tabs, dialogs in Mantine. */
const rebuilt = {
  ...classic,
  path: '/app',
  page: '[data-page]',
  pageShell: '[data-page-id]',
  pageCanvas: '[data-page] canvas',
  textReady: '[data-line]',
  lineEditor: '[aria-label="Text of this line"]',
  blockEditor: '[aria-label="Text of this paragraph"]',
  textBox: '[data-text-box="typing"]',
  noteBox: '[data-note-box]',
  resizeHandle: (corner) => `[data-handle="${corner}"]`,
  tool: (page, label) => tools(page).getByRole('button', { name: label, exact: true }).click(),
  toggle: (page, label) => panel(page).getByRole('button', { name: label, exact: true }).click(),
  setStyle: async (page, label, value) => {
    await openPanel('Style')(page);
    if (label === 'Font') await panel(page).getByLabel('Font', { exact: true }).selectOption(value);
    else await panel(page).getByLabel(label === 'Colour' ? 'Another colour' : label).fill(String(value));
  },
  zoom: async (page) => Number((await page.getByTitle('Choose a size').innerText()).replace('%', '')) / 100,
  exactSize: async (page) => {
    await page.getByTitle('Choose a size').click();
    await page.getByRole('menuitem', { name: '100%', exact: true }).click();
    await page.getByRole('menu').waitFor({ state: 'detached' });
  },
  openPages: openPanel('Pages'),
  pagesButton: (page, label) => panel(page).getByRole('button', { name: label, exact: true }).click(),
  split: 'Split',
  insertInput: '[data-insert-pdf]',
  openFind: openPanel('Find'),
  findCount: (page) => panel(page).getByRole('status'),
  findButton: (page, label) => panel(page).getByRole('button', { name: label }).click(),
  findOption: (page, label) => panel(page).getByLabel(label).check(),
  openDocument: openPanel('Document'),
  documentSection: (page, label) => page.locator(`[data-decoration="${label}"]`),
  watermarkWords: (section) => section.getByLabel('Words'),
  onTheLeft: (section) => section.getByLabel('On the left'),
  way: (dialog, label) => dialog.getByRole('tab', { name: label, exact: true }).click(),
};

export const ADAPTERS = { classic, rebuilt };
