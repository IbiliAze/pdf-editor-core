////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, PDFString, type PDFObject, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { contains, element, exportStateFor } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from '../../all';
import { installContexts, type Contribution, type ExportCtx, type ExportOptions, type ExportRun, type ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a step of the export was told of each page, by the page's id. */
let told: Map<string, ExportCtx['annotations']>;
let runs: ExportRun[];
let prepared: ((state: ExportState, options: ExportOptions, forPicture: boolean) => ExportState) | undefined;

const watching: Contribution = {
  name: 'watching',
  exportSteps: [
    { name: 'prepare', at: 'prepare', order: 1, run: (...asked) => prepared?.(...asked) ?? asked[0] },
    {
      name: 'watch',
      at: 'beforeDrawing',
      order: 1,
      run: async run => {
        runs.push(run);
        if (!run.forPicture) for (const ctx of run.pages) told.set(ctx.modelPage.id, ctx.annotations);
      },
    },
  ],
};

beforeEach(() => {
  freshEditor();
  told = new Map();
  runs = [];
  prepared = undefined;
  installContexts([
    ...CONTEXTS.map(context => (context.picturer ? { ...context, picturer: { ...context.picturer, picture: async () => null } } : context)),
    watching,
  ]);
});

const put = (doc: PDFDocument, page: PDFPage, value: Record<string, unknown>): PDFRef => {
  const ref = doc.context.register(doc.context.obj({ Type: 'Annot', Rect: [10, 10, 30, 30], P: page.ref, ...value } as never));
  page.node.addAnnot(ref);
  return ref;
};

/** Two pages, and on the first what was said about it. The second is there to be left out, so that the first is cut loose. */
const discussed = async () => {
  const doc = await PDFDocument.create();
  const [first, second] = [doc.addPage([300, 200]), doc.addPage([300, 200])];
  const note = put(doc, first, {
    Subtype: 'Text',
    Contents: PDFHexString.fromText('FIRSTWORD'),
    T: PDFString.of('Sam'),
    NM: PDFString.of('one'),
    Secret: PDFString.of('PRIVATEKEY'),
  });
  const reply = put(doc, first, { Subtype: 'Text', Contents: PDFString.of('ANSWERWORD'), IRT: note, RT: 'R', F: 30 });
  const state = put(doc, first, {
    Subtype: 'Text',
    Contents: PDFString.of('Completed set by Sam'),
    IRT: note,
    State: PDFString.of('Completed'),
    StateModel: PDFString.of('Review'),
  });
  const popup = put(doc, first, { Subtype: 'Popup', Parent: note, Contents: PDFString.of('POPUPWORD'), Open: true });
  doc.context.lookup(note, PDFDict).set(PDFName.of('Popup'), popup);
  return { doc, first, second, note, reply, state, popup };
};

const onlyTheFirst = async (doc: PDFDocument, options: ExportOptions = {}) => {
  const bytes = await buildPdf(await exportStateFor(doc), { pageIds: ['p1'], ...options });
  const page = (await PDFDocument.load(bytes)).getPage(0);
  const list = page.node.Annots() as PDFArray;
  return { bytes, refs: list.asArray(), all: list.asArray().map(object => page.doc.context.lookup(object, PDFDict)) };
};

const key = (dict: PDFDict, name: string): PDFObject | undefined => dict.get(PDFName.of(name));
const says = (dict: PDFDict): string | undefined => {
  const contents = dict.lookup(PDFName.of('Contents'));
  return contents instanceof PDFString || contents instanceof PDFHexString ? contents.decodeText() : undefined;
};

describe('the comments of a page that is cut loose from its file', () => {
  it('come along with their answers, what became of them and their windows, tied to one another as before', async () => {
    const { doc } = await discussed();
    const { all, refs, bytes } = await onlyTheFirst(doc);
    expect(all.map(says)).toEqual(['FIRSTWORD', 'ANSWERWORD', 'Completed set by Sam', undefined]);
    const [note, reply, state, popup] = all;
    expect([key(reply, 'IRT'), key(state, 'IRT'), key(popup, 'Parent')]).toEqual([refs[0], refs[0], refs[0]]);
    expect(key(note, 'Popup')).toEqual(refs[3]);
    expect(String(key(reply, 'RT'))).toBe('/R');
    expect(state.lookup(PDFName.of('State'), PDFString).asString()).toBe('Completed');
    // Of a window only where it is comes along, and of nothing what this editor does not know.
    expect([contains(bytes, 'POPUPWORD'), contains(bytes, 'PRIVATEKEY')]).toEqual([false, false]);
  });

  it('are tied to nothing that stays behind', async () => {
    const { doc, first, second } = await discussed();
    const elsewhere = put(doc, second, { Subtype: 'Text', Contents: PDFString.of('OTHERPAGE') });
    put(doc, first, { Subtype: 'Text', Contents: PDFString.of('STRAYANSWER'), IRT: elsewhere, RT: 'R' });
    put(doc, first, { Subtype: 'Text', Contents: PDFString.of('Accepted set by Sam'), IRT: elsewhere, State: PDFString.of('Accepted') });
    const { all, bytes } = await onlyTheFirst(doc);
    const stray = all.find(dict => says(dict) === 'STRAYANSWER');
    expect(stray && [key(stray, 'IRT'), key(stray, 'RT')]).toEqual([undefined, undefined]);
    // What became of a comment that is not there would read as one of its own.
    expect(all.some(dict => says(dict) === 'Accepted set by Sam')).toBe(false);
    expect(contains(bytes, 'OTHERPAGE')).toBe(false);
  });

  it('may answer one another in a ring', async () => {
    const { doc, note, state } = await discussed();
    doc.context.lookup(note, PDFDict).set(PDFName.of('IRT'), state);
    const { all } = await onlyTheFirst(doc);
    expect(all.map(says)).toEqual(['FIRSTWORD', 'ANSWERWORD', 'Completed set by Sam', undefined]);
  });
});

describe('what a page brings with it', () => {
  const words = (id: string): [string, string | undefined][] =>
    [...(told.get(id) ?? [])].map(([name, object]) => [name, says(runs.at(-1)!.out.context.lookup(object, PDFDict))]);
  const named = ({ objectNumber }: PDFRef) => `${objectNumber}R`;

  it('is known by the same names whether the original is kept, copied or cut', async () => {
    const { doc, note, reply, state, popup } = await discussed();
    const inFile = async (options: ExportOptions, more: Partial<ExportState> = {}) => {
      const asked = await exportStateFor(doc);
      await buildPdf({ ...asked, ...more, pages: [...asked.pages, ...(more.pages ?? [])] }, options);
      return [runs.at(-1)!.strategy, words('p1')];
    };
    const all = [
      [named(note), 'FIRSTWORD'],
      [named(reply), 'ANSWERWORD'],
      [named(state), 'Completed set by Sam'],
    ];
    expect(await inFile({})).toEqual(['inplace', [...all, [named(popup), 'POPUPWORD']]]);
    expect(await inFile({}, { pages: [{ id: 'p3', source: { kind: 'blank' }, intrinsicRotation: 0, rotation: 0, width: 100, height: 100 }] })).toEqual([
      'rebuild',
      [...all, [named(popup), 'POPUPWORD']],
    ]);
    expect(await inFile({ pageIds: ['p1'] })).toEqual(['rebuild', [...all, [named(popup), undefined]]]);
  });

  it('has a name of its own when it is no object of its own', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    const direct = (value: Record<string, unknown>) => doc.context.obj({ Type: 'Annot', Rect: [10, 10, 30, 30], ...value } as never);
    page.node.set(
      PDFName.of('Annots'),
      doc.context.obj([
        direct({ Subtype: 'Widget' }),
        direct({ Subtype: 'Text', Contents: PDFString.of('A') }),
        direct({ Subtype: 'Highlight', Contents: PDFString.of('B') }),
      ]),
    );
    await buildPdf(await exportStateFor(doc));
    expect(words('p1')).toEqual([
      [expect.stringMatching(/^direct:Text:/), 'A'],
      [expect.stringMatching(/^direct:Highlight:/), 'B'],
    ]);
  });
});

describe('a step that prepares what is to be written', () => {
  it('may leave something out, of the file and of the picture that a page of it becomes', async () => {
    const { doc } = await discussed();
    const box = (text: string) =>
      element({
        id: text.length,
        type: 'text',
        pageId: 'p2',
        x: 10,
        y: 10,
        w: 100,
        text,
        size: 12,
        color: '#000000',
        font: { family: 'Helvetica', bold: false, italic: false },
      });
    const asked: boolean[] = [];
    prepared = (state, _options, forPicture) => {
      asked.push(forPicture);
      return { ...state, elements: state.elements.filter(el => el.type !== 'text') };
    };
    const state = await exportStateFor(doc, { elements: [box('LEFTOUT'), element({ id: 90, type: 'redact', pageId: 'p2', x: 0, y: 0, w: 50, h: 50 })] });
    // There is no camera here, so a page that has to be pictured ends it. What was to be pictured is known by then.
    await expect(buildPdf(state)).rejects.toThrow(/redacted/);
    expect(asked).toEqual([false, true]);
    expect(runs.map(run => [run.forPicture, run.state.elements.length])).toEqual([[true, 0]]);
  });
});
