////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDict, PDFDocument, PDFName, PDFNumber, PDFSignature, PDFString, type PDFPage, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { drawnPage, fileOf, installEngine } from '../../../test/engine';
import { contains } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib, rotatePointForPage } from '../../document';
import { buildPdf } from '../../export';
import { exportStateOf } from '../../export/application/exportState';
import { duplicatePages } from '../../pages/application/pageActions';
import type { ExportOptions } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { newField, turned, type FieldElement, type FieldKind } from '../domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  installEngine();
  freshEditor();
});

let lastId = 0;

/** Words that Helvetica cannot write, so they are drawn in a font that comes with the file. Without a browser there is no Helvetica to see. */
const SEEN = 'Łódź';

const field = (kind: FieldKind, over: Partial<FieldElement> = {}): FieldElement => ({
  ...newField(kind),
  id: (lastId += 1),
  pageId: '',
  name: kind,
  x: 40,
  y: 40,
  ...over,
});

/** Opens a file, puts these on its first page, or on the one they name by its number, and answers for writing it. */
const editing = async (doc: PDFDocument, added: readonly FieldElement[], more: { formValues?: Record<string, string | boolean>; elements?: object[] } = {}) => {
  const bytes = await doc.save({ updateFieldAppearances: false });
  await openDocument.get().openFile(fileOf(bytes));
  await openDocument.get().ensureAllPageText();
  const [first] = openDocument.get().pages;
  const elements = [...added, ...((more.elements ?? []) as FieldElement[])].map(el => ({ ...el, pageId: el.pageId || first.id }));
  openDocument.get().setNow(s => ({ ...s, elements, formValues: more.formValues ?? {} }));
};

const write = (options?: ExportOptions): Promise<Uint8Array> => buildPdf(exportStateOf(), options);

interface Widget {
  id: string;
  fieldName: string;
  fieldType: string;
  fieldValue: unknown;
  alternativeText: string;
  rect: number[];
  rotation: number;
  subtype: string;
}

/** The boxes of a page in the order of the file, as pdf.js reads them. */
const boxesOf = async (bytes: Uint8Array, page = 1): Promise<Widget[]> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const found = (await (await doc.getPage(page)).getAnnotations()) as Widget[];
  await doc.destroy();
  return found.filter(({ subtype }) => subtype === 'Widget');
};

const newFile = async (size: [number, number] = [400, 300]): Promise<{ doc: PDFDocument; page: PDFPage }> => {
  const doc = await PDFDocument.create();
  return { doc, page: doc.addPage(size) };
};

/** Whether anything that is not white lies in a box of the page as it is drawn, less its rim. */
const isInked = async (bytes: Uint8Array, { x, y, w, h }: { x: number; y: number; w: number; h: number }, rim = 2): Promise<boolean> => {
  const { at } = await drawnPage(bytes);
  for (let px = Math.ceil(x + rim); px < x + w - rim; px += 1)
    for (let py = Math.ceil(y + rim); py < y + h - rim; py += 1) if (at(px, py) !== '#ffffff') return true;
  return false;
};

const ALL: readonly FieldKind[] = ['text', 'checkbox', 'radio', 'dropdown', 'date', 'signature'];

const oneOfEach = (): FieldElement[] => [
  field('text', { y: 20, start: 'Sam Patel', label: 'Your name', required: true, maxLen: 40 }),
  field('checkbox', { y: 60, start: true }),
  field('radio', { y: 90, name: 'pay', option: 'Card', label: 'How to pay' }),
  field('radio', { y: 110, name: 'pay', option: 'Cash', label: 'How to pay', start: true }),
  field('dropdown', { y: 140, options: ['Tea', 'Coffee'], start: 'Coffee' }),
  field('date', { y: 180, readOnly: true }),
  field('signature', { y: 220 }),
];

describe('a field that is added to a file', () => {
  it('is a field of a form: every kind, with its value, and with nothing left to the reader to draw', async () => {
    const { doc } = await newFile();
    await editing(doc, oneOfEach());
    const written = await PDFDocument.load(await write());
    const form = written.getForm();
    expect(form.getTextField('text').getText()).toBe('Sam Patel');
    expect(form.getTextField('text').getMaxLength()).toBe(40);
    expect(form.getTextField('text').isRequired()).toBe(true);
    expect(form.getCheckBox('checkbox').isChecked()).toBe(true);
    expect(form.getRadioGroup('pay').getOptions()).toEqual(['Card', 'Cash']);
    expect(form.getRadioGroup('pay').getSelected()).toBe('Cash');
    expect(form.getDropdown('dropdown').getOptions()).toEqual(['Tea', 'Coffee']);
    expect(form.getDropdown('dropdown').getSelected()).toEqual(['Coffee']);
    expect(form.getTextField('date').isReadOnly()).toBe(true);
    const signature = form.getField('signature');
    expect(signature).toBeInstanceOf(PDFSignature);
    expect(signature.acroField.dict.has(PDFName.of('V'))).toBe(false);
    expect(form.acroForm.dict.has(PDFName.of('NeedAppearances'))).toBe(false);
    expect(form.acroForm.dict.lookup(PDFName.of('SigFlags'), PDFNumber).asNumber()).toBe(1);
    // A reader sets the next answer in the fonts that a form lends.
    for (const one of form.getFields()) for (const widget of one.acroField.getWidgets()) expect(widget.getAppearances()?.normal).toBeDefined();
    expect(form.acroForm.dict.toString()).toMatch(/\/Helv \d+ 0 R\s+\/ZaDb \d+ 0 R/);
  });

  it('says what it is for, on every button of a group too', async () => {
    const { doc } = await newFile();
    await editing(doc, oneOfEach());
    expect((await boxesOf(await write())).map(({ alternativeText }) => alternativeText)).toEqual([
      'Your name',
      '',
      'How to pay: Card',
      'How to pay: Cash',
      '',
      'date (DD/MM/YYYY)',
      '',
    ]);
  });

  it('is seen with what is in it, and is an empty box when nothing is', async () => {
    const { doc } = await newFile();
    const box = { x: 40, y: 40, w: 180, h: 22 };
    await editing(doc, [field('text', { ...box, start: SEEN })]);
    expect(await isInked(await write(), box)).toBe(true);
    openDocument.get().setFormValue('text', '');
    const cleared = await write();
    expect(await isInked(cleared, box)).toBe(false);
    // It was emptied, and does not fall back on what it started with.
    expect((await boxesOf(cleared))[0].fieldValue).toBe('');
    // Its frame is there.
    expect((await drawnPage(cleared)).at(130, 40)).not.toBe('#ffffff');
  });

  it('takes what was typed in it here', async () => {
    const { doc } = await newFile();
    await editing(doc, oneOfEach(), { formValues: { text: 'Zoë 王', checkbox: false, pay: 'Card', dropdown: 'Tea', date: '01/02/2026' } });
    const form = (await PDFDocument.load(await write())).getForm();
    // Helvetica has no letters for all of it. The answer has them all the same.
    expect(form.getTextField('text').getText()).toBe('Zoë 王');
    expect(form.getCheckBox('checkbox').isChecked()).toBe(false);
    expect(form.getRadioGroup('pay').getSelected()).toBe('Card');
    expect(form.getDropdown('dropdown').getSelected()).toEqual(['Tea']);
    expect(form.getTextField('date').getText()).toBe('01/02/2026');
  });

  it.each([0, 90, 180, 270])('stands upright where it was put on a page that the file turns by %i', async rotate => {
    const { doc, page } = await newFile();
    page.setRotation(degrees(rotate));
    page.setCropBox(30, 20, 350, 260);
    const box = { x: 40, y: 50, w: 100, h: 24 };
    await editing(doc, [field('text', { ...box, start: SEEN }), field('checkbox', { x: 200, y: 50, start: true })]);
    const bytes = await write();
    const [text] = await boxesOf(bytes);
    expect(text.rotation).toBe(rotate);
    const { at } = await drawnPage(bytes);
    const inked = (x0: number, y0: number, w: number, h: number) =>
      Array.from({ length: w * h }, (_, i) => at(x0 + (i % w), y0 + Math.floor(i / w))).some(colour => colour !== '#ffffff');
    // The words begin at the left, and the right half of the field is empty.
    expect(inked(43, 54, 40, 16)).toBe(true);
    expect(inked(96, 54, 40, 16)).toBe(false);
    expect(inked(202, 52, 10, 10)).toBe(true);
    // Nothing of it is anywhere else.
    expect(inked(0, 0, 38, 200)).toBe(false);
    expect(inked(40, 80, 180, 60)).toBe(false);
  });

  it('turns with its page when that is turned here', async () => {
    const { doc } = await newFile();
    const upright = field('text', { x: 40, y: 50, w: 100, h: 24, start: 'Words' });
    await editing(doc, []);
    const [page] = openDocument.get().pages;
    openDocument.get().setNow(s => ({
      ...s,
      pages: s.pages.map(one => ({ ...one, rotation: 90, width: 300, height: 400 })),
      elements: [{ ...turned(upright, p => rotatePointForPage(p, 90, 400, 300), 90), pageId: page.id }],
    }));
    const [text] = await boxesOf(await write());
    // It lies in the file as if the page had never been turned.
    expect(text.rotation).toBe(0);
    expect(text.rect.map(Math.round)).toEqual([40, 226, 140, 250]);
  });

  it('is as large on a page that counts in larger units', async () => {
    const { doc, page } = await newFile([200, 150]);
    page.node.set(PDFName.of('UserUnit'), PDFNumber.of(2));
    const box = { x: 40, y: 50, w: 100, h: 24 };
    await editing(doc, [field('text', { ...box, start: SEEN })]);
    const bytes = await write();
    expect((await boxesOf(bytes))[0].rect).toEqual([20, 113, 70, 125]);
    expect(await isInked(bytes, { ...box, w: 40 })).toBe(true);
    expect(await isInked(bytes, { x: 90, y: 50, w: 50, h: 24 })).toBe(false);
  });

  it('is written on a page that was added here, and beside a file that is put together anew', async () => {
    const { doc } = await newFile();
    doc.addPage([400, 300]);
    await editing(doc, [field('text', { start: 'One' })]);
    const [, second] = openDocument.get().pages;
    const bytes = await write({ pageIds: [openDocument.get().pages[0].id] });
    expect((await PDFDocument.load(bytes)).getForm().getTextField('text').getText()).toBe('One');
    // A page without it has no form at all.
    const without = await PDFDocument.load(await write({ pageIds: [second.id] }));
    expect(without.catalog.has(PDFName.of('AcroForm'))).toBe(false);
  });
});

describe('beside a form that the file has already', () => {
  const formFile = async () => {
    const { doc, page } = await newFile();
    const form = doc.getForm();
    for (const [i, name] of ['a', 'group.first', 'Name'].entries()) {
      const there = form.createTextField(name);
      there.setText(`was ${i}`);
      there.addToPage(page, { x: 40, y: 220 - i * 60, width: 120, height: 20 });
    }
    return doc;
  };

  it('has a name of its own, also where names are in groups, and says so when it had to be another one', async () => {
    await editing(await formFile(), [
      field('text', { name: 'a.b', y: 20 }),
      field('text', { name: 'group', y: 40 }),
      field('text', { name: 'group.second', y: 60 }),
      field('checkbox', { name: 'Name', y: 80 }),
    ]);
    const told: string[] = [];
    const names = (await PDFDocument.load(await write({ tell: note => told.push(note) })))
      .getForm()
      .getFields()
      .map(one => one.getName());
    expect(names.sort()).toEqual(['Name', 'Name 2', 'a', 'a 2.b', 'group 2', 'group.first', 'group.second'].sort());
    expect(told).toContain('The file has a field called “Name” already, so the one you added is called “Name 2”.');
  });

  it('leaves the others as they were, with their answers and their order, and comes among them where it is read', async () => {
    const doc = await formFile();
    const before = await boxesOf(await doc.save({ updateFieldAppearances: false }));
    await editing(doc, [field('text', { name: 'last', y: 250 }), field('text', { name: 'between', x: 200, y: 62 }), field('text', { name: 'top', y: 5 })]);
    const after = await boxesOf(await write());
    expect(after.map(({ fieldName }) => fieldName)).toEqual(['top', 'a', 'between', 'group.first', 'Name', 'last']);
    const own = after.filter(({ fieldName }) => before.some(one => one.fieldName === fieldName));
    expect(own.map(({ id, fieldValue, rect }) => ({ id, fieldValue, rect }))).toEqual(before.map(({ id, fieldValue, rect }) => ({ id, fieldValue, rect })));
  });

  it('takes nothing from what the form has for all of its fields', async () => {
    const doc = await formFile();
    const { dict } = doc.getForm().acroForm;
    const { context } = doc;
    const font = context.register(context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Courier' }));
    for (const [key, value] of Object.entries({ DR: { Font: { Helv: font, Own: font } }, DA: PDFString.of('/Own 9 Tf 1 g'), SigFlags: 2 }))
      dict.set(PDFName.of(key), context.obj(value as never));
    // A box without a place on the page is nothing to put another one before.
    const [first] = doc.getForm().getTextField('a').acroField.getWidgets();
    first.dict.delete(PDFName.of('Rect'));
    await editing(doc, [field('signature', { name: 'sign' })]);
    const form = (await PDFDocument.load(await write())).getForm().acroForm.dict;
    const fonts = form.lookup(PDFName.of('DR'), PDFDict).lookup(PDFName.of('Font'), PDFDict);
    const nameOf = (key: string) => String(fonts.lookup(PDFName.of(key), PDFDict).get(PDFName.of('BaseFont')));
    expect(['Helv', 'Own', 'ZaDb'].map(nameOf)).toEqual(['/Courier', '/Courier', '/ZapfDingbats']);
    expect(String(form.get(PDFName.of('DA')))).toBe('(/Own 9 Tf 1 g)');
    // That it may only be added to, as the file said, and now that there is something to sign.
    expect(form.lookup(PDFName.of('SigFlags'), PDFNumber).asNumber()).toBe(3);
  });

  it('is filled in with it, and flattened with it', async () => {
    await editing(await formFile(), [field('text', { name: 'new', x: 200, y: 20, w: 100, start: 'Hello' }), ...oneOfEach().slice(2, 4)], {
      formValues: { a: 'typed', new: SEEN },
    });
    const kept = (await PDFDocument.load(await write())).getForm();
    expect([kept.getTextField('a').getText(), kept.getTextField('new').getText(), kept.getTextField('Name').getText()]).toEqual(['typed', SEEN, 'was 2']);
    const flat = await write({ flattenForms: true });
    expect((await PDFDocument.load(flat)).getForm().getFields()).toEqual([]);
    expect(await boxesOf(flat)).toEqual([]);
    expect(await isInked(flat, { x: 200, y: 20, w: 100, h: 22 })).toBe(true);
    // The button that was on is drawn on.
    expect((await drawnPage(flat)).at(47, 117)).not.toBe('#ffffff');
    expect((await drawnPage(flat)).at(47, 97)).toBe('#ffffff');
  });
});

describe('a field and what is removed from its page', () => {
  const redact = (x: number, y: number, w: number, h: number) => ({ id: (lastId += 1), type: 'redact', pageId: '', x, y, w, h });

  it('is gone with its answer when it lies under it, and otherwise works on the picture of the page', async () => {
    const { doc, page } = await newFile();
    page.drawText('PRINTED', { x: 40, y: 150 });
    await editing(
      doc,
      [
        field('text', { name: 'KESTREL', label: 'HERON', y: 40, start: 'MERLIN' }),
        field('dropdown', { name: 'choice', y: 80, options: ['OSPREY', 'other'], start: 'other' }),
        field('radio', { name: 'pay', option: 'GOSHAWK', y: 40, x: 60, start: true }),
        field('radio', { name: 'pay', option: 'Cash', y: 110 }),
      ],
      { formValues: { KESTREL: 'BUZZARD' }, elements: [redact(30, 30, 200, 40)] },
    );
    const bytes = await write();
    for (const word of ['KESTREL', 'HERON', 'MERLIN', 'BUZZARD', 'GOSHAWK', 'PRINTED']) expect([word, contains(bytes, word)]).toEqual([word, false]);
    const form = (await PDFDocument.load(bytes)).getForm();
    expect(
      form
        .getFields()
        .map(one => one.getName())
        .sort(),
    ).toEqual(['choice', 'pay']);
    expect(form.getDropdown('choice').getSelected()).toEqual(['other']);
    expect(form.getRadioGroup('pay').getOptions()).toEqual(['Cash']);
    expect(form.getRadioGroup('pay').getSelected()).toBeUndefined();
    expect(contains(await write({ flattenForms: true }), 'BUZZARD')).toBe(false);
  });

  it('does not tell in its name what stood beside it and was removed', async () => {
    const { doc, page } = await newFile();
    page.drawText('KESTREL', { x: 40, y: 246 });
    const at = { x: 40, y: 42, w: 50, h: 12 };
    const heard = [
      { as: 'name' as const, at },
      { as: 'label' as const, at },
    ];
    await editing(
      doc,
      [
        field('text', { name: 'KESTREL', label: 'KESTREL', x: 100, heard }),
        field('radio', { name: 'KESTREL kind', label: 'KESTREL', option: 'One', x: 100, y: 100, heard }),
        field('radio', { name: 'KESTREL kind', label: 'KESTREL', option: 'KESTREL two', x: 100, y: 120, heard: [{ as: 'option', at }] }),
      ],
      { formValues: { KESTREL: 'mine' }, elements: [redact(38, 40, 54, 16)] },
    );
    const told: string[] = [];
    const bytes = await write({ tell: note => told.push(note) });
    expect(contains(bytes, 'KESTREL')).toBe(false);
    const form = (await PDFDocument.load(bytes)).getForm();
    expect(form.getTextField('Text 1').getText()).toBe('mine');
    expect(form.getRadioGroup('Choice 1').getOptions()).toEqual(['One', 'Option 2']);
    expect(told.join(' ')).toContain('A field on page 1 had its name from words that nobody sees in the file, so it is called “Text 1” there.');
  });

  it('is told nothing of words that are still on the page', async () => {
    const { doc } = await newFile();
    await editing(doc, [field('text', { name: 'Name', heard: [{ as: 'name', at: { x: 0, y: 40, w: 30, h: 12 } }] })], { elements: [redact(300, 200, 50, 50)] });
    expect((await PDFDocument.load(await write())).getForm().getTextField('Name')).toBeDefined();
  });
});

describe('a field of the file that was taken away', () => {
  const twoFields = async () => {
    const { doc, page } = await newFile();
    const form = doc.getForm();
    for (const [i, [name, text]] of [
      ['person.name', 'KESTREL'],
      ['town', 'Leeds'],
    ].entries()) {
      const there = form.createTextField(name);
      there.setText(text);
      there.addToPage(page, { x: 40, y: 220 - i * 60, width: 120, height: 20 });
    }
    const group = form.createRadioGroup('size');
    for (const [i, option] of ['S', 'L'].entries()) group.addOptionToPage(option, page, { x: 40 + i * 40, y: 40, width: 14, height: 14 });
    doc.addPage([400, 300]);
    return doc;
  };
  const remove = (...names: string[]) => {
    const [docId] = Object.keys(openDocument.get().sources);
    openDocument.get().setParts({ removedFields: { [docId]: names } });
  };

  it('is gone from the form, with its answer and its place on the page, and the others stay', async () => {
    await editing(await twoFields(), []);
    remove('person.name', 'size');
    const bytes = await write();
    expect(contains(bytes, 'KESTREL')).toBe(false);
    const form = (await PDFDocument.load(bytes)).getForm();
    expect(form.getFields().map(one => one.getName())).toEqual(['town']);
    expect((await boxesOf(bytes)).map(({ fieldName }) => fieldName)).toEqual(['town']);
    // Its group had nothing else in it.
    expect(form.acroForm.Fields()?.size()).toBe(1);
  });

  it('is not drawn on a page that is taken out of its file either', async () => {
    await editing(await twoFields(), []);
    remove('person.name');
    const bytes = await write({ pageIds: [openDocument.get().pages[0].id] });
    expect(contains(bytes, 'KESTREL')).toBe(false);
    expect(await isInked(bytes, { x: 40, y: 60, w: 120, h: 20 }, 0)).toBe(false);
    expect(await isInked(bytes, { x: 40, y: 120, w: 120, h: 20 }, 0)).toBe(true);
  });

  it('is gone from every copy of its page too, which has boxes of its own', async () => {
    const doc = await twoFields();
    // One that is written into the list of its page, and is no object of the file, is a box all the same.
    const [page] = doc.getPages();
    page.node
      .Annots()
      ?.push(doc.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Tx', T: PDFString.of('loose'), V: PDFString.of('MERLIN'), Rect: [300, 20, 380, 40] }));
    await editing(doc, []);
    const [first] = openDocument.get().pages;
    duplicatePages([first.id]);
    duplicatePages([first.id]);
    remove('person.name', 'size', 'loose');
    const bytes = await write();
    for (const page of [1, 2, 3]) expect((await boxesOf(bytes, page)).map(({ fieldName }) => fieldName)).toEqual(['town']);
    for (const word of ['KESTREL', 'MERLIN']) expect([word, contains(bytes, word)]).toEqual([word, false]);
    expect(contains(bytes, 'Leeds')).toBe(true);
  });

  it('may have no name at all, and is gone alone then', async () => {
    const doc = await twoFields();
    const box = { Type: 'Annot', Subtype: 'Widget', FT: 'Tx', V: PDFString.of('MERLIN'), Rect: [300, 20, 380, 40] };
    doc
      .getPages()[0]
      .node.Annots()
      ?.push(doc.context.register(doc.context.obj(box)));
    await editing(doc, []);
    remove('');
    const bytes = await write();
    expect((await boxesOf(bytes)).map(({ fieldName }) => fieldName)).toEqual(['person.name', 'town', 'size', 'size']);
    expect(contains(bytes, 'MERLIN')).toBe(false);
  });

  it('takes nothing with it that only looks like a part of it', async () => {
    const doc = await twoFields();
    const { context } = doc;
    const [page] = doc.getPages();
    // The window of a comment, by somebody who is called as the field is.
    const comment = context.register(
      context.obj({ Type: 'Annot', Subtype: 'Text', T: PDFString.of('town'), Contents: PDFString.of('OSPREY'), Rect: [300, 20, 320, 40] }),
    );
    page.node.Annots()?.push(comment);
    page.node
      .Annots()
      ?.push(context.register(context.obj({ Type: 'Annot', Subtype: 'Popup', Parent: comment, Contents: PDFString.of('GOSHAWK'), Rect: [300, 60, 380, 90] })));
    await editing(doc, []);
    remove('town');
    const bytes = await write();
    expect(['Leeds', 'OSPREY', 'GOSHAWK'].map(word => contains(bytes, word))).toEqual([false, true, true]);
  });

  it('leaves its name free for a new one', async () => {
    await editing(await twoFields(), [field('checkbox', { name: 'town' })]);
    remove('town');
    const form = (await PDFDocument.load(await write())).getForm();
    expect(form.getCheckBox('town').isChecked()).toBe(false);
  });
});

describe('an answer that is no longer in the form', () => {
  /** A form with an answer that is there a second time in XFA, as some programs keep it: in one piece or in several. */
  const twice = async (inPieces: boolean) => {
    const { doc, page } = await newFile();
    const form = doc.getForm();
    for (const [i, [name, text]] of [
      ['name', 'KESTREL'],
      ['town', 'Leeds'],
    ].entries()) {
      const there = form.createTextField(name);
      there.setText(text);
      there.addToPage(page, { x: 40, y: 220 - i * 60, width: 120, height: 20 });
    }
    await doc.flush();
    const { context } = doc;
    const packed = (words: string): PDFRef => context.register(context.flateStream(words));
    const answers = packed('<name>MERLIN</name>');
    const pieces = inPieces && [PDFString.of('template'), packed('<template/>'), PDFString.of('datasets'), answers];
    form.acroForm.dict.set(PDFName.of('XFA'), pieces ? context.register(context.obj(pieces)) : answers);
    return doc;
  };
  const told = (bytes: Uint8Array) => ['KESTREL', 'MERLIN', 'Leeds'].filter(word => contains(bytes, word));

  it.each([true, false])('is in no part of the file that nobody names any more (XFA in pieces: %s)', async inPieces => {
    const [formValues, added] = [{ name: 'typed' }, field('text', { name: 'new', x: 200, y: 20 })];
    await editing(await twice(inPieces), []);
    // As long as nobody touches the form, it is as it was.
    expect(told(await write())).toEqual(['KESTREL', 'MERLIN', 'Leeds']);
    expect(told(await write({ flattenForms: true }))).toEqual(['KESTREL', 'Leeds']);

    await editing(await twice(inPieces), [added]);
    expect(told(await write())).toEqual(['KESTREL', 'Leeds']);
    for (const elements of [[], [added]]) {
      await editing(await twice(inPieces), elements, { formValues });
      expect(told(await write())).toEqual(['Leeds']);
      expect(told(await write({ flattenForms: true }))).toEqual(['Leeds']);
    }
  });

  it.each([true, false])('is nowhere once its field is taken away, not even where nothing named it when the file came (XFA in pieces: %s)', async inPieces => {
    const doc = await twice(inPieces);
    doc.context.register(doc.context.flateStream('OSPREY'));
    await editing(doc, []);
    const [docId] = Object.keys(openDocument.get().sources);
    expect(contains(await write(), 'OSPREY')).toBe(true);
    openDocument.get().setParts({ removedFields: { [docId]: ['name'] } });
    for (const flattenForms of [false, true]) {
      const bytes = await write({ flattenForms });
      expect([...told(bytes), contains(bytes, 'OSPREY')]).toEqual(['Leeds', false]);
    }
  });

  it('is not in a plain form that is filled in either', async () => {
    const { doc, page } = await newFile();
    const there = doc.getForm().createTextField('name');
    there.setText('KESTREL');
    there.addToPage(page, { x: 40, y: 220, width: 120, height: 20 });
    await editing(doc, [], { formValues: { name: SEEN } });
    const bytes = await write();
    expect(contains(bytes, 'KESTREL')).toBe(false);
    expect((await boxesOf(bytes))[0].fieldValue).toBe(SEEN);
    expect(await isInked(bytes, { x: 40, y: 60, w: 120, h: 20 })).toBe(true);
  });
});

it('has a drawing for every kind of field', async () => {
  const { doc } = await newFile();
  await editing(
    doc,
    ALL.map((kind, i) =>
      field(kind, {
        y: 20 + i * 40,
        frame: false,
        color: '#ff0000',
        multiline: kind === 'text',
        ...(kind === 'radio' && { option: 'A' }),
        start: kind === 'checkbox' || kind === 'radio',
      }),
    ),
  );
  const bytes = await write();
  const { at } = await drawnPage(bytes);
  // Without a frame, a tick and a dot are all there is to be seen, in the colour that was chosen.
  expect(at(47, 107)).toBe('#ff0000');
  expect(at(41, 101)).toBe('#ffffff');
  expect(await isInked(bytes, { x: 38, y: 58, w: 18, h: 18 }, 0)).toBe(true);
  expect(await isInked(bytes, { x: 38, y: 218, w: 210, h: 60 }, 0)).toBe(false);
});
