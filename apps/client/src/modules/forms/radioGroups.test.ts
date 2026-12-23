////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../test/editor';
import { fileOf, installEngine } from '../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type FormField } from '../document';
import { buildPdf } from '../export';
import { exportStateOf } from '../export/application/exportState';
import { duplicatePages, movePages } from '../pages/application/pageActions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isChosen } from './domain/fields';
////////////////////////////////////////////////////////////////////////////////////////??

/** Whichever button somebody chooses, the file has the ones on that the screen has on. */

const { get } = openDocument;
const key = (name: string): PDFName => PDFName.of(name);
const OFF = key('Off');

beforeEach(() => {
  installEngine();
  freshEditor();
});

interface Group {
  /** What the state of each button is called when it is on. Null for one that has no pictures. */
  states: (string | null)[];
  /** What the form says each button stands for. */
  options?: string[];
  /** How many of the buttons are on the first page. The others are on the second. */
  onFirst?: number;
  /** The place of one that nobody sees. */
  hidden?: number;
}

const groupOf = async ({ states, options, onFirst = states.length, hidden }: Group): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const pages = [doc.addPage([400, 300]), doc.addPage([400, 300])];
  const field = context.obj({ FT: 'Btn', Ff: 1 << 15, T: PDFHexString.fromText('size'), V: OFF }) as PDFDict;
  const parent = context.register(field);
  const boxes = states.map((state, i): PDFRef => {
    const page = pages[i < onFirst ? 0 : 1];
    const look = () => context.register(context.formXObject([]));
    const box = context.obj({
      Type: 'Annot',
      Subtype: 'Widget',
      Parent: parent,
      P: page.ref,
      F: i === hidden ? 2 : 4,
      AS: OFF,
      Rect: [20 + i * 40, 200, 34 + i * 40, 214],
    }) as PDFDict;
    if (state !== null) {
      const looks = context.obj({ Off: look() }) as PDFDict;
      looks.set(key(state), look());
      box.set(key('AP'), context.obj({ N: looks }));
    }
    const ref = context.register(box);
    page.node.addAnnot(ref);
    return ref;
  });
  field.set(key('Kids'), context.obj(boxes));
  if (options) field.set(key('Opt'), context.obj(options.map(option => PDFHexString.fromText(option))));
  doc.catalog.set(key('AcroForm'), context.obj({ Fields: [parent] }));
  return doc.save();
};

/** For each button of each page whether it is on in the file, and what the group says is chosen. */
const inFile = async (): Promise<{ on: boolean[][]; isTold: boolean }> => {
  const doc = await PDFDocument.load(await buildPdf(exportStateOf()));
  const states = doc.getPages().map(({ node }) =>
    (node.Annots()?.asArray() ?? []).flatMap(ref => {
      const box = doc.context.lookup(ref, PDFDict);
      return box.lookup(key('F'))?.toString() === '2' ? [] : [box.get(key('AS'))];
    }),
  );
  const { acroField } = doc.getForm().getRadioGroup('size');
  const told = acroField.dict.get(key('V'));
  expect(acroField.dict.lookup(key('Kids'), PDFArray).size()).toBeGreaterThan(0);
  return { on: states.map(page => page.map(state => state !== OFF)), isTold: states.flat().every(state => state === OFF || state === told) };
};

/** The buttons that somebody sees on a page. */
const shownOn = (pageId: string): FormField[] => (get().formFields[pageId] ?? []).filter(({ isOff }) => !isOff);
/** The same on the screen. */
const onScreen = (): boolean[][] => get().pages.map(({ id }) => shownOn(id).map(field => isChosen(field, get().formValues[field.name])));

const GROUPS: [string, Group][] = [
  ['are numbered, and named in a list', { states: ['0', '1', '2'], options: ['S', 'M', 'L'] }],
  ['are named themselves', { states: ['small', 'medium', 'large'] }],
  ['are named themselves, and otherwise in a list', { states: ['a', 'b', 'c'], options: ['S', 'M', 'L'] }],
  ['stand for the same, two of them', { states: ['0', '1', '2'], options: ['Yes', 'Yes', 'No'] }],
  ['stand for the same, the last two', { states: ['0', '1', '2'], options: ['No', 'Yes', 'Yes'] }],
  ['are called the same, two of them', { states: ['a', 'a', 'b'] }],
  ['are called the same, apart from one another', { states: ['a', 'b', 'a'] }],
  ['are called the same, and named apart in a list', { states: ['a', 'a', 'b'], options: ['S', 'M', 'L'] }],
  ['are called the same and stand for the same', { states: ['a', 'a', 'b'], options: ['Yes', 'Yes', 'No'] }],
  ['are called the same, all of them', { states: ['Yes', 'Yes'], options: ['S', 'M'] }],
  ['have the number of another as their name in the list', { states: ['0', '1', '2'], options: ['2', '0', '1'] }],
  ['are numbered from the last', { states: ['2', '1', '0'], options: ['S', 'M', 'L'] }],
  ['have fewer names in the list than there are', { states: ['0', '1', '2'], options: ['S'] }],
  ['are on two pages', { states: ['0', '1', '2'], options: ['S', 'M', 'L'], onFirst: 1 }],
  ['are called the same on two pages', { states: ['a', 'b', 'a'], options: ['S', 'M', 'L'], onFirst: 2 }],
  ['have one before them that nobody sees', { states: ['0', '1', '2'], options: ['S', 'M', 'L'], hidden: 0 }],
  ['have names with letters of all kinds', { states: ['M#e4nnlich', '#80#99', '#FE#FF#01#05#00b', '#EF#BB#BF#C5#82', 'a b'] }],
];

const PAGES: [string, () => void][] = [
  ['as they came', () => undefined],
  ['turned round', () => movePages([get().pages[1].id], 0)],
  ['with the first there twice', () => duplicatePages([get().pages[0].id])],
  [
    'with the first there twice, and last',
    () => {
      duplicatePages([get().pages[0].id]);
      movePages([get().pages[2].id], 0);
    },
  ],
];

describe.each(PAGES)('a group of buttons, with the pages %s', (_, arrange) => {
  it.each(GROUPS)('has the ones on that the screen has, when its buttons %s', async (_which, group) => {
    await get().openFile(fileOf(await groupOf(group)));
    await get().ensureAllPageText();
    arrange();
    await get().ensureAllPageText();
    const values = new Set(get().pages.flatMap(({ id }) => shownOn(id).map(({ exportValue }) => exportValue!)));
    expect(values.size).toBe(new Set(group.states.filter((__, i) => i !== group.hidden)).size);
    for (const value of values) {
      get().setFormValue('size', value);
      const on = onScreen();
      expect(on.flat()).toContain(true);
      expect({ value, ...(await inFile()) }).toEqual({ value, on, isTold: true });
    }
    get().setFormValue('size', '');
    expect((await inFile()).on.flat()).not.toContain(true);
  });
});

describe('a button that has no picture to be on with', () => {
  it.each([
    [[null, 'b'], undefined],
    [
      [null, 'b'],
      ['S', 'M'],
    ],
    [
      [null, null],
      ['S', 'M'],
    ],
  ])('is not taken for another: %j, %j', async (states, options) => {
    await get().openFile(fileOf(await groupOf({ states, options })));
    await get().ensureAllPageText();
    const [first, second] = get().formFields[get().pages[0].id];
    get().setFormValue('size', first.exportValue!);
    expect((await inFile()).on.flat()).toEqual([false, false]);
    if (!states[1]) return;
    get().setFormValue('size', second.exportValue!);
    expect((await inFile()).on.flat()).toEqual([false, true]);
  });
});
