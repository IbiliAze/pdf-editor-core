////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createCanvas } from '@napi-rs/canvas';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { drawnPage, fileOf, installEngine, readBack, written } from '../../../test/engine';
import { installIndexedDb, installTab } from '../../../test/indexedDb';
import { bufferOf, element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, sid, wholeOf } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { deletePages, duplicatePages, insertBlank, movePages, rotatePages } from '../../pages/application/pageActions';
import { startBlockEdit, startLineEdit, updateSessionText } from '../../text/application/sessions';
import { addElement, commitSession, hasUnsavedWork, insertPdf, openPdf, type ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { inTurn, startKeeping } from './keeping';
import { library } from './library';
import { openRecent, refreshRecent } from './recent';
////////////////////////////////////////////////////////////////////////////////////////??

const { get } = openDocument;

const PARAGRAPH: [string, number, number][] = [
  ['The first line of a paragraph that goes on', 40, 180],
  ['with a second line which is as long as that', 40, 166],
  ['and then it ends here.', 40, 152],
];

/** A letter of three pages with a form on the first, in the editor's own font. */
const letter = async (): Promise<File> => {
  const doc = await written([
    { lines: [['Quarterly report', 40, 250, 20], ...PARAGRAPH] },
    { lines: [['Second page', 40, 200]] },
    { lines: [['Third page', 40, 200]] },
  ]);
  const form = doc.getForm();
  const [first] = doc.getPages();
  form.createTextField('name').addToPage(first, { x: 40, y: 90, width: 160, height: 18 });
  form.createCheckBox('agreed').addToPage(first, { x: 220, y: 90, width: 14, height: 14 });
  form.createDropdown('town').addToPage(first, { x: 250, y: 90, width: 90, height: 18 });
  form.getDropdown('town').setOptions(['Leeds', 'York']);
  return fileOf(await doc.save(), 'report.pdf');
};

const picture = async (mime: 'image/png' | 'image/jpeg') => {
  const canvas = createCanvas(40, 20);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c2410c';
  ctx.fillRect(0, 0, 40, 20);
  const bytes = mime === 'image/png' ? await canvas.encode('png') : await canvas.encode('jpeg');
  return { id: sid('img'), bytes: bufferOf(bytes), mime, url: 'blob:picture', width: 40, height: 20 };
};

/** Every kind of change there is, on a document of two files. */
const workOnIt = async (): Promise<void> => {
  await openPdf(await letter(), 400);
  await get().ensureAllPageText();
  const [first, second, third] = get().pages;
  const { lines, blocks } = get().pageText[first.id];
  startLineEdit(lines[0], null, wholeOf(first));
  updateSessionText('Annual report');
  commitSession();
  startBlockEdit(
    blocks.find(block => block.lineIds.length === 3)!,
    lines,
    null,
    wholeOf(first),
  );
  updateSessionText('A paragraph that says something else, at some length, so that it is wrapped again.');
  commitSession();
  get().setFormValue('name', 'Ada Example');
  get().setFormValue('agreed', true);
  get().setFormValue('town', 'York');
  for (const mime of ['image/png', 'image/jpeg'] as const) {
    const asset = await picture(mime);
    get().addAsset(asset);
    addElement(element({ id: nid(), type: 'image', pageId: second.id, x: 20, y: 30, w: 80, h: 40, assetId: asset.id, kind: 'image' }));
  }
  addElement(element({ id: nid(), type: 'note', pageId: second.id, x: 200, y: 30, text: 'Look at this', color: '#fde68a' }));
  addElement(element({ id: nid(), type: 'link', pageId: second.id, x: 200, y: 80, w: 60, h: 20, target: { kind: 'page', pageId: third.id } }));
  await insertPdf(
    fileOf(await (await written([{ size: [300, 200], lines: [['From another file', 20, 100]] }, { lines: [['Not wanted', 20, 100]] }])).save(), 'more.pdf'),
    first.id,
  );
  deletePages([get().pages[2].id]);
  rotatePages([second.id], 90);
  movePages([third.id], 0);
  duplicatePages([second.id]);
  insertBlank(first.id, 'A4');
  get().setDecorations({
    watermark: { text: 'Draft', font: { family: 'Arimo', bold: true, italic: false }, size: 40, color: '#dc2626', opacity: 0.2, angle: 30, pages: 'all' },
  });
  get().setParts({ odd: { words: ['kept', 7, null, true], nested: { deep: [[1, 2]] } } } as never);
};

/** The file as it is written now. The clock and chance are the same each time, so that two files can be compared byte for byte. */
const exported = async (options: ExportOptions = {}): Promise<Uint8Array> => {
  await get().ensureAllPageText();
  let n = 0;
  vi.spyOn(Math, 'random').mockImplementation(() => ((n = (n * 16807 + 11) % 2147483647), n / 2147483647));
  vi.setSystemTime(Date.UTC(2026, 11, 22));
  return buildPdf(exportStateOf(), options);
};

let stop = (): void => undefined;
/** The editor in a tab that was just opened. What is in the browser is there still. */
const newTab = (): void => {
  stop();
  freshEditor();
  stop = startKeeping();
};
/** Waits until all that is to be written has been. */
const kept = async (): Promise<void> => {
  await vi.waitFor(() => expect(hasUnsavedWork()).toBe(false), { timeout: 5_000 });
  await inTurn(async () => undefined);
};
const openNewest = async (): Promise<void> => {
  await refreshRecent();
  const before = get().documentId;
  await openRecent(library.get().recent![0]);
  await vi.waitFor(() => expect(get().documentId).not.toBe(before), { timeout: 5_000 });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  installEngine();
  installIndexedDb();
  installTab();
  newTab();
});
afterEach(() => stop());

describe('a document that is opened again from this browser', () => {
  it('is the one that was left: the same work, and the same file to the last byte', async () => {
    await workOnIt();
    await kept();
    const before = get().snapshot();
    const file = await exported();
    expect((await readBack(file)).map(({ text }) => text).join(' ')).toContain('From another file');

    newTab();
    await openNewest();
    expect(get().snapshot()).toEqual(before);
    expect(get()).toMatchObject({ fileName: 'report', past: [], future: [] });
    expect(await exported()).toEqual(file);
  });

  it('is written in place as before, when it is still the one file', async () => {
    await openPdf(await letter(), 400);
    await get().ensureAllPageText();
    get().setFormValue('name', 'Ada Example');
    startLineEdit(get().pageText[get().pages[1].id].lines[0], null, wholeOf(get().pages[1]));
    updateSessionText('Page two');
    commitSession();
    await kept();
    const files = [await exported(), await exported({ flattenForms: true })];

    newTab();
    await openNewest();
    expect([await exported(), await exported({ flattenForms: true })]).toEqual(files);
  });

  it('keeps what is marked to be removed out of the file, as it did before', async () => {
    await openPdf(await letter(), 400);
    addElement(element({ id: nid(), type: 'redact', pageId: get().pages[1].id, x: 30, y: 80, w: 200, h: 40 }));
    await kept();
    const before = await exported();
    newTab();
    await openNewest();
    const file = await exported();
    expect(file).toEqual(before);
    const words = (await readBack(file)).map(({ text }) => text);
    expect(words).toContain('Third page');
    expect(words.join(' ')).not.toMatch(/Second/);
    // Black where the words were.
    expect((await drawnPage(file, 2)).at(60, 100)).toBe('#000000');
  });

  it('goes on with numbers and names of its own', async () => {
    await workOnIt();
    await kept();
    newTab();
    await openNewest();
    const numbers = new Set(get().elements.map(({ id }) => id));
    const names = new Set(get().pages.map(({ id }) => id));
    expect(numbers.has(nid())).toBe(false);
    duplicatePages(get().pages.map(({ id }) => id));
    insertBlank(null, 'same');
    expect(new Set(get().elements.map(({ id }) => id)).size).toBe(get().elements.length);
    expect(new Set(get().pages.map(({ id }) => id)).size).toBe(names.size * 2 + 1);
  });
});
