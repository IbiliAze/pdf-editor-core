////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFName, rgb } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { drawnPage, installEngine } from '../../../test/engine';
import { contains, exportStateFor, formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  installEngine();
  freshEditor();
});

/** A form with one box, answered on a page that goes into a new file. The middle of its border runs from (40, 40) to (240, 80). */
const answered = async (box: { filled?: boolean; style?: 'D' | 'U'; stated?: string }, answer = 'New'): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 200]);
  const field = doc.getForm().createTextField('name');
  if (box.stated) field.setText(box.stated);
  const colours = box.filled ? { backgroundColor: rgb(1, 1, 0), borderColor: rgb(0, 0, 1) } : {};
  field.addToPage(page, { x: 40, y: 120, width: 200, height: 40, borderWidth: box.filled ? 4 : 0, ...colours });
  const [widget] = field.acroField.getWidgets();
  if (!box.filled) widget.dict.delete(PDFName.of('MK'));
  if (box.style) widget.dict.set(PDFName.of('BS'), doc.context.obj({ W: 4, S: box.style, D: [20, 20] }));
  const state = await exportStateFor(doc, {
    formFields: { p1: [formField({ name: 'name', rect: { x: 40, y: 40, w: 200, h: 40 } })] },
    formValues: { name: answer },
  });
  // A blank page is enough for the original file to be given up.
  return buildPdf({ ...state, pages: [...state.pages, { ...state.pages[0], id: 'p2', source: { kind: 'blank' } }] });
};

describe('the box of a form field whose answer is drawn on the page', () => {
  it('is drawn with it, in the colours the form gives it, without the answer it held before', async () => {
    const bytes = await answered({ filled: true, stated: 'Before' });
    const { at } = await drawnPage(bytes);
    expect([at(40, 60), at(240, 60), at(140, 40), at(140, 80)]).toEqual(Array(4).fill('#0000ff'));
    expect(at(200, 60)).toBe('#ffff00');
    expect(at(36, 60)).toBe('#ffffff');
    expect(contains(bytes, 'New')).toBe(true);
    expect(contains(bytes, 'Before')).toBe(false);
  });

  it('is there when the answer was taken out', async () => {
    const { at } = await drawnPage(await answered({ filled: true, stated: 'Before' }, ''));
    expect([at(40, 60), at(200, 60), at(60, 60)]).toEqual(['#0000ff', '#ffff00', '#ffff00']);
  });

  it('may be a line under it, or dashes', async () => {
    const under = await drawnPage(await answered({ filled: true, style: 'U' }));
    expect([under.at(140, 80), under.at(140, 40), under.at(40, 60)]).toEqual(['#0000ff', '#ffff00', '#ffff00']);

    const dashed = await drawnPage(await answered({ filled: true, style: 'D' }));
    const top = new Set(Array.from({ length: 160 }, (_, i) => dashed.at(60 + i, 40)));
    expect(top).toContain('#0000ff');
    expect(top).toContain('#ffff00');
  });

  it('is not made up where the form has none', async () => {
    const { at } = await drawnPage(await answered({}));
    expect([at(40, 60), at(140, 41), at(200, 60)]).toEqual(Array(3).fill('#ffffff'));
  });
});
