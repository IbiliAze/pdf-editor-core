////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  AcroButtonFlags,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRadioGroup,
  PDFRef,
  PDFSignature,
  PDFString,
  type PDFField,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../test/editor';
import { drawnPage, fileOf, installEngine, written } from '../../test/engine';
import { contains, element, everything } from '../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, pdfjsLib, type FormValue } from '../document';
import { buildPdf } from '../export';
import { addElement, type ExportOptions } from '../workspace';
import { exportStateOf } from '../export/application/exportState';
import { duplicatePages, movePages } from '../pages/application/pageActions';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page that is there twice has its fields twice. They share their answers on the screen, and so they do in the file. */

const { get } = openDocument;
const key = (name: string): PDFName => PDFName.of(name);

beforeEach(() => {
  installEngine();
  freshEditor();
});

/** Helvetica cannot write it, so it is drawn in a font that comes with the file. Without a browser there is no Helvetica to see. */
const SEEN = 'Łódź';

/** One of every kind on the first page, all with an answer, and the last button of the group on the second. */
const everyKind = async (): Promise<PDFDocument> => {
  const doc = await PDFDocument.create();
  const [page, next] = [doc.addPage([400, 300]), doc.addPage([400, 300])];
  const form = doc.getForm();
  const at = (x: number, y: number, width = 120, height = 20) => ({ x, y, width, height });
  for (const [name, text, y] of [
    ['person.name', 'KESTREL', 260],
    ['town', 'Leeds', 220],
  ] as const) {
    const field = form.createTextField(name);
    field.setText(text);
    field.addToPage(page, at(20, y));
  }
  const note = form.createTextField('note');
  note.enableMultiline();
  note.setText('MERLIN');
  note.addToPage(page, at(200, 200, 60, 60));
  const tick = form.createCheckBox('tick');
  tick.addToPage(page, at(20, 180, 14, 14));
  tick.check();
  const drink = form.createDropdown('drink');
  drink.setOptions(['Tea']);
  drink.select('Tea');
  drink.addToPage(page, at(20, 140));
  drink.setOptions(['Tea', SEEN]);
  const list = form.createOptionList('list');
  list.setOptions(['one']);
  list.select('one');
  list.addToPage(page, at(200, 100, 100, 60));
  list.setOptions(['one', SEEN]);
  const size = form.createRadioGroup('size');
  for (const [i, option] of ['S', 'L'].entries()) size.addOptionToPage(option, page, at(20 + i * 40, 100, 14, 14));
  size.addOptionToPage('XL', next, at(20, 100, 14, 14));
  size.select('L');
  return doc;
};

const boxesIn = ({ context }: PDFDocument, page: PDFPage): PDFObject[] => page.node.Annots()?.asArray() ?? context.obj([]).asArray();

/** Makes one object of each field and its only box, as most forms have it. pdf-lib writes two. */
const inOne = (doc: PDFDocument): PDFDocument => {
  for (const field of doc.getForm().getFields()) {
    const { dict } = field.acroField;
    const kids = dict.lookup(key('Kids'), PDFArray);
    if (field instanceof PDFRadioGroup || kids.size() !== 1) continue;
    const [box] = kids.asArray();
    for (const [name, value] of doc.context.lookup(box, PDFDict).entries()) if (name !== key('Parent')) dict.set(name, value);
    dict.delete(key('Kids'));
    for (const { node } of doc.getPages()) {
      const list = node.Annots();
      const i = list?.indexOf(box as PDFRef);
      if (list && i !== undefined) list.set(i, field.ref);
    }
    doc.context.delete(box as PDFRef);
  }
  return doc;
};

const WAYS: [string, (doc: PDFDocument) => PDFDocument][] = [
  ['in one object with its box', inOne],
  ['apart from its box', doc => doc],
];

const open = async (doc: PDFDocument, answers: Record<string, FormValue> = {}): Promise<void> => {
  await get().openFile(fileOf(await doc.save({ updateFieldAppearances: false })));
  await get().ensureAllPageText();
  for (const [name, value] of Object.entries(answers)) get().setFormValue(name, value);
};
/** Puts a copy of the first page behind it. */
const duplicateFirst = async (): Promise<void> => {
  duplicatePages([get().pages[0].id]);
  await get().ensureAllPageText();
};
const write = (options?: ExportOptions): Promise<Uint8Array> => buildPdf(exportStateOf(), options);

interface Box {
  subtype: string;
  fieldName: string;
  fieldValue: unknown;
  alternativeText: string;
}

/** What each box of a page says, as pdf.js reads it. The buttons of a group say which of them is on. */
const said = async (bytes: Uint8Array, page: number): Promise<[string, unknown][]> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const found = (await (await doc.getPage(page)).getAnnotations()) as Box[];
  await doc.destroy();
  return found.filter(({ subtype }) => subtype === 'Widget').map(({ fieldName, fieldValue }) => [fieldName, fieldValue]);
};

/** Every point of a page, or of a part of it, as it is drawn. */
const picture = async (bytes: Uint8Array, page: number, [x, y, w, h] = [0, 0, 400, 300]): Promise<string[]> => {
  const { at } = await drawnPage(bytes, page);
  return Array.from({ length: w * h }, (_, i) => at(x + (i % w), y + Math.floor(i / w)));
};
const isInked = (points: readonly string[]): boolean => points.some(colour => colour !== '#ffffff');
/** Where the letters of an answer are, less the frame round them. */
const PLACES: [number, number, number, number][] = [
  [24, 24, 60, 12],
  [204, 44, 40, 50],
  [24, 144, 60, 12],
];

const namesOf = (doc: PDFDocument): string[] =>
  doc
    .getForm()
    .getFields()
    .map(field => field.getName());

/** The pages that a field has boxes on, by their number, and what is asked of a box that belongs to it. */
const placesOf = (doc: PDFDocument, field: PDFField): number[] =>
  field.acroField.getWidgets().map(({ dict }) => {
    expect(dict.get(key('Parent'))).toBe(field.ref);
    expect(dict.has(key('T'))).toBe(false);
    const page = doc.getPages().findIndex(one => boxesIn(doc, one).some(ref => doc.context.lookup(ref) === dict));
    expect(dict.get(key('P'))).toBe(doc.getPages()[page].ref);
    return page + 1;
  });

const ANSWERS = { 'person.name': SEEN, town: '', note: `${SEEN} ${SEEN} ${SEEN} ${SEEN}`, tick: false, drink: SEEN, list: SEEN, size: '0' };

describe.each(WAYS)('a page that is there twice, with each field %s', (_, made) => {
  it('has the answers that were given here on both, and those it had nowhere', async () => {
    await open(made(await everyKind()));
    await duplicateFirst();
    for (const [name, value] of Object.entries(ANSWERS)) get().setFormValue(name, value);
    const bytes = await write();
    const first = await said(bytes, 1);
    expect(first).toEqual([
      ['person.name', SEEN],
      ['town', ''],
      ['note', ANSWERS.note],
      ['tick', 'Off'],
      ['drink', [SEEN]],
      ['list', [SEEN]],
      ['size', '0'],
      ['size', '0'],
    ]);
    expect(await said(bytes, 2)).toEqual(first);
    for (const word of ['KESTREL', 'Leeds', 'MERLIN']) expect([word, contains(bytes, word)]).toEqual([word, false]);
    const [one, other] = [await picture(bytes, 1), await picture(bytes, 2)];
    expect(other).toEqual(one);
    for (const place of PLACES) expect(isInked(await picture(bytes, 2, place))).toBe(true);
  });

  it('is flattened with them', async () => {
    await open(made(await everyKind()));
    await duplicateFirst();
    for (const [name, value] of Object.entries(ANSWERS)) get().setFormValue(name, value);
    const bytes = await write({ flattenForms: true });
    for (const page of [1, 2, 3]) expect(await said(bytes, page)).toEqual([]);
    expect(await picture(bytes, 2)).toEqual(await picture(bytes, 1));
    for (const place of PLACES) expect(isInked(await picture(bytes, 2, place))).toBe(true);
    for (const word of ['KESTREL', 'Leeds', 'MERLIN']) expect([word, contains(bytes, word)]).toEqual([word, false]);
    // Nothing is listed on a page that is not there any more.
    const doc = await PDFDocument.load(bytes);
    for (const page of doc.getPages().slice(0, 2)) expect(boxesIn(doc, page)).toEqual([]);
  });

  it('has its boxes in the fields that the form has, so that what is filled in later is in all of them', async () => {
    await open(made(await everyKind()));
    await duplicateFirst();
    await duplicateFirst();
    const before = ['person.name', 'town', 'note', 'tick', 'drink', 'list', 'size'];
    const bytes = await write();
    const doc = await PDFDocument.load(bytes);
    const form = doc.getForm();
    expect(namesOf(doc)).toEqual(before);
    for (const name of before.slice(0, -1)) expect([name, placesOf(doc, form.getField(name)).sort()]).toEqual([name, [1, 2, 3]]);
    expect(placesOf(doc, form.getField('size')).sort()).toEqual([1, 1, 2, 2, 3, 3, 4]);
    // The answers it had are still there: nobody changed them.
    expect(form.getTextField('town').getText()).toBe('Leeds');
    expect(form.getTextField('note').isMultiline()).toBe(true);
    expect(form.getCheckBox('tick').isChecked()).toBe(true);
    expect(await said(bytes, 3)).toEqual(await said(bytes, 1));

    form.getTextField('town').setText('York');
    form.getCheckBox('tick').uncheck();
    const later = await doc.save();
    for (const page of [1, 2, 3])
      expect((await said(later, page)).slice(1, 4)).toEqual([
        ['town', 'York'],
        ['note', 'MERLIN'],
        ['tick', 'Off'],
      ]);
  });
});

describe('the buttons of a group on a page that is there twice', () => {
  /** The states of the buttons on each page: which of them are on. */
  const states = async (bytes: Uint8Array): Promise<string[][]> => {
    const doc = await PDFDocument.load(bytes);
    return doc.getPages().map(page =>
      boxesIn(doc, page).flatMap(ref => {
        const box = doc.context.lookup(ref, PDFDict);
        const name = box.lookup(key('Parent'), PDFDict).lookup(key('T'));
        return name instanceof PDFHexString && name.decodeText() === 'size' ? [String(box.get(key('AS')))] : [];
      }),
    );
  };
  /** The buttons called by what they stand for, with no list of options beside them. */
  const byName = async (): Promise<PDFDocument> => {
    const doc = await everyKind();
    const { dict } = doc.getForm().getRadioGroup('size').acroField;
    dict.delete(key('Opt'));
    dict.set(key('V'), key('large'));
    for (const [i, ref] of dict.lookup(key('Kids'), PDFArray).asArray().entries()) {
      const box = doc.context.lookup(ref, PDFDict);
      const looks = box.lookup(key('AP'), PDFDict).lookup(key('N'), PDFDict);
      const name = key(['small', 'large', 'huge'][i]);
      looks.set(name, looks.get(key(String(i)))!);
      looks.delete(key(String(i)));
      box.set(key('AS'), name === key('large') ? name : key('Off'));
    }
    return doc;
  };

  it.each([
    ['by their number', everyKind, ['0', '1', '2'], ['S', 'L', 'XL']],
    ['by their name', byName, ['small', 'large', 'huge'], ['small', 'large', 'huge']],
  ] as const)('are on together, one at a time, when they are called %s', async (_way, made, on, options) => {
    await open(await made());
    await duplicateFirst();
    const off = '/Off';
    expect(await states(await write())).toEqual([[off, `/${on[1]}`], [off, `/${on[1]}`], [off]]);
    get().setFormValue('size', on[0]);
    expect(await states(await write())).toEqual([[`/${on[0]}`, off], [`/${on[0]}`, off], [off]]);
    get().setFormValue('size', on[2]);
    const bytes = await write();
    expect(await states(bytes)).toEqual([[off, off], [off, off], [`/${on[2]}`]]);
    const group = (await PDFDocument.load(bytes)).getForm().getRadioGroup('size');
    expect(group.getSelected()).toBe(options[2]);
    expect(group.getOptions()).toEqual([...options, ...options.slice(0, 2)]);
    // Without it a reader would let only one of two that are called the same be on.
    expect(group.acroField.hasFlag(AcroButtonFlags.RadiosInUnison)).toBe(true);
    get().setFormValue('size', '');
    expect(await states(await write())).toEqual([[off, off], [off, off], [off]]);
  });

  it('are the ones that were chosen in whatever order the pages are', async () => {
    await open(await everyKind());
    await duplicateFirst();
    // The last page comes first, so the last button does.
    movePages([get().pages[2].id], 0);
    get().setFormValue('size', '1');
    expect(await states(await write())).toEqual([['/Off'], ['/Off', '/1'], ['/Off', '/1']]);
  });
});

describe('a field on a page that is there twice', () => {
  const oneField = async (): Promise<{ doc: PDFDocument; field: PDFField; page: PDFPage }> => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    const field = doc.getForm().createTextField('town');
    field.setText('Leeds');
    field.addToPage(page, { x: 20, y: 220, width: 120, height: 20 });
    inOne(doc);
    return { doc, field, page };
  };

  it('keeps what is said of it, and each box what is said of that', async () => {
    const { doc, field } = await oneField();
    const { context } = doc;
    const { dict } = field.acroField;
    const script = (code: string) => context.obj({ S: 'JavaScript', JS: PDFString.of(code) });
    dict.set(key('TU'), PDFString.of('Where you live'));
    dict.set(key('MaxLen'), PDFNumber.of(12));
    dict.set(key('AA'), context.obj({ C: script('sum()'), Fo: script('focus()') }));
    doc.getForm().acroForm.dict.set(key('CO'), context.obj([field.ref]));
    await open(doc);
    await duplicateFirst();
    const bytes = await write();

    const read = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
    for (const page of [1, 2]) {
      const [box] = (await (await read.getPage(page)).getAnnotations()) as (Box & { maxLen: number })[];
      expect([box.alternativeText, box.maxLen]).toEqual(['Where you live', 12]);
    }
    await read.destroy();
    const there = await PDFDocument.load(bytes);
    const form = there.getForm();
    const own = form.getTextField('town').acroField;
    const events = (of: PDFDict) => of.lookup(key('AA'), PDFDict).keys().map(String);
    expect(events(own.dict)).toEqual(['/C']);
    for (const { dict: box } of own.getWidgets()) expect(events(box)).toEqual(['/Fo']);
    expect(form.acroForm.dict.lookup(key('CO'), PDFArray).asArray()).toEqual([own.ref]);
  });

  it('is still the one that a button empties', async () => {
    const { doc, field, page } = await oneField();
    const button = doc.getForm().createButton('empty');
    button.addToPage('Empty', page, { x: 20, y: 100, width: 60, height: 20 });
    const [{ dict }] = button.acroField.getWidgets();
    dict.set(key('A'), doc.context.obj({ S: 'ResetForm', Fields: [field.ref] }));
    await open(doc);
    await duplicateFirst();
    const there = await PDFDocument.load(await write());
    const form = there.getForm();
    const boxes = form.getButton('empty').acroField.getWidgets();
    expect(boxes).toHaveLength(2);
    for (const box of boxes) expect(box.dict.lookup(key('A'), PDFDict).lookup(key('Fields'), PDFArray).asArray()).toEqual([form.getField('town').ref]);
  });

  it('is not in the form that stood beside it with the answers it had', async () => {
    const { doc } = await oneField();
    const xfa = doc.context.register(doc.context.flateStream('<town>OSPREY</town>'));
    doc.getForm().acroForm.dict.set(key('XFA'), xfa);
    await open(doc);
    expect(contains(await write(), 'OSPREY')).toBe(true);
    await duplicateFirst();
    const bytes = await write();
    expect(contains(bytes, 'OSPREY')).toBe(false);
    expect((await PDFDocument.load(bytes)).getForm().getTextField('town').getText()).toBe('Leeds');
  });

  it('is not in what the file had left over from an earlier answer either', async () => {
    const { doc } = await oneField();
    doc.context.register(doc.context.flateStream('(HERON) Tj'));
    await open(doc);
    await duplicateFirst();
    get().setFormValue('town', 'York');
    const bytes = await write();
    for (const word of ['HERON', 'Leeds']) expect([word, contains(bytes, word)]).toEqual([word, false]);
  });

  it('is left as it is when the form does not know it', async () => {
    const { doc, page } = await oneField();
    // One that stands in the list of its page itself, and one whose field does not count it among its boxes.
    const loose = { Type: 'Annot', Subtype: 'Widget', FT: 'Tx', T: PDFString.of('loose'), V: PDFString.of('OSPREY'), Rect: [20, 20, 80, 40] };
    const parent = doc.context.register(doc.context.obj({ FT: 'Tx', T: PDFString.of('lost'), V: PDFString.of('HERON') }));
    page.node.Annots()?.push(doc.context.obj(loose));
    page.node.Annots()?.push(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Widget', Parent: parent, Rect: [100, 20, 180, 40] })));
    await open(doc);
    await duplicateFirst();
    const bytes = await write();
    for (const at of [1, 2])
      expect(await said(bytes, at)).toEqual([
        ['town', 'Leeds'],
        ['loose', 'OSPREY'],
        ['lost', 'HERON'],
      ]);
  });

  /** A page with a field for a signature that is signed, one that is not, and one that nobody sees. */
  const forSigning = async (...wanted: ('sig' | 'empty' | 'hidden')[]): Promise<PDFDocument> => {
    const { doc, page } = await oneField();
    const { context } = doc;
    const look = context.register(context.flateStream('1 0 0 rg 0 0 10 10 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10] }));
    const signed = context.register(context.obj({ Type: 'Sig', Contents: PDFString.of('SIGNED-HERE') }));
    const box = { Type: 'Annot', Subtype: 'Widget', FT: 'Sig', P: page.ref };
    const kinds = {
      sig: { F: 4, V: signed, Rect: [200, 20, 260, 60], AP: { N: look } },
      empty: { F: 4, Rect: [300, 20, 360, 60] },
      hidden: { F: 2, Rect: [300, 80, 360, 120], AP: { N: look } },
    };
    for (const name of wanted) {
      const ref = context.register(context.obj({ ...box, ...kinds[name], T: PDFString.of(name) } as never));
      page.node.Annots()?.push(ref);
      doc.getForm().acroForm.addField(ref);
    }
    return doc;
  };

  it('for a signature stays where it was signed, and the copy of the page shows what is seen there', async () => {
    await open(await forSigning('sig', 'empty', 'hidden'), { town: SEEN });
    await duplicateFirst();
    const bytes = await write();
    expect((await said(bytes, 1)).map(([name]) => name)).toEqual(['town', 'sig', 'empty', 'hidden']);
    expect((await said(bytes, 2)).map(([name]) => name)).toEqual(['town']);
    expect(await picture(bytes, 2)).toEqual(await picture(bytes, 1));
    expect((await drawnPage(bytes, 2)).at(230, 260)).toBe('#ff0000');
    const there = await PDFDocument.load(bytes);
    const signature = there.getForm().getField('sig');
    expect(signature).toBeInstanceOf(PDFSignature);
    expect(signature.acroField.getWidgets()).toHaveLength(1);
    expect(everything(bytes).split('SIGNED-HERE')).toHaveLength(2);
  });

  it('is joined in a file with a list that is longer than a browser takes in one call, as fonts for Chinese have', async () => {
    const { doc, page } = await oneField();
    const font = doc.context.obj({ Type: 'Font', Subtype: 'CIDFontType2', W: Array<number>(200_000).fill(500) });
    page.node.set(key('Long'), doc.context.register(font));
    await open(doc, { town: SEEN });
    await duplicateFirst();
    const bytes = await write();
    for (const at of [1, 2]) expect(await said(bytes, at)).toEqual([['town', SEEN]]);
  });

  it('for a signature on a page with nothing else leaves what is added to another page where it was put', async () => {
    const doc = await forSigning('sig');
    doc.getPage(0).node.delete(key('Contents'));
    const { node } = doc.addPage([400, 300]);
    // Everything after it would be half as large, were it not kept to what the page itself draws.
    node.set(key('Contents'), doc.context.register(doc.context.flateStream('0.5 0 0 0.5 0 0 cm 0 0 1 rg 0 0 40 40 re f')));
    await open(doc);
    await duplicateFirst();
    addElement(element({ id: nid(), pageId: get().pages[2].id, type: 'whiteout', x: 100, y: 100, w: 50, h: 50, color: '#00ff00' }));
    const { at } = await drawnPage(await write(), 3);
    expect([at(10, 290), at(125, 125), at(60, 210)]).toEqual(['#0000ff', '#00ff00', '#ffffff']);
  });

  it('for a signature is said to be on one page only, once, where somebody could look for it on the copy', async () => {
    const tell = vi.fn();
    const told = async (options: ExportOptions = {}): Promise<unknown[][]> => {
      tell.mockClear();
      await write({ ...options, tell });
      return tell.mock.calls;
    };
    await open(await forSigning('sig', 'empty', 'hidden'));
    expect(await told()).toEqual([]);
    await duplicateFirst();
    expect(await told()).toEqual([['A signature belongs to one place, so page 2, which is a copy, has no field for one.']]);
    // When nothing can be filled in any more, no page has one.
    expect(await told({ flattenForms: true })).toEqual([]);
    await duplicateFirst();
    expect(await told()).toEqual([['A signature belongs to one place, so pages 2 and 3, which are copies, have no field for one.']]);

    await open(await forSigning('hidden'));
    await duplicateFirst();
    expect(await told()).toEqual([]);
  });

  it('has its new answer there when the other page is redacted, and the old one is nowhere', async () => {
    await open((await oneField()).doc);
    await duplicateFirst();
    get().setFormValue('town', SEEN);
    addElement(element({ id: nid(), pageId: get().pages[0].id, type: 'redact', x: 10, y: 55, w: 140, h: 30 }));
    const bytes = await write();
    expect(isInked(await picture(bytes, 2, [24, 64, 60, 12]))).toBe(true);
    expect(contains(bytes, 'Leeds')).toBe(false);
    expect(await said(bytes, 2)).toEqual([]);
  });

  it('has it on both pages when another file is added, and when pages are laid on sheets', async () => {
    await open((await oneField()).doc);
    await duplicateFirst();
    get().setFormValue('town', SEEN);
    const sheets = await write({ sheets: { layout: 2, paper: 'A4', frames: false } });
    expect(contains(sheets, 'Leeds')).toBe(false);
    // One lies under the other on the sheet.
    const { width, height } = await drawnPage(sheets);
    const half = Math.floor(height / 2);
    for (const top of [0, half]) expect(isInked(await picture(sheets, 1, [0, top, width, half]))).toBe(true);

    await get().addSource(fileOf(await (await written([{ lines: [['Another', 40, 200]] }])).save(), 'other.pdf'));
    await get().ensureAllPageText();
    const bytes = await write();
    for (const page of [1, 2]) expect(isInked(await picture(bytes, page, [24, 64, 60, 12]))).toBe(true);
    expect(contains(bytes, 'Leeds')).toBe(false);
  });

  it('is in no page that nobody sees, when the copy has a link to where it is', async () => {
    const { doc, page } = await oneField();
    const second = doc.addPage([400, 300]);
    second.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [20, 20, 80, 40], Dest: [page.ref, 'Fit'] })));
    await open(doc, { town: 'York' });
    duplicatePages([get().pages[1].id]);
    const bytes = await write();
    expect(contains(bytes, 'Leeds')).toBe(false);
    const there = await PDFDocument.load(bytes);
    const [first, ...linked] = there.getPages();
    for (const one of linked) {
      const [link] = boxesIn(there, one);
      expect(there.context.lookup(link, PDFDict).lookup(key('Dest'), PDFArray).get(0)).toBe(first.ref);
    }
    const isPage = (object: PDFObject) => object instanceof PDFDict && object.get(key('Type')) === key('Page');
    expect(there.context.enumerateIndirectObjects().filter(([, object]) => isPage(object))).toHaveLength(3);
  });
});
