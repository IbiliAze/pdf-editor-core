////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AnnotationFlags,
  decodePDFRawStream,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFString,
  PDFTextField,
  type PDFForm,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { contains, everything, exportStateFor, formField, PIXEL } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from '../../all';
import type { FormValue } from '../../document';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { installContexts, type ExportOptions, type ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

const pictures: Uint8Array[] = [];

beforeEach(() => {
  pictures.length = 0;
  installContexts(
    CONTEXTS.map(context => ({
      ...context,
      ...(context.picturer && {
        picturer: {
          ...context.picturer,
          picture: async (_state: ExportState, _page: unknown, _dpi: number, flattened: Uint8Array) => {
            pictures.push(flattened);
            return { bytes: PIXEL, mime: 'image/png' as const };
          },
        },
      }),
    })),
  );
  const fonts = join(__dirname, '../../../../public/fonts');
  vi.stubGlobal('fetch', async (path: string) => new Response(readFileSync(join(fonts, path.replace('/app/fonts/', '')))));
});

interface Blank {
  doc: PDFDocument;
  form: PDFForm;
  page: PDFPage;
}

const blank = async (): Promise<Blank> => {
  const doc = await PDFDocument.create();
  return { doc, form: doc.getForm(), page: doc.addPage([600, 800]) };
};

/** A box for several lines, 60 points high, in the type the form asks for. */
const notes = ({ form, page }: Blank, appearance?: string): void => {
  const field = form.createTextField('notes');
  field.enableMultiline();
  field.addToPage(page, { x: 50, y: 500, width: 300, height: 60 });
  if (appearance) field.acroField.setDefaultAppearance(appearance);
};
const notesField = formField({ name: 'notes', multiline: true, rect: { x: 50, y: 240, w: 300, h: 60 } });

const fill = async ({ doc }: Blank, formValues: Record<string, FormValue>, extra: Partial<ExportState> = {}, options: ExportOptions = {}) =>
  buildPdf(await exportStateFor(doc, { formFields: { p1: [notesField] }, formValues, ...extra }), options);

/** The size the field's answer is drawn at now. What it was drawn with before may still be in the file, unused. */
const sizeOfNotes = async (bytes: Uint8Array): Promise<number> => {
  const [widget] = (await PDFDocument.load(bytes)).getForm().getTextField('notes').acroField.getWidgets();
  const drawn = decodePDFRawStream(widget.getAppearances()?.normal as PDFRawStream).decode();
  return Number(/ ([\d.]+) Tf/.exec(Buffer.from(drawn).toString('latin1'))?.[1]);
};

describe('filling in the form of a file that is kept', () => {
  it('writes the answer into the field, which stays one', async () => {
    const file = await blank();
    notes(file);
    const out = await PDFDocument.load(await fill(file, { notes: 'See you there' }));
    expect(out.getForm().getTextField('notes').getText()).toBe('See you there');
  });

  it('sets an answer of several lines in ordinary type when the form leaves the size open', async () => {
    const file = await blank();
    notes(file, '0 g /Helvetica 0 Tf');
    expect(await sizeOfNotes(await fill(file, { notes: 'Two words' }))).toBe(12);
  });

  it('makes it smaller when there is much of it, and never too small to read at all', async () => {
    const file = await blank();
    notes(file, '0 g /Helvetica 0 Tf');
    const some = await sizeOfNotes(await fill(file, { notes: 'A longer answer. '.repeat(16) }));
    expect(some).toBeLessThan(12);
    expect(some).toBeGreaterThan(4);
    expect(await sizeOfNotes(await fill(file, { notes: 'A longer answer. '.repeat(120) }))).toBe(4);
  });

  it('keeps a size the form asks for while the answer fits at it', async () => {
    const file = await blank();
    notes(file, '0 g /Helvetica 9 Tf');
    expect(await sizeOfNotes(await fill(file, { notes: 'First\nSecond' }))).toBe(9);
  });

  it('does not cut off the lines that would not fit at the size the form asks for', async () => {
    const file = await blank();
    notes(file, '0 g /Helvetica 51 Tf');
    expect(await sizeOfNotes(await fill(file, { notes: 'First\nSecond' }))).toBe(12);
  });

  it('writes it into a file with a list that is longer than a browser takes in one call, as fonts for Chinese have', async () => {
    const file = await blank();
    notes(file);
    const { context } = file.doc;
    const font = context.obj({ Type: 'Font', Subtype: 'CIDFontType2', W: Array<number>(200_000).fill(500) });
    file.page.node.set(PDFName.of('Long'), context.register(font));
    const form = (await PDFDocument.load(await fill(file, { notes: 'Kept' }))).getForm();
    expect(form.getTextField('notes').getText()).toBe('Kept');
  });

  it('takes a name that Helvetica has no letters for', async () => {
    const file = await blank();
    file.form.createTextField('name').addToPage(file.page, { x: 50, y: 580, width: 200, height: 20 });
    const out = await fill(file, { name: 'Łukasz Żółć', notes: 'Kraków' }, { formFields: { p1: [formField({ name: 'name' }), notesField] } });
    expect((await PDFDocument.load(out)).getForm().getTextField('name').getText()).toBe('Łukasz Żółć');
    expect(contains(out, 'Arimo')).toBe(true);
  });

  it('chooses a radio button by what it is called when it is on, and clears one', async () => {
    const make = async () => {
      const file = await blank();
      const tier = file.form.createRadioGroup('tier');
      tier.addOptionToPage('standard', file.page, { x: 50, y: 400 });
      tier.addOptionToPage('premium', file.page, { x: 90, y: 400 });
      return file;
    };
    const buttons = ['0', '1'].map(exportValue => formField({ id: exportValue, name: 'tier', type: 'radio', exportValue, defaultValue: false }));
    const chosen = async (value: string) =>
      (await PDFDocument.load(await fill(await make(), { tier: value }, { formFields: { p1: buttons } }))).getForm().getRadioGroup('tier').getSelected();
    expect(await chosen('1')).toBe('premium');
    expect(await chosen('')).toBeUndefined();
  });

  it('ticks and unticks a box, and picks from a list', async () => {
    const file = await blank();
    const news = file.form.createCheckBox('news');
    news.addToPage(file.page, { x: 50, y: 400 });
    news.check();
    file.form.createCheckBox('terms').addToPage(file.page, { x: 90, y: 400 });
    const country = file.form.createDropdown('country');
    country.addOptions(['Ireland', 'Peru']);
    country.addToPage(file.page, { x: 50, y: 300 });
    const size = file.form.createOptionList('size');
    size.addOptions(['S', 'M']);
    size.addToPage(file.page, { x: 50, y: 200 });
    const formFields = {
      p1: [
        formField({ name: 'news', type: 'checkbox', exportValue: 'Yes' }),
        formField({ name: 'terms', type: 'checkbox', exportValue: 'Yes' }),
        formField({ name: 'country', type: 'combo' }),
        formField({ name: 'size', type: 'list' }),
      ],
    };
    const form = (await PDFDocument.load(await fill(file, { news: false, terms: true, country: 'Peru', size: ['M'] }, { formFields }))).getForm();
    expect(form.getCheckBox('news').isChecked()).toBe(false);
    expect(form.getCheckBox('terms').isChecked()).toBe(true);
    expect(form.getDropdown('country').getSelected()).toEqual(['Peru']);
    expect(form.getOptionList('size').getSelected()).toEqual(['M']);
  });

  /** A dropdown and a list whose options are kept as one thing and shown as another. */
  const labelled = async (): Promise<Blank> => {
    const file = await blank();
    const country = file.form.createDropdown('country');
    country.addToPage(file.page, { x: 50, y: 300, width: 150, height: 20 });
    const size = file.form.createOptionList('size');
    size.addToPage(file.page, { x: 50, y: 200, width: 150, height: 60 });
    const options = (...pairs: string[][]) => file.doc.context.obj(pairs.map(pair => pair.map(text => PDFHexString.fromText(text))));
    country.acroField.dict.set(PDFName.of('Opt'), options(['IE', 'Ireland'], ['PE', 'Peru']));
    size.acroField.dict.set(PDFName.of('Opt'), options(['s', 'Small'], ['l', 'Łarge']));
    return file;
  };
  const labelledFields = [
    formField({ name: 'country', type: 'combo', options: [{ value: 'PE', label: 'Peru' }] }),
    formField({ name: 'size', type: 'list', rect: { x: 50, y: 540, w: 150, h: 60 }, options: [{ value: 's', label: 'Small' }] }),
  ];
  const drawnIn = (file: PDFDocument, name: string): string => {
    const [widget] = file.getForm().getField(name).acroField.getWidgets();
    return Buffer.from(decodePDFRawStream(widget.getAppearances()?.normal as PDFRawStream).decode()).toString('latin1');
  };

  it('keeps what an option stands for, and shows what it is called', async () => {
    const tell = vi.fn();
    const written = await fill(await labelled(), { country: 'PE', size: ['s'] }, { formFields: { p1: labelledFields } }, { tell });
    const form = (await PDFDocument.load(written)).getForm();
    expect(form.getDropdown('country').getSelected()).toEqual(['PE']);
    expect(form.getOptionList('size').getSelected()).toEqual(['s']);
    // Nobody may write another country into it, as before.
    expect(form.getDropdown('country').isEditable()).toBe(false);
    expect(drawnIn(await PDFDocument.load(written), 'country')).toContain(`<${Buffer.from('Peru').toString('hex').toUpperCase()}> Tj`);
    // The one that is chosen stands on a ground of its own.
    expect(drawnIn(await PDFDocument.load(written), 'size').match(/ rg/g)?.length).toBeGreaterThan(1);
    expect(tell).not.toHaveBeenCalled();
  });

  /** One option without words of its own, which is shown by what it stands for, and one that only says what to do. */
  const oddly = async (): Promise<{ file: Blank; options: { value: string; label: string }[] }> => {
    const file = await labelled();
    const pairs = [['', 'Please select'], ['PE', ''], ['IE', 'Ireland']]; // prettier-ignore
    for (const name of ['country', 'size'])
      file.form.getField(name).acroField.dict.set(PDFName.of('Opt'), file.doc.context.obj(pairs.map(pair => pair.map(text => PDFHexString.fromText(text)))));
    return { file, options: pairs.map(([value, label]) => ({ value, label })) };
  };
  const hex = (text: string): string => `<${Buffer.from(text).toString('hex').toUpperCase()}> Tj`;

  it('shows a choice without words of its own by what it stands for, as the page does', async () => {
    const tell = vi.fn();
    const { file, options } = await oddly();
    const formFields = { p1: labelledFields.map(field => ({ ...field, options })) };
    const written = await PDFDocument.load(await fill(file, { country: 'PE', size: ['PE'] }, { formFields }, { tell }));
    const form = written.getForm();
    expect([form.getDropdown('country').getSelected(), form.getOptionList('size').getSelected()]).toEqual([['PE'], ['PE']]);
    expect(form.getDropdown('country').isEditable()).toBe(false);
    for (const name of ['country', 'size']) expect(drawnIn(written, name)).toContain(hex('PE'));
    // The ground, the words, and the bar behind the one that is chosen.
    expect(drawnIn(written, 'size').match(/ rg/g)).toHaveLength(3);
    // What the form says of its options is not ours to change.
    expect(form.getDropdown('country').getOptions()).toEqual(['Please select', '', 'Ireland']);
    expect(tell).not.toHaveBeenCalled();
  });

  it('is empty where a choice was taken back, also when an option for that says what to do', async () => {
    const { file, options } = await oddly();
    const formFields = { p1: labelledFields.map(field => ({ ...field, options })) };
    for (const name of ['country', 'size']) file.form.getField(name).acroField.dict.set(PDFName.of('V'), PDFHexString.fromText('IE'));
    const written = await PDFDocument.load(await fill(file, { country: '', size: [''] }, { formFields }));
    for (const name of ['country', 'size']) expect(written.getForm().getField(name).acroField.dict.has(PDFName.of('V'))).toBe(false);
    expect(drawnIn(written, 'country')).not.toContain(hex('Please select'));
    // A list shows all there is to choose from, and none of it is chosen.
    expect(drawnIn(written, 'size').match(/ rg/g)).toHaveLength(2);
  });

  it('takes a choice back', async () => {
    const file = await blank();
    const country = file.form.createDropdown('country');
    country.addOptions(['Ireland', 'Peru']);
    country.select('Peru');
    country.addToPage(file.page, { x: 50, y: 300 });
    const size = file.form.createOptionList('size');
    size.addOptions(['S', 'M']);
    size.select('M');
    size.addToPage(file.page, { x: 50, y: 200 });
    const tell = vi.fn();
    const formFields = { p1: [formField({ name: 'country', type: 'combo' }), formField({ name: 'size', type: 'list' })] };
    const form = (await PDFDocument.load(await fill(file, { country: '', size: [''] }, { formFields }, { tell }))).getForm();
    expect(form.getDropdown('country').getSelected()).toEqual([]);
    expect(form.getOptionList('size').getSelected()).toEqual([]);
    expect(tell).not.toHaveBeenCalled();
  });

  it('gives the rest of the answers when some cannot be written, and says which are missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const file = await blank();
    notes(file);
    const tier = file.form.createRadioGroup('tier');
    tier.addOptionToPage('a', file.page, { x: 50, y: 400 });
    // Nothing tells what a button is called that has no picture for being on.
    tier.acroField.getWidgets()[0].dict.delete(PDFName.of('AP'));
    const tell = vi.fn();
    const gone = formField({ name: 'gone' });
    const out = await fill(file, { gone: 'x', unread: 'y', notes: 'Kept' }, { formFields: { p1: [gone, notesField] } }, { tell });
    expect((await PDFDocument.load(out)).getForm().getTextField('notes').getText()).toBe('Kept');
    // What is on no page is shown nowhere either.
    expect(tell.mock.calls).toEqual([['The answer in “gone” could not be written, and is missing from the file.', true]]);
    tell.mockClear();
    const button = formField({ name: 'tier', type: 'radio', exportValue: 'Yes' });
    await fill(file, { gone: 'x', tier: 'Yes', notes: 'Kept' }, { formFields: { p1: [gone, button, notesField] } }, { tell });
    expect(tell.mock.calls).toEqual([['The answers in “gone” and “tier” could not be written, and are missing from the file.', true]]);
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('says nothing of an answer on a page of another file, or in a field that was taken out', async () => {
    const file = await blank();
    notes(file);
    const tell = vi.fn();
    const state = await exportStateFor(file.doc, { formValues: { notes: 'Kept', elsewhere: 'x' } });
    state.formFields = { p1: [notesField], p2: [formField({ name: 'elsewhere', pageId: 'p2' })] };
    state.pages = [...state.pages, { ...state.pages[0], id: 'p2', source: { kind: 'pdf', docId: 'other', pageIndex: 0 } }];
    const kept = await PDFDocument.load(await buildPdf(state, { tell, pageIds: ['p1'] }));
    expect(kept.getForm().getTextField('notes').getText()).toBe('Kept');
    await fill(file, { notes: 'x' }, { parts: { removedFields: { s: ['notes'] } } }, { tell });
    expect(tell).not.toHaveBeenCalled();
  });

  it('still gives the file, with the answer in it, when the field cannot be drawn', async () => {
    const fixture = await blank();
    notes(fixture);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(PDFTextField.prototype, 'defaultUpdateAppearances').mockImplementation(() => {
      throw new Error('no such font');
    });
    vi.spyOn(PDFTextField.prototype, 'updateAppearances').mockImplementation(() => {
      throw new Error('no such font');
    });
    const tell = vi.fn();
    const bytes = await fill(fixture, { notes: 'Leave it by the door' }, {}, { tell });
    expect((await PDFDocument.load(bytes)).getForm().getTextField('notes').getText()).toBe('Leave it by the door');
    expect(tell.mock.calls).toEqual([['The answer in “notes” is in the file but could not be drawn, so some readers do not show it.', true]]);
  });

  /** An answer for several lines and a choice, each drawn already as something that nobody means any more. */
  const answered = async (): Promise<Blank> => {
    const file = await blank();
    notes(file);
    file.form.getTextField('notes').setText('SMITH');
    const town = file.form.createDropdown('town');
    town.addOptions(['LEEDS', 'Łódź']);
    town.select('LEEDS');
    town.addToPage(file.page, { x: 50, y: 300, width: 150, height: 20 });
    file.form.updateFieldAppearances();
    return file;
  };
  const byAnotherName = { notes: 'Łukasz', town: 'Łódź' };
  const theirFields = { formFields: { p1: [notesField, formField({ name: 'town', type: 'combo' })] } };

  it('leaves no picture of the earlier answer when the font for the new one does not come', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const tell = vi.fn();
    const bytes = await fill(await answered(), byAnotherName, theirFields, { tell });
    const out = await PDFDocument.load(bytes);
    expect(out.getForm().getTextField('notes').getText()).toBe('Łukasz');
    expect(out.getForm().getDropdown('town').getSelected()).toEqual(['Łódź']);
    const drawn = ['notes', 'town'].flatMap(name => out.getForm().getField(name).acroField.getWidgets()).filter(({ dict }) => dict.has(PDFName.of('AP')));
    expect(drawn).toEqual([]);
    expect(contains(bytes, 'SMITH')).toBe(false);
    expect(tell.mock.calls).toEqual([['The answers in “notes” and “town” are in the file but could not be drawn, so some readers do not show them.', true]]);
  });

  it('is not flattened with the earlier answer in the place of one that cannot be drawn', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const tell = vi.fn();
    const files = [await answered(), await answered()];
    const flat = async (file: Blank, answers: Record<string, string>) => fill(file, answers, theirFields, { tell, flattenForms: true });
    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
    await expect(flat(files[0], byAnotherName)).rejects.toThrow('A font could not be loaded. Check your connection, then download again.');
    vi.spyOn(PDFTextField.prototype, 'defaultUpdateAppearances').mockImplementation(() => {
      throw new Error('no room');
    });
    await expect(flat(files[1], { notes: 'JONES' })).rejects.toThrow(
      'The answer in “notes” could not be drawn, so the form cannot be flattened. Download it without flattening.',
    );
    // Nothing was downloaded, so there is nothing to say of the file.
    expect(tell).not.toHaveBeenCalled();
  });

  it('flattens on request, and leaves no gap in the table of objects', async () => {
    const file = await blank();
    notes(file);
    const bytes = await fill(file, { notes: 'Flat' }, {}, { flattenForms: true });
    const out = await PDFDocument.load(bytes);
    expect(out.getForm().getFields()).toEqual([]);
    const numbers = out.context.enumerateIndirectObjects().map(([ref]) => ref.objectNumber);
    expect(new Set(numbers).size).toBeGreaterThanOrEqual(out.context.largestObjectNumber - 1);
    expect(contains(bytes, 'Flat')).toBe(true);
  });
});

describe('a form that is flattened', () => {
  const { Hidden, NoView } = AnnotationFlags;

  /** What is drawn for a box, as words that can be found again. */
  const look = ({ doc }: Blank, words: string): PDFRef =>
    doc.context.register(doc.context.stream(words, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10] }));

  /** Two boxes that are drawn as a file from elsewhere has them: `make` says what stands under `/AP /N`. */
  const boxes = async (make: (file: Blank, name: string) => PDFDict | PDFRef): Promise<Blank> => {
    const file = await blank();
    for (const [n, name] of ['news', 'terms'].entries()) {
      const box = file.form.createCheckBox(name);
      box.addToPage(file.page, { x: 50 + 40 * n, y: 400 });
      box.acroField.getWidgets()[0].setNormalAppearance(make(file, name));
    }
    return file;
  };
  const states = (file: Blank, name: string, ...which: string[]) =>
    file.doc.context.obj(Object.fromEntries(which.map(state => [state, look(file, `${name} ${state}`)])));

  /** What the page shows where the fields were. */
  const shown = async (file: Blank, values: Record<string, FormValue> = { news: true }): Promise<string[]> => {
    const formFields = { p1: ['news', 'terms'].map(name => formField({ name, type: 'checkbox', exportValue: 'Yes' })) };
    const out = await PDFDocument.load(await fill(file, values, { formFields }, { flattenForms: true }));
    expect(out.getForm().getFields()).toEqual([]);
    const pictures = out.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    return pictures.keys().map(key => {
      const picture = pictures.lookup(key) as PDFRawStream;
      return Buffer.from(picture instanceof PDFRawStream ? decodePDFRawStream(picture).decode() : []).toString('latin1');
    });
  };

  it('shows each box as it is, when its pictures stand on the box', async () => {
    expect(await shown(await boxes((file, name) => states(file, name, 'Yes', 'Off')))).toEqual(['news Yes', 'terms Off']);
  });

  it('and when they stand in an object of their own', async () => {
    expect(await shown(await boxes((file, name) => file.doc.context.register(states(file, name, 'Yes', 'Off'))))).toEqual(['news Yes', 'terms Off']);
  });

  it('is flattened whole though a box has no picture for being empty', async () => {
    expect(await shown(await boxes((file, name) => states(file, name, 'Yes')))).toEqual(['news Yes', '']);
  });

  it('keeps apart two boxes that share their pictures', async () => {
    let shared: PDFDict | undefined;
    const file = await boxes(from => (shared ??= states(from, 'any', 'Yes', 'Off')));
    const [first, second] = file.form.getFields().map(field => field.acroField.getWidgets()[0]);
    second.setAppearances(first.AP()!);
    expect(await shown(file)).toEqual(['any Yes', 'any Off']);
  });

  it.each([
    ['hidden', Hidden],
    ['not for the screen', NoView],
  ])('does not bring to light what is %s', async (_what, flag) => {
    const file = await boxes((from, name) => states(from, name, 'Yes', 'Off'));
    file.form.getCheckBox('news').acroField.getWidgets()[0].setFlag(flag);
    expect(await shown(file)).toEqual(['', 'terms Off']);
  });

  it('goes by what the field says when its box does not say how it is', async () => {
    const file = await boxes((from, name) => states(from, name, 'Yes', 'Off'));
    file.form.getCheckBox('news').check();
    for (const field of file.form.getFields()) field.acroField.getWidgets()[0].dict.delete(PDFName.of('AS'));
    expect(await shown(file, {})).toEqual(['news Yes', 'terms Off']);
  });

  it('is flattened though a field is left of a page that is gone', async () => {
    const file = await boxes((from, name) => states(from, name, 'Yes', 'Off'));
    const [widget] = file.form.getCheckBox('terms').acroField.getWidgets();
    file.page.node.removeAnnot(file.doc.context.getObjectRef(widget.dict)!);
    widget.dict.delete(PDFName.of('P'));
    expect(await shown(file)).toEqual(['news Yes', '']);
  });

  it('shows an answer that was there already and has no picture', async () => {
    const file = await blank();
    const name = file.form.createTextField('name');
    name.addToPage(file.page, { x: 50, y: 500, width: 200, height: 20 });
    name.setText('Alex Morgan');
    name.acroField.getWidgets()[0].dict.set(PDFName.of('AP'), file.doc.context.obj({}));
    expect(everything(await fill(file, {}, { formFields: {} }, { flattenForms: true }))).toMatch(/<416C6578204D6F7267616E> Tj/i);
  });

  it('shows an answer on a plan, where one unit of the page is many points', async () => {
    const file = await blank();
    file.page.node.set(PDFName.of('UserUnit'), PDFNumber.of(72));
    const name = file.form.createTextField('name');
    name.addToPage(file.page, { x: 5, y: 5, width: 3, height: 0.25, borderWidth: 0 });
    name.setText('Alex');
    name.acroField.getWidgets()[0].setNormalAppearance(look(file, 'Alex'));
    const out = await PDFDocument.load(await fill(file, {}, { formFields: {} }, { flattenForms: true }));
    const pictures = out.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    expect(pictures.keys().map(key => Buffer.from(decodePDFRawStream(pictures.lookup(key) as PDFRawStream).decode()).toString('latin1'))).toEqual(['Alex']);
  });

  it('is flattened with an empty field for text with a look of its own, and not when there is an answer in it', async () => {
    const file = await blank();
    const rich = file.form.createTextField('rich');
    rich.addToPage(file.page, { x: 50, y: 500, width: 200, height: 20 });
    rich.acroField.setFlagTo(1 << 25, true);
    rich.acroField.getWidgets()[0].dict.delete(PDFName.of('AP'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await fill(file, {}, { formFields: {} }, { flattenForms: true });
    expect(rich.acroField.getWidgets()).toHaveLength(1);

    const answered = await blank();
    const field = answered.form.createTextField('rich');
    field.addToPage(answered.page, { x: 50, y: 500, width: 200, height: 20 });
    field.acroField.setFlagTo(1 << 25, true);
    field.acroField.dict.set(PDFName.of('RV'), PDFString.of('<p>Alex Morgan</p>'));
    field.acroField.getWidgets()[0].dict.delete(PDFName.of('AP'));
    await expect(fill(answered, {}, { formFields: {} }, { flattenForms: true })).rejects.toThrow('The answer in “rich” could not be drawn');
    vi.restoreAllMocks();
  });

  it('is not flattened when an answer would be lost by it', async () => {
    const file = await blank();
    notes(file);
    file.form.getTextField('notes').acroField.getWidgets()[0].dict.delete(PDFName.of('AP'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(PDFTextField.prototype, 'defaultUpdateAppearances').mockImplementation(() => {
      throw new Error('no such font');
    });
    await expect(fill(file, { notes: 'Leave it by the door' }, {}, { flattenForms: true })).rejects.toThrow(
      'The answer in “notes” could not be drawn, so the form cannot be flattened. Download it without flattening.',
    );
    vi.restoreAllMocks();
  });

  it('says so when it cannot be, because somebody relies on it', async () => {
    const file = await blank();
    notes(file);
    vi.spyOn(PDFDocument.prototype, 'getForm').mockImplementation(() =>
      Object.assign(file.form, {
        flatten: () => {
          throw new Error('no');
        },
      }),
    );
    await expect(fill(file, { notes: 'Flat' }, {}, { flattenForms: true })).rejects.toThrow('no');
    vi.restoreAllMocks();
  });
});

describe('the size a form asks for', () => {
  it.each([
    ['once for all its fields', ({ form }: Blank) => form.acroForm.dict],
    ['for the group a field is in', ({ form }: Blank) => form.getTextField('person.name').acroField.getParent()!.dict],
  ])('is taken when it asks %s', async (_where, holder) => {
    const file = await blank();
    const field = file.form.createTextField('person.name');
    field.addToPage(file.page, { x: 50, y: 500, width: 300, height: 40 });
    field.acroField.dict.delete(PDFName.of('DA'));
    field.acroField.getWidgets()[0].dict.delete(PDFName.of('DA'));
    holder(file).set(PDFName.of('DA'), PDFString.of('/Helv 11 Tf 0 g'));
    const out = await PDFDocument.load(await fill(file, { 'person.name': 'Alex Morgan' }, { formFields: { p1: [formField({ name: 'person.name' })] } }));
    const [widget] = out.getForm().getTextField('person.name').acroField.getWidgets();
    expect(Buffer.from(decodePDFRawStream(widget.getAppearances()?.normal as PDFRawStream).decode()).toString('latin1')).toContain(' 11 Tf');
  });
});

describe('filling in a form whose pages go into a new file', () => {
  const twoSources = async (formValues: Record<string, FormValue>) => {
    const file = await blank();
    notes(file);
    const state = await exportStateFor(file.doc, { formFields: { p1: [notesField] }, formValues });
    // A blank page is enough for the original file to be given up.
    state.pages = [...state.pages, { ...state.pages[0], id: 'p2', source: { kind: 'blank' } }];
    return state;
  };

  it('puts the answers on the page and leaves no empty field lying over them', async () => {
    const bytes = await buildPdf(await twoSources({ notes: 'First\nSecond' }));
    const out = await PDFDocument.load(bytes);
    expect(out.getPage(0).node.Annots()?.size() ?? 0).toBe(0);
    expect(contains(bytes, 'First')).toBe(true);
    expect(contains(bytes, 'Second')).toBe(true);
  });

  it('sets an answer of one line in the middle of its box, in a size that fits', async () => {
    const state = await twoSources({ town: 'Galway' });
    state.formFields = { p1: [formField({ name: 'town', rect: { x: 50, y: 100, w: 120, h: 10 } })] };
    // The last there is. Those before it are the pictures of the fields that the page had.
    const [size, x, y] = [...everything(await buildPdf(state)).matchAll(/ ([\d.]+) Tf[^]*?1 0 0 1 ([\d.]+) ([\d.]+) Tm/g)].at(-1)!.slice(1).map(Number);
    expect([size, Math.round(x)]).toEqual([6.2, 52]);
    // The box runs from 690 to 700, counted from the foot of the page.
    expect(y).toBeGreaterThan(690);
    expect(y).toBeLessThan(695);
  });

  it('starts an answer of several lines at the top of its box', async () => {
    const [, y] = /1 0 0 1 ([\d.]+) ([\d.]+) Tm/
      .exec(everything(await buildPdf(await twoSources({ notes: 'First\nSecond' }))))!
      .slice(1)
      .map(Number);
    // The box runs from 500 to 560. The first line's letters stand just below its top.
    expect(y).toBeGreaterThan(545);
    expect(y).toBeLessThan(560);
  });

  it('wraps and shrinks what is too long for it', async () => {
    const all = everything(await buildPdf(await twoSources({ notes: 'A longer answer. '.repeat(20) })));
    const lines = [...all.matchAll(/1 0 0 1 [\d.]+ ([\d.]+) Tm/g)].map(([, y]) => Number(y));
    expect(lines.length).toBeGreaterThan(3);
    expect(Math.min(...lines)).toBeGreaterThan(500);
  });

  it('writes a choice by what it is called, and every one of several', async () => {
    const state = await twoSources({ country: 'PE' });
    const options = [{ value: 'PE', label: 'Peru' }, { value: 's', label: 'Small' }, { value: 'l', label: 'Large' }]; // prettier-ignore
    state.formFields = {
      p1: [formField({ name: 'country', type: 'combo', options }), formField({ name: 'size', type: 'list', defaultValue: ['s', 'l'], options })],
    };
    const bytes = await buildPdf(state);
    expect([contains(bytes, 'Peru'), contains(bytes, 'Small, Large')]).toEqual([true, true]);

    const odd = [{ value: '', label: 'Please select' }, { value: 'PE', label: '' }]; // prettier-ignore
    state.formFields = { p1: [formField({ name: 'country', type: 'combo', options: odd })] };
    expect(contains(await buildPdf(state), 'PE')).toBe(true);
    state.formValues = { country: '' };
    expect(contains(await buildPdf(state), 'Please select')).toBe(false);
  });

  it('draws a tick for a box and for the button that was chosen', async () => {
    const state = await twoSources({ news: true, tier: 'b' });
    state.formFields = {
      p1: [
        formField({ name: 'news', type: 'checkbox', exportValue: 'Yes', rect: { x: 50, y: 50, w: 10, h: 10 } }),
        formField({ name: 'tier', type: 'radio', exportValue: 'a', rect: { x: 80, y: 50, w: 10, h: 10 } }),
        formField({ name: 'tier', type: 'radio', exportValue: 'b', rect: { x: 110, y: 50, w: 10, h: 10 } }),
      ],
    };
    // Two strokes each.
    expect([...everything(await buildPdf(state)).matchAll(/ l\s+S\b/g)]).toHaveLength(4);
  });

  it('leaves them to the picture on a page that is redacted', async () => {
    const state = await twoSources({ notes: 'HIDDEN' });
    state.elements = [{ id: 1, type: 'redact', pageId: 'p1', x: 0, y: 0, w: 10, h: 10 }];
    expect(contains(await buildPdf(state), 'HIDDEN')).toBe(false);
    expect(contains(pictures[0], 'HIDDEN')).toBe(true);
  });
});
