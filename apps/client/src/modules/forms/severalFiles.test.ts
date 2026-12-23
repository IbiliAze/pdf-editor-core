////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { dragOver, elements, freshEditor } from '../../test/editor';
import { fileOf, installEngine } from '../../test/engine';
import { contains } from '../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type FormField } from '../document';
import { buildPdf } from '../export';
import { editor, insertPdf } from '../workspace';
import { exportStateOf } from '../export/application/exportState';
import { deletePages } from '../pages/application/pageActions';
import { redo, undo } from '../workspace/application/elements';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { chooseKind, FIELD_TOOL, groupInHand } from './application/fieldTool';
import { removeFromFile } from './application/fileFields';
import { takenNames } from './application/fieldNames';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isField, newField, type FieldElement, type FieldKind } from './domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

/** Fields of one name have one answer between them, and a document may be made of several files. */

const { get } = openDocument;

beforeEach(() => {
  installEngine();
  freshEditor();
});

/** A form of so many pages with these fields and their answers, all on its last page. */
const form = async (answers: Record<string, string>, pages = 1): Promise<PDFDocument> => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) doc.addPage([400, 300]);
  for (const [i, [name, text]] of Object.entries(answers).entries()) {
    const field = doc.getForm().createTextField(name);
    field.setText(text);
    field.addToPage(doc.getPage(pages - 1), { x: 40, y: 240 - i * 40, width: 120, height: 20 });
  }
  return doc;
};
const saved = async (doc: PDFDocument, name = 'more.pdf'): Promise<File> => fileOf(await doc.save(), name);
const open = async (answers: Record<string, string>, pages?: number): Promise<void> => {
  await get().openFile(await saved(await form(answers, pages)));
  await get().ensurePageText(get().pages[0].id);
};
const insert = async (doc: PDFDocument): Promise<void> => {
  await insertPdf(await saved(doc), null);
  await get().ensurePageText(get().pages.at(-1)!.id);
};
const values = () => get().formValues;
const fieldOn = (page: number, name: string): FormField => get().formFields[get().pages[page].id].find(field => field.name === name)!;

describe('taking a field away', () => {
  it('takes what was typed in it, but for what a field of another file is filled in with too', async () => {
    await open({ name: 'was one', town: 'Leeds' });
    await insert(await form({ name: 'was two' }));
    get().setFormValue('name', 'KESTREL');
    get().setFormValue('town', 'York');
    removeFromFile(fieldOn(0, 'town'));
    expect(values()).toEqual({ name: 'KESTREL' });
    removeFromFile(fieldOn(0, 'name'));
    expect(values()).toEqual({ name: 'KESTREL' });
    expect(contains(await buildPdf(exportStateOf(), {}), 'KESTREL')).toBe(true);
    // The other one was the last of this name.
    removeFromFile(fieldOn(1, 'name'));
    expect(values()).toEqual({});
    expect(contains(await buildPdf(exportStateOf(), {}), 'KESTREL')).toBe(false);
    undo();
    expect(values()).toEqual({ name: 'KESTREL' });
  });

  it('thinks of pages of the other file that nobody has looked at, and of none that are gone', async () => {
    await open({ name: 'was one' });
    await insertPdf(await saved(await form({ name: 'was two' }, 2)), null);
    get().setFormValue('name', 'KESTREL');
    const [first, second, third] = get().pages;
    expect(get().formFields[third.id]).toBeUndefined();
    removeFromFile(fieldOn(0, 'name'));
    expect(values()).toEqual({ name: 'KESTREL' });
    undo();
    // Its last page had the field. Once that is read and gone, there is none.
    await get().ensureAllPageText();
    deletePages([third.id]);
    expect(get().pages.map(({ id }) => id)).toEqual([first.id, second.id]);
    removeFromFile(fieldOn(0, 'name'));
    expect(values()).toEqual({});
  });

  it('keeps an answer when it is not known what the other file has', async () => {
    await open({ name: 'was one' });
    await insertPdf(await saved(await form({ name: 'was two' })), null);
    get().setFormValue('name', 'KESTREL');
    // As a document is when the browser had kept it: nothing was asked of its files yet.
    const [first, second] = Object.values(get().sources);
    openDocument.set({ sources: { [first.id]: first, [second.id]: { ...second, pdfjs: Object.create(second.pdfjs) } } });
    removeFromFile(fieldOn(0, 'name'));
    expect(values()).toEqual({ name: 'KESTREL' });
  });
});

describe('another file that is added', () => {
  const add = (...fields: [kind: FieldKind, over: Partial<FieldElement>][]): void =>
    get().setNow(s => ({
      ...s,
      elements: fields.map(([kind, over], i) => ({ ...newField(kind), id: i + 1, pageId: s.pages[0].id, x: 40, y: 200, name: kind, ...over })),
    }));
  const fields = (): FieldElement[] => elements().filter(isField);

  it('has its own answers, and a field that was called the same here has another name from then on, with what was typed in it', async () => {
    await open({});
    add(['text', { name: 'name', label: 'Your name' }], ['text', { name: 'phone' }]);
    get().setFormValue('name', 'typed here');
    get().setFormValue('phone', '020 7946 0000');
    const past = get().past.length;
    await insert(await form({ name: 'KESTREL' }));
    expect(fields().map(({ name, label }) => [name, label])).toEqual([
      ['name 2', 'Your name'],
      ['phone', ''],
    ]);
    expect(values()).toEqual({ 'name 2': 'typed here', phone: '020 7946 0000' });
    const bytes = await buildPdf(exportStateOf(), {});
    expect(contains(bytes, 'KESTREL')).toBe(true);
    const written = (await PDFDocument.load(bytes)).getForm();
    expect(written.getTextField('name 2').getText()).toBe('typed here');

    // All of it is one step.
    expect(get().past).toHaveLength(past + 1);
    undo();
    expect(get().pages).toHaveLength(1);
    expect([fields()[0].name, values()]).toEqual(['name', { name: 'typed here', phone: '020 7946 0000' }]);
    redo();
    expect([fields()[0].name, values()['name 2']]).toEqual(['name 2', 'typed here']);
  });

  it('is asked for all of its names, on every page and in no list as well', async () => {
    await open({});
    add(['text', { name: 'far' }], ['text', { name: 'loose' }], ['text', { name: 'group' }], ['text', { name: 'group.second' }]);
    const doc = await form({ far: 'one', 'group.first': 'two' }, 3);
    doc
      .getPage(1)
      .node.set(
        PDFName.of('Annots'),
        doc.context.obj([{ Type: 'Annot', Subtype: 'Widget', FT: 'Tx', T: PDFString.of('loose'), V: PDFString.of('three'), Rect: [40, 40, 100, 60] }]),
      );
    await insertPdf(await saved(doc), null);
    // Nobody has looked at any of its pages, and the next field that is added here is told of them too.
    expect([...takenNames()].sort()).toEqual(['far', 'far 2', 'group 2', 'group.first', 'group.second', 'loose', 'loose 2']);
    expect(Object.keys(get().formFields)).toHaveLength(1);
    expect(fields().map(({ name }) => name)).toEqual(['far 2', 'loose 2', 'group 2', 'group.second']);
  });

  it('is known by its names when it came before any field did', async () => {
    await open({});
    await insertPdf(await saved(await form({ far: 'one' }, 3)), null);
    expect([...takenNames()]).toEqual(['far']);
  });

  it('gives a group one other name, and the next button still joins it', async () => {
    await open({});
    editor.set({ tool: FIELD_TOOL });
    chooseKind('radio');
    for (const y of [50, 80]) dragOver(get().pages[0], [{ x: 40, y }]);
    editor.set({ selectedIds: [] });
    expect(groupInHand()).toBe('Choice 1');
    get().setFormValue('Choice 1', 'Option 2');
    await insert(await form({ 'Choice 1': 'theirs', 'Choice 2': 'theirs' }));
    expect(fields().map(({ name }) => name)).toEqual(['Choice 3', 'Choice 3']);
    expect(values()).toEqual({ 'Choice 3': 'Option 2' });
    expect(groupInHand()).toBe('Choice 3');
  });

  it('is added all the same when its form cannot be read, and changes nothing where no name is in both', async () => {
    await open({});
    add(['text', { name: 'name' }]);
    const before = elements();
    await insert(await form({ other: 'theirs' }));
    expect(elements()).toEqual(before);
    const engine = Object.getPrototypeOf(Object.values(get().sources)[0].pdfjs) as { getFieldObjects: () => Promise<null> };
    vi.spyOn(engine, 'getFieldObjects').mockRejectedValue(new Error('no form'));
    await insertPdf(await saved(await form({ name: 'theirs' })), null);
    expect(get().pages).toHaveLength(3);
    // Its pages say it as well.
    expect(fields()[0].name).toBe('name 2');
  });
});
