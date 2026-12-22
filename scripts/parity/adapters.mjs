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
  zoomOut: (page) => page.getByTitle('Zoom out').click(),
  undo: (page) => page.getByTitle('Undo', { exact: true }).click(),
  redo: (page) => page.getByTitle('Redo', { exact: true }).click(),
  openPages: async (page) => {
    if (!(await page.locator('.sidebar').isVisible())) await page.getByTitle('Page thumbnails').click();
    await page.waitForSelector('.sidebar');
  },
  thumbAction: (page, index, label) => page.locator('[data-thumb-index]').nth(index).getByTitle(label, { exact: true }).click(),
  pagesButton: (page, label) => page.locator('.sidebar-foot').getByRole('button', { name: label }).click(),
  insertInput: '.sidebar-foot input[type=file]',
  openFind: (page) => page.getByTitle('Find text (Cmd/Ctrl+F)').click(),
  findInput: (page) => page.getByPlaceholder('Find in document'),
  findCount: (page) => page.locator('.panel .hint').first(),
  findButton: (page, label) => page.locator('.panel').getByRole('button', { name: label }).click(),
  findOption: (page, label) => page.locator('.panel').getByLabel(label).check(),
  openDocument: (page) => page.getByTitle('Watermark, page numbers, header and footer').click(),
  documentSection: (page, label) => page.locator('.panel-section').filter({ has: page.locator('strong', { hasText: new RegExp(`^${label}$`) }) }),
  dialog: (page) => page.getByRole('dialog'),
  downloadButton: (page) => page.getByRole('button', { name: 'Download PDF' }).click(),
};

/** The rebuilt editor before its new look: the same controls, under `/app`. */
const rebuilt = { ...classic, path: '/app' };

export const ADAPTERS = { classic, rebuilt };
