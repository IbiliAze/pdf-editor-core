////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { loadImage } from '@napi-rs/canvas';
import { PDFBool, PDFDict, PDFDocument, PDFName, PDFString, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { canvasOf, drawnPage, fileOf, installEngine, openBytes, readBack, written } from '../../../test/engine';
import { boxesIn, boxesOn, layered, layersIn, SEEN, type Layers } from '../../../test/layers';
import { contains, everything, formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { readLetters } from '../../compare/infrastructure/readLetters';
import { writePictures } from '../../convert/application/writePictures';
import { openDocument, pdfjsLib, rgbToHex, type Page } from '../../document';
import { duplicatePages } from '../../pages/application/pageActions';
import { redactRect } from '../../redaction';
import { insertPdf, type ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { exportStateOf } from '../application/exportState';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

// What the original hides as it is opened is hidden in every file that is written, and is in no picture of a page.

beforeEach(() => {
  installEngine();
  freshEditor();
});

const pages = (): Page[] => openDocument.get().pages;
const build = (options?: ExportOptions) => buildPdf(exportStateOf(), options);
const only = (...places: number[]): ExportOptions => ({ pageIds: places.map(place => pages()[place].id) });
const redact = (page: Page): void => openDocument.set({ elements: [redactRect(page.id, { x: 10, y: 30, w: 100, h: 30 })] });
const append = (bytes: Uint8Array): Promise<unknown> => insertPdf(fileOf(bytes, 'other.pdf'), pages().at(-1)!.id);

describe('what is on a layer that is off', () => {
  it('is hidden in the document itself, which this is about', async () => {
    expect(await boxesOn(await layered())).toEqual(SEEN);
    expect(await boxesOn(await layered({ isOffAtFirst: true }))).toEqual(SEEN);
  });

  it.each([false, true])('stays hidden in a file of some of the pages. Everything is off at first: %s', async isOffAtFirst => {
    await openBytes(await layered({ isOffAtFirst }));
    const bytes = await build(only(1));
    expect(await boxesOn(bytes)).toEqual(SEEN);
    // It is there still, for somebody who switches the layer on.
    expect(contains(bytes, 'HIDDENWORD')).toBe(true);
  });

  it('stays hidden on a page that is there twice, with the file kept and without', async () => {
    await openBytes(await layered());
    duplicatePages([pages()[0].id]);
    const kept = await build();
    for (const page of [1, 2, 3]) expect(await boxesOn(kept, page), `page ${page}`).toEqual(SEEN);
    expect((await layersIn(kept))?.names).toHaveLength(4);
    const some = await build(only(0, 1));
    for (const page of [1, 2]) expect(await boxesOn(some, page), `page ${page}`).toEqual(SEEN);
    expect((await layersIn(some))?.names).toEqual(['Internal remarks', 'Dimensions', 'For print']);
  });

  it('is told by each document for itself when two are put together, also by layers of the same name', async () => {
    await openBytes(await layered());
    // The other way round: what is called the same is on, and what it hides is not.
    await append(await layered({ names: ['Dimensions', 'Internal remarks', 'For print', 'Old drafts'], isOffAtFirst: true }));
    const bytes = await build();
    for (const page of [1, 2, 3, 4]) expect(await boxesOn(bytes, page), `page ${page}`).toEqual(SEEN);
    const layers = await layersIn(bytes);
    expect(layers?.names.filter(name => name !== 'Old drafts')).toEqual([
      'Internal remarks',
      'Dimensions',
      'For print',
      'Dimensions',
      'Internal remarks',
      'For print',
    ]);
    expect(layers?.off.filter(name => name !== 'Old drafts')).toEqual(['Internal remarks', 'For print', 'Dimensions', 'For print']);
  });

  it('is not in the picture of a redacted page, and stays hidden on the others', async () => {
    await openBytes(await layered());
    redact(pages()[0]);
    const bytes = await build();
    for (const page of [1, 2]) expect(await boxesOn(bytes, page), `page ${page}`).toEqual(SEEN);
  });

  it('stays hidden in a file with a list that is longer than a browser takes in one call, as fonts for Chinese have', async () => {
    const change = (doc: PDFDocument): void => {
      const font = doc.context.obj({ Type: 'Font', Subtype: 'CIDFontType2', W: Array<number>(200_000).fill(500) });
      doc
        .getPage(1)
        .node.Resources()!
        .set(PDFName.of('ColorSpace'), doc.context.obj({ Long: doc.context.register(font) }));
    };
    await openBytes(await layered({ change }));
    expect(await boxesOn(await build(only(1)))).toEqual(SEEN);
  });

  it('stays hidden when the file is made smaller, and when a password is set', async () => {
    await openBytes(await layered());
    expect(await boxesOn(await build({ ...only(1), smaller: 'medium' }))).toEqual(SEEN);
    const locked = await build({ ...only(1), password: { userPassword: 'correct horse' } });
    expect(everything(locked)).toContain('/Encrypt');
  });

  it('is on no sheet, of all pages or of some', async () => {
    await openBytes(await layered());
    for (const options of [{}, only(1)] satisfies ExportOptions[]) {
      const bytes = await build({ ...options, sheets: { layout: 2, paper: 'A4', frames: false } });
      const { at, height } = await drawnPage(bytes);
      const page = (await readBack(bytes)).find(({ text }) => text === 'Page 2')!;
      const scale = page.size / 14;
      expect(boxesIn((x, y) => at(page.x + (x - 20) * scale, height - page.y - (y - 250) * scale))).toEqual(SEEN);
    }
  });

  it.each(['image/png', 'image/jpeg'] as const)('is in no picture of a page: %s', async type => {
    await openBytes(await layered());
    const { bytes } = await writePictures(type, 'picture')(exportStateOf(), only(1));
    const image = await loadImage(Buffer.from(bytes as Uint8Array));
    const context = canvasOf(image.width, image.height).getContext('2d')!;
    context.drawImage(image as never, 0, 0);
    const scale = image.width / 400;
    const at = (x: number, y: number): string => {
      const [r, g, b] = context.getImageData(x * scale, image.height - y * scale, 1, 1).data;
      return rgbToHex({ r, g, b });
    };
    expect(boxesIn(at)).toEqual(SEEN);
  });
});

/** What somebody reads on the first page, without its spaces. */
const lettersOn = async (bytes: Uint8Array): Promise<string> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const letters = await readLetters(doc, await doc.getPage(1));
  await doc.destroy();
  return letters.map(({ text }) => text.trim()).join('');
};

describe('a field on a layer', () => {
  const ANSWER = 'HIDDENANSWER';
  const STAMP = 'a stamp with the same look, on';
  /** With an answer, which is in its drawing or in the field alone. */
  const answered =
    ({ isDrawn, layer = ({ off }) => off }: { isDrawn: boolean; layer?: (layers: Layers, doc: PDFDocument) => unknown }) =>
    (doc: PDFDocument, layers: Layers): void => {
      const field = doc.getForm().getTextField('field 1');
      field.acroField.dict.set(PDFName.of('V'), PDFString.of(ANSWER));
      const oc = doc.context.obj(layer(layers, doc) as never);
      field.acroField.dict.set(PDFName.of('OC'), oc);
      // The stamp that is seen is put on the same, which shows what the editor makes of it.
      doc.getPage(0).node.Annots()!.lookup(1, PDFDict).set(PDFName.of('OC'), oc);
      if (!isDrawn) field.acroField.dict.delete(PDFName.of('AP'));
      doc.getForm().acroForm.dict.set(PDFName.of('NeedAppearances'), PDFBool.True);
    };

  it.each([true, false])('is not seen for being made part of its page, when that is off. Its answer is drawn: %s', async isDrawn => {
    await openBytes(await layered({ change: answered({ isDrawn }) }));
    for (const [how, options] of Object.entries({ kept: { flattenForms: true }, some: only(0) } satisfies Record<string, ExportOptions>)) {
      const bytes = await build(options);
      expect(await boxesOn(bytes), how).toEqual(SEEN.filter(box => box !== STAMP));
      expect(await lettersOn(bytes), how).toBe('Page1');
    }
  });

  const choice = (more: (layers: Layers, doc: PDFDocument) => object) => (layers: Layers, doc: PDFDocument) => ({ Type: 'OCMD', ...more(layers, doc) });
  const unlisted = ({ context }: PDFDocument) => context.register(context.obj({ Type: 'OCG', Name: PDFString.of('Not in the list') }));
  const itself = ({ context }: PDFDocument, operator: string): PDFRef => {
    const ref = context.nextRef();
    context.assign(ref, context.obj([operator, ref]));
    return ref;
  };
  it.each<[string, boolean, (layers: Layers, doc: PDFDocument) => unknown]>([
    ['one that is on', true, ({ on }) => on],
    ['one that is off while it is looked at', false, ({ notOnScreen }) => notOnScreen],
    ['one that is in no list', true, (_, doc) => unlisted(doc)],
    ['something else', true, () => ({ Type: 'OCX' })],
    ['any of two, one on', true, choice(({ off, on }) => ({ OCGs: [off, on] }))],
    ['any of two, none on', false, choice(({ off, notOnScreen }) => ({ OCGs: [off, notOnScreen], P: 'AnyOn' }))],
    ['any of two, one in no list', true, choice(({ off }, doc) => ({ OCGs: [off, unlisted(doc)] }))],
    ['a single one, off', false, choice(({ off }) => ({ OCGs: off }))],
    ['all of two, one off', false, choice(({ off, on }) => ({ OCGs: [on, off], P: 'AllOn' }))],
    ['any of two that is off', true, choice(({ off, on }) => ({ OCGs: [on, off], P: 'AnyOff' }))],
    ['any of one that is off, and it is on', false, choice(({ on }) => ({ OCGs: [on], P: 'AnyOff' }))],
    ['all of two off, one on', false, choice(({ off, on }) => ({ OCGs: [off, on], P: 'AllOff' }))],
    ['all of two, the first in no list', true, choice(({ off }, doc) => ({ OCGs: [unlisted(doc), off], P: 'AllOn' }))],
    ['any of none', false, choice(() => ({ OCGs: [] }))],
    ['a rule that nobody knows', true, choice(({ off }) => ({ OCGs: [off], P: 'Whatever' }))],
    ['a choice between nothing', true, choice(() => ({}))],
    ['an expression: not on', true, choice(({ off }) => ({ VE: ['Not', off] }))],
    ['an expression: on and not on', false, choice(({ off, on }) => ({ VE: ['And', on, ['Not', on]], OCGs: [on, off] }))],
    ['an expression: off or both on', false, choice(({ off, on, notOnScreen }) => ({ VE: ['Or', off, ['And', on, notOnScreen]] }))],
    ['an expression with one in no list', true, choice(({ off }, doc) => ({ VE: ['Or', off, unlisted(doc)] }))],
    ['an expression: not the first, and more after it', false, choice(({ off, on }) => ({ VE: ['Not', on, off] }))],
    ['an expression with a part that says nothing', true, choice(({ off, on }) => ({ VE: ['And', on, ['Nor', off]] }))],
    ['an expression that holds itself', true, choice((_, doc) => ({ VE: itself(doc, 'Not') }))],
    ['an expression that says nothing', false, choice(({ off }) => ({ VE: ['Nor', off], OCGs: [off] }))],
  ])('has its answer in a new file where it is seen, although nothing draws it: %s', async (_, isSeen, layer) => {
    const original = await layered({ change: answered({ isDrawn: false, layer }) });
    const boxes = SEEN.filter(box => isSeen || box !== STAMP);
    expect(await boxesOn(original)).toEqual(boxes);
    await openBytes(original);
    const bytes = await build(only(0));
    expect(await boxesOn(bytes)).toEqual(boxes);
    expect(await lettersOn(bytes)).toBe(isSeen ? `Page1${ANSWER}` : 'Page1');
  });

  it('has in a new file what was typed into it here, and nothing where it was not offered', async () => {
    // With a ground of its own, which is part of the page only where the answer is.
    const change = (doc: PDFDocument, layers: Layers): void => {
      answered({ isDrawn: false })(doc, layers);
      doc
        .getForm()
        .getTextField('field 1')
        .acroField.dict.set(PDFName.of('MK'), doc.context.obj({ BG: [0.2, 0.4, 0.8] }));
    };
    await openBytes(await layered({ change }));
    // The editor offers one on a layer that is off when it cannot find out about the layers.
    const [{ id: pageId }] = pages();
    const field = formField({ pageId, name: 'field 1', rect: { x: 290, y: 180, w: 20, h: 20 } });
    openDocument.set({ formFields: { [pageId]: [field] }, formValues: { 'field 1': 'TYPED' } });
    const offered = await build(only(0));
    expect(await lettersOn(offered)).toBe('Page1TYPED');
    expect(await boxesOn(offered)).toContain('a field, off');
    openDocument.set({ formFields: {} });
    const hidden = await build(only(0));
    expect(await lettersOn(hidden)).toBe('Page1');
    expect(await boxesOn(hidden)).not.toContain('a field, off');
  });

  it('has its answer in a new file when the document lists no layers, whatever it is on', async () => {
    const layer = (_: Layers, doc: PDFDocument): unknown => {
      doc.catalog.delete(PDFName.of('OCProperties'));
      return { Type: 'OCMD', OCGs: [] };
    };
    const original = await layered({ change: answered({ isDrawn: false, layer }) });
    await openBytes(original);
    const bytes = await build(only(0));
    expect(await boxesOn(bytes)).toEqual(await boxesOn(original));
    expect(await boxesOn(bytes)).toContain(STAMP);
    expect(await lettersOn(bytes)).toContain(ANSWER);
  });
});

describe('the layers of a new file', () => {
  it('are those that its pages use, with what is said of them', async () => {
    await openBytes(await layered());
    const bytes = await build(only(0));
    // What they were known by on the way is not in it.
    expect(/\/Layer[\d.]/.test(everything(bytes))).toBe(false);
    expect(await layersIn(bytes)).toEqual({
      names: ['Internal remarks', 'Dimensions', 'For print'],
      off: ['Internal remarks', 'For print'],
      config: {
        ON: ['Dimensions'],
        OFF: ['Internal remarks', 'For print'],
        Order: [['WORDSOFORDER', 'Internal remarks', ['Dimensions']], 'For print'],
        RBGroups: [['Internal remarks', 'Dimensions']],
        Locked: ['Dimensions'],
        AS: [{ Event: 'Print', Category: ['Print'], OCGs: ['For print'] }],
      },
    });
  });

  it('are none when it has none, or its pages use none', async () => {
    await openBytes(await (await written([{ lines: [['One', 20, 200]] }, { lines: [['Two', 20, 200]] }])).save());
    expect(await layersIn(await build(only(0)))).toBeNull();
    await append(await layered());
    expect(await layersIn(await build(only(1)))).toBeNull();
    expect((await layersIn(await build(only(1, 2))))?.names).toEqual(['Internal remarks', 'Dimensions', 'For print']);
  });

  it('have no words of their own in a file with a redacted page', async () => {
    const more = (doc: PDFDocument, { off }: { off: unknown }): void => {
      // One that the document does not list, and one that is nowhere by itself.
      const { context } = doc;
      const lost = context.register(context.obj({ Type: 'OCG', Name: PDFString.of('WORDSOFLOST') }));
      const inside = context.obj({ Type: 'OCG', Name: PDFString.of('WORDSOFINSIDE'), OCGs: off as never });
      for (const page of doc.getPages()) {
        const properties = page.node.Resources()!.get(PDFName.of('Properties')) as ReturnType<typeof context.obj> & {
          set: (key: PDFName, value: unknown) => void;
        };
        properties.set(PDFName.of('Lost'), lost);
        properties.set(PDFName.of('Inside'), inside);
        page.node.addContentStream(context.register(context.stream('/OC /Lost BDC EMC /OC /Inside BDC EMC')));
      }
    };
    const names = ['WORDSOFOFF', 'WORDSOFON', 'WORDSOFSCREEN', 'WORDSOFUNUSED'] as [string, string, string, string];
    const bytes = await layered({ names, change: more });
    await openBytes(bytes);
    expect(contains(bytes, 'WORDSOFUSAGE')).toBe(true);
    redact(pages()[0]);
    const redacted = await build();
    for (const words of [
      ...names,
      'WORDSOFUSAGE',
      'WORDSOFINTENT',
      'WORDSOFCONFIG',
      'WORDSOFCREATOR',
      'WORDSOFORDER',
      'WORDSOFANOTHER',
      'WORDSOFLOST',
      'WORDSOFINSIDE',
    ])
      expect(contains(redacted, words), words).toBe(false);
    const layers = await layersIn(redacted);
    expect(layers?.names).toEqual(['Layer 1', 'Layer 2', 'Layer 3']);
    expect(layers?.config.Order).toEqual(['Layer 1', ['Layer 2'], 'Layer 3']);
    // What the layer hides on another page is as it was.
    expect(contains(redacted, 'HIDDENWORD')).toBe(true);
  });

  it('have none there either when the document has layers and no list of them', async () => {
    const names = ['WORDSOFOFF', 'WORDSOFON', 'WORDSOFSCREEN', 'WORDSOFUNUSED'] as [string, string, string, string];
    await openBytes(await layered({ names, change: doc => void doc.catalog.delete(PDFName.of('OCProperties')) }));
    expect(contains(await build(only(1)), 'WORDSOFOFF')).toBe(true);
    redact(pages()[0]);
    const redacted = await build();
    for (const words of [...names, 'WORDSOFUSAGE', 'WORDSOFINTENT']) expect(contains(redacted, words), words).toBe(false);
    expect(await layersIn(redacted)).toBeNull();
  });

  describe('in the order that the document lists them in', () => {
    const orderOf = async (order: (layers: Layers, doc: PDFDocument) => unknown[], isRedacted = false): Promise<unknown> => {
      const change = (doc: PDFDocument, layers: Layers): void =>
        void doc.catalog
          .lookup(PDFName.of('OCProperties'), PDFDict)
          .lookup(PDFName.of('D'), PDFDict)
          .set(PDFName.of('Order'), doc.context.obj(order(layers, doc) as never));
      freshEditor();
      await openBytes(await layered({ change }));
      if (isRedacted) redact(pages()[1]);
      return (await layersIn(await build(isRedacted ? {} : only(0))))?.config.Order;
    };
    const words = PDFString.of('Plans');

    it('keep who is under whom, without those that did not come along', async () => {
      expect(await orderOf(({ off, on, notOnScreen }) => [off, [on, [notOnScreen]]])).toEqual(['Internal remarks', ['Dimensions', ['For print']]]);
      // What was under one that is not there takes its place, and is not under the one before.
      expect(await orderOf(({ off, on, notOnScreen, unused }) => [off, unused, [on, notOnScreen]])).toEqual(['Internal remarks', 'Dimensions', 'For print']);
      expect(await orderOf(({ off, unused }) => [off, [words, unused], [unused], null])).toEqual(['Internal remarks']);
    });

    it('keep their headings, which are the document’s own words, only where nothing is redacted', async () => {
      const order = ({ off, on, notOnScreen }: Layers): unknown[] => [
        [words, off, on],
        [PDFString.of('Prints'), notOnScreen],
      ];
      expect(await orderOf(order)).toEqual([
        ['Plans', 'Internal remarks', 'Dimensions'],
        ['Prints', 'For print'],
      ]);
      expect(await orderOf(order, true)).toEqual(['Layer 1', 'Layer 2', 'Layer 3']);
    });

    it('have an end, also when a list holds itself', async () => {
      const round = ({ off }: Layers, { context }: PDFDocument): unknown[] => {
        const ref = context.nextRef();
        context.assign(ref, context.obj([ref, off]));
        return [ref];
      };
      expect(JSON.stringify(await orderOf(round))).toContain('Internal remarks');
    });
  });

  it('are switched by a reader as before, without words of the document’s own where something is redacted', async () => {
    const change = (doc: PDFDocument, { off, on, notOnScreen, unused }: Layers): void => {
      const event = (Event: string, OCGs: PDFRef[], Category: string[]) => ({ Event, OCGs, Category });
      doc.catalog
        .lookup(PDFName.of('OCProperties'), PDFDict)
        .lookup(PDFName.of('D'), PDFDict)
        .set(
          PDFName.of('AS'),
          doc.context.obj([
            event('View', [off, on], ['View', 'WORDSOFCATEGORY']),
            event('Print', [unused], ['Print']),
            event('Export', [notOnScreen], ['WORDSOFCATEGORY']),
            event('WORDSOFEVENT', [on], ['View']),
            7,
          ] as never),
        );
    };
    await openBytes(await layered({ change }));
    expect((await layersIn(await build(only(0))))?.config.AS).toEqual([
      { Event: 'View', OCGs: ['Internal remarks', 'Dimensions'], Category: ['View', 'WORDSOFCATEGORY'] },
      { Event: 'Export', OCGs: ['For print'], Category: ['WORDSOFCATEGORY'] },
    ]);
    redact(pages()[1]);
    const redacted = await build();
    expect((await layersIn(redacted))?.config.AS).toEqual([{ Event: 'View', OCGs: ['Layer 1', 'Layer 2'], Category: ['View'] }]);
    for (const words of ['WORDSOFCATEGORY', 'WORDSOFEVENT']) expect(contains(redacted, words), words).toBe(false);
    // How one is while it is printed is no word of its own, and stays.
    expect(everything(redacted)).toMatch(/\/Print\s*<<\s*\/PrintState \/ON/);
    expect(await boxesOn(redacted)).toEqual(SEEN);
  });

  it('are all on when the document does not say how they are at first', async () => {
    const without = await layered({ change: doc => void doc.catalog.lookup(PDFName.of('OCProperties'), PDFDict).delete(PDFName.of('D')) });
    await openBytes(without);
    expect(await boxesOn(await build(only(1)))).toEqual(await boxesOn(without));
  });
});
