////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnnotationFlags, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { createRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../test/editor';
import { canvasOf, drawnPage, fileOf, installEngine, openBytes } from '../../test/engine';
import { renderApp } from '../../test/harness';
import { layered, type Layers } from '../../test/layers';
import { contains } from '../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { readLetters } from '../compare/infrastructure/readLetters';
import { drawPage, looksOf, openDocument, pdfjsLib } from '../document';
import { exportStateOf } from '../export/application/exportState';
import { findBy } from '../search/application/kindsStore';
import SearchPanel from '../search/presentation/SearchPanel';
import { editor, insertPdf, registry, type ExportOptions } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { removeFromFile } from './application/fileFields';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import FlattenField from './presentation/FlattenField';
import FormLayer from './presentation/FormLayer';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * A field on a layer that is off, or hidden in another way, is not there for somebody who reads the page. Its answer is in
 * the file, and has to be found by who wants it out.
 */

const ANSWER = 'heron@example.com';

const { get } = openDocument;
const place = (x: number, y: number) => ({ x, y, width: 100, height: 20 });

/** Says that a box has a ground of its own, which is drawn with an answer that was typed in it. */
const withGround = ({ context }: PDFDocument, box: PDFDict): void => box.set(PDFName.of('MK'), context.obj({ BG: [0.2, 0.4, 0.8] }));
/** A page with one field that nobody sees, which has an answer, and what else is put on it. */
const hidden = (more?: (doc: PDFDocument, layers: Layers) => void): Promise<Uint8Array> =>
  layered({
    pages: 1,
    change: (doc, layers) => {
      const field = doc.getForm().getTextField('field 1');
      field.setText(ANSWER);
      doc.getForm().updateFieldAppearances();
      withGround(doc, field.acroField.dict);
      more?.(doc, layers);
    },
  });
/** One field with a box that is seen and one that is not, on the same page. */
const both = (doc: PDFDocument, { off }: Layers): void => {
  const field = doc.getForm().createTextField('name');
  field.setText('OSPREY');
  field.addToPage(doc.getPage(0), place(20, 150));
  field.addToPage(doc.getPage(0), place(200, 150));
  doc.getForm().updateFieldAppearances();
  const { dict } = field.acroField.getWidgets()[1];
  dict.set(PDFName.of('OC'), off);
  withGround(doc, dict);
};
/** Another file of one page, with a field of this name. */
const another = async (name?: string): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  if (name) doc.getForm().createTextField(name).addToPage(page, place(20, 200));
  return doc.save();
};
const append = async (bytes: Uint8Array): Promise<void> => {
  await insertPdf(fileOf(bytes, 'other.pdf'), get().pages.at(-1)!.id);
  await get().ensureAllPageText();
};

const written = async (id: string, options: ExportOptions = {}): Promise<Uint8Array> => {
  const { bytes } = await registry()
    .exporters.find(exporter => exporter.id === id)!
    .write(exportStateOf(), options);
  return bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : bytes;
};
/** The kinds of what lies on the pages of a file, and which of it leads to a field. */
const lyingOn = async (bytes: Uint8Array): Promise<{ boxes: number; led: number }> => {
  const lying = (await PDFDocument.load(bytes))
    .getPages()
    .flatMap(({ node }) => (node.Annots()?.asArray() ?? []).map(one => node.context.lookup(one)))
    .filter(one => one instanceof PDFDict);
  const count = (is: (one: PDFDict) => boolean): number => lying.filter(is).length;
  return {
    boxes: count(one => one.get(PDFName.of('Subtype')) === PDFName.of('Widget')),
    led: count(one => ['V', 'Parent'].some(key => one.has(PDFName.of(key)))),
  };
};
/** What somebody reads on a page of a file, without its spaces. */
const readOn = async (bytes: Uint8Array, page = 1): Promise<string> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const letters = await readLetters(doc, await doc.getPage(page));
  await doc.destroy();
  return letters.map(({ text }) => text.trim()).join('');
};
const layer = () => {
  const [page] = get().pages;
  renderApp(<FormLayer page={page} index={0} elements={[]} canvasRef={createRef<HTMLCanvasElement>()} />);
  return screen.queryAllByRole('textbox');
};

beforeEach(() => {
  installEngine();
  freshEditor();
});

describe('a field that nobody sees, because its layer is off', () => {
  it('is found by the words of its answer, and is nowhere in the file once these are marked for removal', async () => {
    await openBytes(await hidden());
    editor.get().openPanel('search');
    renderApp(<SearchPanel />);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find in document' }), 'heron');
    expect(screen.getByRole('status')).toHaveTextContent('1 of 1');
    expect(contains(await written('pdf'), ANSWER)).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Redact all' }));
    expect(contains(await written('pdf'), ANSWER)).toBe(false);
    expect(contains(await written('pdf', { flattenForms: true }), ANSWER)).toBe(false);
  });

  it('is found by the kind of its answer', async () => {
    await openBytes(await hidden());
    findBy('kinds');
    editor.get().openPanel('search');
    renderApp(<SearchPanel />);
    expect(screen.getByRole('checkbox', { name: ANSWER })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Redact 1' }));
    expect(contains(await written('pdf'), ANSWER)).toBe(false);
  });

  it('is not offered on its page and is in no file of words, but a form can be flattened for it', async () => {
    await openBytes(await hidden());
    expect(layer()).toEqual([]);
    expect(new TextDecoder().decode(await written('text'))).not.toContain(ANSWER);
    cleanup();
    await openBytes(await hidden(both));
    expect(layer().map(box => (box as HTMLInputElement).value)).toEqual(['OSPREY']);
    cleanup();
    await openBytes(await hidden());
    renderApp(<FlattenField options={{}} change={() => undefined} pageIds={[]} />);
    expect(screen.getByRole('checkbox', { name: /Flatten form fields/ })).toBeInTheDocument();
    expect(await lyingOn(await written('pdf', { flattenForms: true }))).toEqual({ boxes: 0, led: 0 });
  });

  it('leaves no box without a form in a document of two files, and shows nothing there either', async () => {
    await openBytes(await hidden());
    await append(await another());
    const bytes = await written('pdf');
    expect(await lyingOn(bytes)).toEqual({ boxes: 0, led: 0 });
    expect(await readOn(bytes)).toBe('Page1');
    // It is there still, for somebody who switches the layer on.
    expect(contains(bytes, ANSWER)).toBe(true);
  });

  /** The box is written in the list of the page itself, where it has no number to be called by. */
  const inTheList = (doc: PDFDocument): void => {
    const list = doc.getPage(0).node.Annots()!;
    list.set(list.size() - 1, list.lookup(list.size() - 1)!);
  };
  it.each([
    ['', undefined],
    [', also when nothing tells which box it is', inTheList],
  ])('says nothing in a new file any more when a field of its name was filled in, and is not drawn for it%s', async (_, more) => {
    await openBytes(await hidden(more));
    expect(get().formFields[get().pages[0].id]).toMatchObject([{ name: 'field 1', isOff: true }]);
    await append(await another('field 1'));
    act(() => get().setFormValue('field 1', 'KESTREL'));
    const bytes = await written('pdf');
    expect([await readOn(bytes), await readOn(bytes, 2)]).toEqual(['Page1', 'KESTREL']);
    expect((await drawnPage(bytes)).at(300, 190)).toBe('#ffffff');
    expect(contains(bytes, ANSWER)).toBe(false);
  });

  it('is left as it is in its own file, whatever was typed in a field of its name in another', async () => {
    await openBytes(await hidden());
    await append(await another('field 1'));
    act(() => get().setFormValue('field 1', 'KESTREL'));
    const own = await PDFDocument.load(await written('pdf', { pageIds: [get().pages[0].id] }));
    expect(own.getForm().getTextField('field 1').getText()).toBe(ANSWER);
  });

  it('takes nothing from a box of the same field that is seen, on the same page of a new file', async () => {
    const isBlank = async (bytes: Uint8Array) => (await drawnPage(bytes)).at(290, 145) === '#ffffff';
    await openBytes(await hidden(both));
    await append(await another());
    const asItWas = await written('pdf');
    expect([await readOn(asItWas), await isBlank(asItWas)]).toEqual(['Page1OSPREY', true]);
    act(() => get().setFormValue('name', 'KESTREL'));
    const filled = await written('pdf');
    expect([await readOn(filled), await isBlank(filled)]).toEqual(['Page1KESTREL', true]);
    expect(contains(filled, 'OSPREY')).toBe(false);

    // Nothing draws the one that is seen, so its answer is written there.
    const bare = (doc: PDFDocument, layers: Layers): void => {
      both(doc, layers);
      doc.getForm().getTextField('name').acroField.getWidgets()[0].dict.delete(PDFName.of('AP'));
    };
    await openBytes(await hidden(bare));
    await append(await another());
    expect(await readOn(await written('pdf'))).toBe('Page1OSPREY');
  });

  it('does not keep what was typed in a field of another file, when that is taken away', async () => {
    await openBytes(await another('field 1'));
    await append(await hidden());
    act(() => get().setFormValue('field 1', 'KESTREL'));
    act(() => removeFromFile(get().formFields[get().pages[0].id][0]));
    expect(get().formValues).toEqual({});
  });
});

describe('a field that nobody sees for another reason', () => {
  /** What its box says of itself. The page is 400 wide and 300 high. */
  const HOW = {
    'is hidden': { F: AnnotationFlags.Hidden | AnnotationFlags.Print },
    'is for paper alone': { F: AnnotationFlags.NoView | AnnotationFlags.Print },
    'has no area': { Rect: [0, 0, 0, 0] },
    'has no height': { Rect: [20, 100, 120, 100] },
  };
  const OUTSIDE = { Rect: [500, 100, 600, 120] };
  const each = Object.entries(HOW);

  const such = async (box: Record<string, unknown>, { name = 'code', isDrawn = true } = {}): Promise<Uint8Array> => {
    const doc = await PDFDocument.create();
    const field = doc.getForm().createTextField(name);
    field.setText(ANSWER);
    field.addToPage(doc.addPage([400, 300]), place(20, 200));
    const [{ dict }] = field.acroField.getWidgets();
    for (const [key, value] of Object.entries(box)) {
      if (value === null) field.acroField.dict.delete(PDFName.of(key));
      else dict.set(PDFName.of(key), doc.context.obj(value as never));
    }
    if (!isDrawn) dict.delete(PDFName.of('AP'));
    return doc.save({ updateFieldAppearances: false });
  };
  const search = (how: 'words' | 'kinds'): void => {
    findBy(how);
    editor.get().openPanel('search');
    renderApp(<SearchPanel />);
  };

  it.each([...each, ['is outside the page', OUTSIDE]])(
    'is found by the words of its answer when it %s, and is nowhere in the file once these are marked',
    async (_, box) => {
      await openBytes(await such(box));
      search('words');
      await userEvent.type(screen.getByRole('searchbox', { name: 'Find in document' }), 'heron');
      expect(screen.getByRole('status')).toHaveTextContent('1 of 1');
      expect(contains(await written('pdf'), ANSWER)).toBe(true);
      await userEvent.click(screen.getByRole('button', { name: 'Redact all' }));
      expect(contains(await written('pdf'), ANSWER)).toBe(false);
      expect(contains(await written('pdf', { flattenForms: true }), ANSWER)).toBe(false);
    },
  );

  it.each([...each, ['is outside the page', OUTSIDE]])('is found by the kind of its answer when it %s, and said to be marked then', async (_, box) => {
    await openBytes(await such(box));
    search('kinds');
    await userEvent.click(screen.getByRole('button', { name: 'Redact 1' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 marked');
    expect(contains(await written('pdf'), ANSWER)).toBe(false);
  });

  it.each(each)('is not offered and is in no file of words when it %s', async (_, box) => {
    await openBytes(await such(box));
    expect(get().formFields[get().pages[0].id]).toMatchObject([{ name: 'code', isOff: true }]);
    expect(layer()).toEqual([]);
    await expect(written('text')).rejects.toThrow('There are no words in these pages');
  });

  it.each(each)('does not stand in the way of flattening when it %s, whether it was drawn or not', async (_, box) => {
    for (const isDrawn of [true, false]) {
      await openBytes(await such(box, { isDrawn }));
      const bytes = await written('pdf', { flattenForms: true });
      expect(await lyingOn(bytes)).toEqual({ boxes: 0, led: 0 });
      expect(await readOn(bytes)).toBe('');
    }
  });

  it.each([...each, ['is outside the page', OUTSIDE]])('leaves nothing of itself in a document of two files when it %s', async (_, box) => {
    await openBytes(await such(box));
    await append(await another());
    const bytes = await written('pdf');
    expect(await lyingOn(bytes)).toEqual({ boxes: 0, led: 0 });
    expect(await readOn(bytes)).toBe('');
    // What lies beside a page stays there, as everything does that is cut off it. Find tells of it.
    expect(contains(bytes, ANSWER)).toBe(box === OUTSIDE);
  });

  it('is found also when it is seen and has no name to be filled in by, and is on the screen as the file draws it', async () => {
    const nameless = await such({ T: null });
    await openBytes(nameless);
    const [page] = get().pages;
    expect(get().formFields[page.id]).toMatchObject([{ name: '', isOff: true }]);
    expect(layer()).toEqual([]);
    cleanup();
    for (const overlaid of [true, false]) {
      const canvas = canvasOf(400, 300);
      const { pdfjs } = Object.values(get().sources)[0];
      const drawn = await pdfjs.getPage(1);
      const canvasContext = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
      await drawPage(pdfjs, drawn, { canvasContext, viewport: drawn.getViewport({ scale: 1 }) }, looksOf(page, get(), overlaid));
      // The line around it.
      expect(canvasContext.getImageData(70, 80, 1, 1).data[0]).toBeLessThan(128);
    }
    await append(await another());
    const merged = await written('pdf');
    expect(await lyingOn(merged)).toEqual({ boxes: 0, led: 0 });
    expect(await readOn(merged)).toBe(ANSWER);
    search('words');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find in document' }), 'heron');
    expect(screen.getByRole('status')).toHaveTextContent('1 of 1');
    await userEvent.click(screen.getByRole('button', { name: 'Redact all' }));
    expect(contains(await written('pdf'), ANSWER)).toBe(false);
    cleanup();
    await openBytes(nameless);
    expect(await lyingOn(await written('pdf', { flattenForms: true }))).toEqual({ boxes: 0, led: 0 });
  });

  it('is found and not highlighted when nobody sees it, though it has no name either', async () => {
    await openBytes(await such({ ...HOW['is hidden'], T: null }));
    search('words');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find in document' }), 'heron');
    expect(screen.getByRole('status')).toHaveTextContent('1 of 1');
    expect(screen.getByRole('button', { name: 'Highlight all' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Redact all' })).toBeEnabled();
  });

  it('is found by what it says itself when something else was typed under its name in another file', async () => {
    await openBytes(await such(HOW['is hidden'], { name: 'name' }));
    await append(await another('name'));
    act(() => get().setFormValue('name', 'KESTREL'));
    search('words');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find in document' }), 'heron');
    expect(screen.getByRole('status')).toHaveTextContent('1 of 1');
    // It is in a file of that page alone.
    expect(contains(await written('pdf', { pageIds: [get().pages[0].id] }), ANSWER)).toBe(true);
  });
});
