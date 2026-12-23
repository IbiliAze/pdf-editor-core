////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { dragOver, elements, freshEditor } from '../../test/editor';
import { installEngine, openBytes, openWritten } from '../../test/engine';
import { layered } from '../../test/layers';
import { contains, element } from '../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, type Line } from '../document';
import { buildPdf } from '../export';
import { addElement, editor, removeElements, type ExportOptions } from '../workspace';
import { download } from '../export/application/download';
import { exportStateOf } from '../export/application/exportState';
import { saveFile } from '../export/infrastructure/saveFile';
import { deletePages, rotatePages } from '../pages/application/pageActions';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { chooseKind, FIELD_TOOL } from './application/fieldTool';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isField, type FieldElement } from './domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../export/infrastructure/saveFile', () => ({ saveFile: vi.fn() }));

/** A field is named by the words beside it. Those are the ones that somebody sees, and the file tells none that are hidden. */

const { get } = openDocument;

beforeEach(() => {
  installEngine();
  freshEditor();
});

/** Two pages of 400 by 300. Before each field to come stands what it is for. */
const open = async (): Promise<void> => {
  await openWritten([
    {
      lines: [
        ['KESTREL', 40, 250],
        ['Name of HERON', 40, 200],
        ['Town', 40, 150],
      ],
    },
    { lines: [['Second page', 40, 250]] },
  ]);
  editor.set({ tool: FIELD_TOOL });
};
const press = (x: number, y: number, page = 0) => dragOver(get().pages[page], [{ x, y }]);
const fields = (): FieldElement[] => elements().filter(isField);
const lineOf = (text: string): Line => get().pageText[get().pages[0].id].lines.find(line => line.text === text)!;
const put = (value: object, page = 0): number => {
  const id = nid();
  addElement(element({ id, pageId: get().pages[page].id, ...value }));
  return id;
};
const cover = (x: number, y: number, w: number, h: number, page = 0) => put({ type: 'whiteout', x, y, w, h, color: '#ffffff' }, page);
const shape = (kind: string, x: number, y: number, w: number, h: number) =>
  put({ type: 'shape', shape: kind, x, y, w, h, color: '#111827', strokeWidth: 1, fill: '#fde68a', opacity: 1 });
const reword = (line: Line, text: string) => put({ type: 'edit', lineId: line.id, text, bg: '#ffffff', color: '#111827' });
const crop = (x: number, y: number, w: number, h: number, at = 0) =>
  get().setNow(s => ({ ...s, pages: s.pages.map((page, i) => (i === at ? { ...page, crop: { x, y, w, h } } : page)) }));
const say = (text: string, x: number, y: number) =>
  put({ type: 'text', x, y, w: 100, text, size: 12, color: '#111827', font: { family: 'Arimo', bold: false, italic: false } });

const file = async (options?: ExportOptions) => {
  const told: string[] = [];
  const bytes = await buildPdf(exportStateOf(), { tell: note => told.push(note), ...options });
  const names = (await PDFDocument.load(bytes))
    .getForm()
    .getFields()
    .map(field => field.getName());
  return { bytes, names, told };
};

describe('the words that a new field is named by', () => {
  it('are none that a white-out or a redaction lies over', async () => {
    await open();
    press(130, 100);
    cover(36, 36, 80, 18);
    press(130, 50);
    put({ type: 'redact', x: 36, y: 136, w: 40, h: 18 });
    press(130, 150);
    expect(fields().map(({ name, label, heard }) => [name, label, heard?.length])).toEqual([
      ['Name of HERON', 'Name of HERON', 2],
      ['Text 1', '', undefined],
      ['Text 2', '', undefined],
    ]);
  });

  it('are none that a round shape lies over, which tells what it hides in thin bands', async () => {
    await open();
    shape('ellipse', 20, 40, 110, 13);
    press(140, 50);
    shape('ellipse', 20, 80, 130, 30);
    press(150, 100);
    expect(fields().map(({ name }) => name)).toEqual(['Text 1', 'Text 2']);
  });

  it('are the ones that are left where only some are covered, and never half a word', async () => {
    await open();
    const { x, width } = lineOf('Name of HERON');
    // From the middle of its last word on.
    cover(x + width - 20, 86, 60, 20);
    press(130, 100);
    expect(fields()[0].name).toBe('Name of');
  });

  it('do not go together when something between them is covered', async () => {
    await open();
    const { x, width } = lineOf('Name of HERON');
    cover(x + 36, 86, 10, 20);
    press(x + width + 5, 100);
    expect(fields()[0].name).toBe('HERON');
  });

  it('are none outside the part of the page that is shown', async () => {
    await open();
    crop(125, 20, 250, 250);
    press(135, 100);
    expect(fields()[0].name).toBe('Text 1');
  });

  it('are the ones that are inside that part where it cuts through a line', async () => {
    await open();
    const { x, width } = lineOf('Name of HERON');
    // Its last word is outside, and its first one the next time. The middle of the line is in the part that is shown.
    crop(0, 20, x + width - 25, 250);
    chooseKind('checkbox');
    press(60, 112);
    chooseKind('text');
    crop(x + 30, 20, 250, 250);
    press(135, 100);
    // What somebody wrote does not tell where its letters are, so it is not known what is left of it.
    say('Address of OSPREY', 60, 190);
    press(180, 197);
    expect(fields().map(({ name }) => name)).toEqual(['Name of', 'of HERON', 'Text 1']);
  });

  it('are none on a layer that is off', async () => {
    await openBytes(await layered({ words: 'KESTREL' }));
    editor.set({ tool: FIELD_TOOL });
    press(110, 96);
    expect(fields()[0].name).toBe('Text 1');
  });

  it('are all of them where a white-out for something else only touches them', async () => {
    await open();
    const { x, width } = lineOf('Name of HERON');
    cover(x + width - 0.5, 86, 60, 20);
    cover(36, 104, 100, 20);
    press(135, 100);
    expect(fields()[0].name).toBe('Name of HERON');
  });

  it('are what a line says now that was changed, and what somebody wrote on the page', async () => {
    await open();
    reword(lineOf('KESTREL'), 'Full name: ____');
    press(140, 50);
    say('Phone', 40, 190);
    press(140, 197);
    expect(fields().map(({ name, label }) => [name, label])).toEqual([
      ['Full name', 'Full name'],
      ['Phone', 'Phone'],
    ]);
    expect((await file()).names).toEqual(['Full name', 'Phone']);
  });

  it('are none that lie under something that was put over them, and none of a line that says nothing any more', async () => {
    await open();
    say('MERLIN', 40, 190);
    shape('rect', 30, 180, 100, 30);
    press(140, 197);
    reword(lineOf('KESTREL'), '');
    press(140, 50);
    say('OSPREY', 40, 230);
    put({ type: 'redact', x: 60, y: 225, w: 10, h: 20 });
    press(140, 237);
    // What is written over a redaction is there to be read.
    say('Reference', 40, 230);
    press(140, 237);
    expect(fields().map(({ name }) => name)).toEqual(['Text 1', 'Text 2', 'Text 3', 'Reference']);
  });
});

describe('a field in the file', () => {
  it('does not tell words that were covered or changed after it had its name from them', async () => {
    await open();
    press(130, 50);
    press(130, 100);
    get().setFormValue('KESTREL', 'mine');
    expect((await file()).names).toEqual(['KESTREL', 'Name of HERON']);
    cover(36, 36, 80, 18);
    reword(lineOf('Name of HERON'), 'Name');
    const { bytes, names, told } = await file();
    for (const word of ['KESTREL', 'HERON']) expect([word, contains(bytes, word)]).toEqual([word, false]);
    expect(names).toEqual(['Text 1', 'Text 2']);
    expect((await PDFDocument.load(bytes)).getForm().getTextField('Text 1').getText()).toBe('mine');
    expect(told).toEqual([
      'A field on page 1 had its name from words that nobody sees in the file, so it is called “Text 1” there.',
      'A field on page 1 had its name from words that nobody sees in the file, so it is called “Text 2” there.',
    ]);
  });

  it('does not tell words that were removed because they stand elsewhere too', async () => {
    await open();
    press(130, 50);
    say('KESTREL', 40, 230);
    expect((await file()).names).toEqual(['KESTREL']);
    put({ type: 'redact', x: 36, y: 36, w: 80, h: 18 });
    // The other one is seen, and somebody typed it, so it stays.
    expect((await file()).names).toEqual(['Text 1']);
  });

  it('does not tell words that were cropped off after it had its name from them, on its own page or on another', async () => {
    await open();
    press(130, 100);
    chooseKind('radio');
    press(130, 50);
    press(130, 50, 1);
    removeElements([fields()[1].id]);
    crop(30, 20, 350, 250);
    expect(await file()).toMatchObject({ names: ['Name of HERON', 'KESTREL'], told: [] });
    crop(125, 20, 250, 250);
    const { bytes, names } = await file();
    for (const word of ['KESTREL', 'HERON']) expect([word, contains(bytes, word)]).toEqual([word, false]);
    expect(names).toEqual(['Text 1', 'Choice 1']);
    // Here the last word of one of them is outside, and the other is inside.
    crop(0, 20, 80, 250);
    expect((await file()).names).toEqual(['Text 1', 'KESTREL']);
  });

  it('keeps its name as long as the words are seen, however they are set and wherever they stand now', async () => {
    await open();
    press(130, 50);
    reword(lineOf('KESTREL'), 'KESTREL:');
    const id = say('Phone', 40, 190);
    press(140, 197);
    get().updateElement(id, el => ({ ...el, x: 200, y: 250 }) as never);
    // It touches the words, and hides none.
    cover(36, 28, 80, 13);
    expect(await file()).toMatchObject({ names: ['KESTREL', 'Phone'], told: [] });
    rotatePages([get().pages[0].id], 90);
    await get().ensureAllPageText();
    expect(await file()).toMatchObject({ names: ['KESTREL', 'Phone'], told: [] });
    // It said so once, and does not any more.
    removeElements([id]);
    expect((await file()).names).toEqual(['KESTREL', 'Text 1']);
  });

  it('does not tell them on a page that was turned either, nor where they were read by an older editor', async () => {
    await open();
    press(130, 50);
    get().setNow(s => ({ ...s, elements: s.elements.map(el => (isField(el) ? { ...el, heard: el.heard?.map(({ as, at }) => ({ as, at })) } : el)) }) as never);
    expect((await file()).names).toEqual(['KESTREL']);
    rotatePages([get().pages[0].id], 90);
    await get().ensureAllPageText();
    expect((await file()).names).toEqual(['KESTREL']);
    cover(244, 36, 18, 80);
    expect((await file()).names).toEqual(['Text 1']);
  });

  it('tells none of another page that they are hidden on, or that is not in the file', async () => {
    await open();
    chooseKind('radio');
    press(130, 50);
    press(130, 50, 1);
    removeElements([fields()[0].id]);
    const [first, second] = get().pages;
    expect(fields().map(({ name }) => name)).toEqual(['KESTREL']);
    expect((await file()).names).toEqual(['KESTREL']);
    // They are seen on their page, which is not in this file.
    const { bytes, told } = await file({ pageIds: [second.id] });
    expect(contains(bytes, 'KESTREL')).toBe(false);
    expect(told).toEqual(['A field on page 2 had its name from words that nobody sees in the file, so it is called “Choice 1” there.']);
    const id = cover(200, 200, 20, 20);
    expect((await file()).names).toEqual(['KESTREL']);
    removeElements([id]);
    cover(36, 36, 80, 18);
    expect((await file()).names).toEqual(['Choice 1']);
    deletePages([first.id]);
    expect(contains((await file()).bytes, 'KESTREL')).toBe(false);
  });

  it('knows where the words are on another page, also after that was turned, so what is removed elsewhere on it takes none away', async () => {
    await open();
    chooseKind('radio');
    press(130, 50);
    press(130, 50, 1);
    removeElements([fields()[0].id]);
    put({ type: 'redact', x: 200, y: 200, w: 40, h: 20 });
    expect(await file()).toMatchObject({ names: ['KESTREL'], told: [] });
    // They stand at the right now, from the top down, and nothing is where they were.
    rotatePages([get().pages[0].id], 90);
    await get().ensureAllPageText();
    put({ type: 'redact', x: 36, y: 36, w: 80, h: 18 });
    expect(await file()).toMatchObject({ names: ['KESTREL'], told: [] });
    // Of a field that does not tell how the page was turned, they may be there.
    const now = get().snapshot();
    const without = (el: FieldElement) => ({ ...el, heard: el.heard?.map(({ turn: _, ...words }) => words) });
    get().setNow(s => ({ ...s, elements: s.elements.map(el => (isField(el) ? without(el) : el)) }) as never);
    expect((await file()).names).toEqual(['Choice 1']);
    get().setNow(() => now);
    put({ type: 'redact', x: 244, y: 36, w: 18, h: 80 });
    expect((await file()).names).toEqual(['Choice 1']);
  });

  it('keeps its name when its page was not read again since the document was opened, and loses it all the same when the words are covered', async () => {
    await open();
    press(130, 100);
    chooseKind('radio');
    press(130, 50);
    press(130, 50, 1);
    removeElements([fields()[1].id]);
    cover(200, 200, 20, 20);
    const names = async () => {
      // As a document is that was opened again from the library.
      openDocument.set({ pageText: {}, formFields: {} });
      vi.mocked(saveFile).mockClear();
      await download([{}]);
      const form = (await PDFDocument.load(vi.mocked(saveFile).mock.calls[0][0] as Uint8Array)).getForm();
      return form.getFields().map(field => field.getName());
    };
    expect(await names()).toEqual(['Name of HERON', 'KESTREL']);
    expect(editor.get().notice).toEqual({ type: 'success', msg: 'Downloaded letter.pdf.' });
    cover(36, 36, 80, 18);
    expect(await names()).toEqual(['Name of HERON', 'Choice 1']);
    expect(editor.get().notice?.msg).toContain('A field on page 2 had its name from words that nobody sees in the file');
  });
});
