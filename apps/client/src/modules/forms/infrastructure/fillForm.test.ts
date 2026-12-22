////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePDFRawStream, PDFDocument, PDFTextField, type PDFForm, type PDFPage, type PDFRawStream } from 'pdf-lib';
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

  it('takes a name that Helvetica has no letters for', async () => {
    const file = await blank();
    file.form.createTextField('name').addToPage(file.page, { x: 50, y: 580, width: 200, height: 20 });
    const out = await fill(file, { name: 'Łukasz Żółć', notes: 'Kraków' }, { formFields: { p1: [formField({ name: 'name' }), notesField] } });
    expect((await PDFDocument.load(out)).getForm().getTextField('name').getText()).toBe('Łukasz Żółć');
    expect(contains(out, 'Arimo')).toBe(true);
  });

  it('chooses a radio button by its place, and clears one', async () => {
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

  it('gives the rest of the answers when one of them cannot be written', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const file = await blank();
    notes(file);
    const out = await fill(file, { gone: 'x', unread: 'y', notes: 'Kept' }, { formFields: { p1: [formField({ name: 'gone' }), notesField] } });
    expect((await PDFDocument.load(out)).getForm().getTextField('notes').getText()).toBe('Kept');
    expect(warn).toHaveBeenCalledTimes(1);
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
    const bytes = await fill(fixture, { notes: 'Leave it by the door' });
    expect((await PDFDocument.load(bytes)).getForm().getTextField('notes').getText()).toBe('Leave it by the door');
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
