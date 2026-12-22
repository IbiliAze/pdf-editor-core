////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith, blankPages, elements, freshEditor } from '../../../test/editor';
import { drawnPage, fileOf, installEngine, openBytes, readBack, written } from '../../../test/engine';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type FontSpec } from '../../document';
import { openSource } from '../../document/infrastructure/openSource';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { exportStateOf } from '../application/exportState';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './buildPdf';
import { createFontResolver } from './fonts';
////////////////////////////////////////////////////////////////////////////////////////??

const ARIMO: FontSpec = { family: 'Arimo', bold: false, italic: false };
const text = (value: object) => element({ id: 1, type: 'text', x: 20, y: 30, w: 200, text: 'Here', size: 10, color: '#111827', font: ARIMO, ...value });

beforeEach(() => {
  installEngine();
  freshEditor();
});

describe('a page of which only a part is shown', () => {
  it.each([0, 90, 180, 270])('gets what was added where it was put on the screen, turned by %i', async rotate => {
    const doc = await written([{ size: [400, 300], rotate, lines: [] }]);
    // Larger than the page on one side, as some printers' files are: what is shown is where the two overlap.
    doc.getPage(0).setCropBox(50, 40, 500, 200);
    await openBytes(await doc.save());
    const [page] = openDocument.get().pages;
    const sideways = rotate % 180 !== 0;
    expect([page.width, page.height]).toEqual(sideways ? [200, 350] : [350, 200]);
    openDocument.set({ elements: [element({ id: 1, type: 'whiteout', pageId: page.id, x: 20, y: 30, w: 60, h: 40, color: '#00ff00' })] });
    const { at, width, height } = await drawnPage(await buildPdf(exportStateOf()));
    expect([width, height]).toEqual([page.width, page.height]);
    expect([at(22, 32), at(78, 68)]).toEqual(['#00ff00', '#00ff00']);
    expect([at(17, 50), at(83, 50), at(50, 27), at(50, 73)]).toEqual(Array(4).fill('#ffffff'));
  });
});

describe('the fonts of a file', () => {
  const resolver = async () => {
    const out = await PDFDocument.create();
    out.registerFontkit((await import('@pdf-lib/fontkit')).default);
    return createFontResolver(out);
  };
  const original = (bytes: Uint8Array | null | Error) => ({
    key: 'a:0:f1',
    load: vi.fn(async () => {
      if (bytes instanceof Error) throw bytes;
      return bytes;
    }),
  });
  const wholeFont = async () => new Uint8Array(await (await fetch('/app/fonts/arimo-regular.ttf')).arrayBuffer());

  it('are asked for every text whether they have its letters, and not for the first alone', async () => {
    const fontFor = await resolver();
    const own = original(await wholeFont());
    const first = await fontFor(ARIMO, 'Hello', own);
    // Compared by hand: a font is too large to be printed when it is not the one that was expected.
    expect((await fontFor(ARIMO, 'Hello again', own)) === first).toBe(true);
    const other = await fontFor(ARIMO, 'こんにちは', own);
    expect(other === first).toBe(false);
    expect((await fontFor(ARIMO, 'Hello')) === other).toBe(true);
    expect(own.load).toHaveBeenCalledOnce();
  });

  it('are the family that stands in when the document gives none, or one that cannot be used', async () => {
    const fontFor = await resolver();
    const family = await fontFor(ARIMO);
    for (const [i, bytes] of [null, new Uint8Array(100), new Error('damaged')].entries())
      expect((await fontFor(ARIMO, 'Hello', { ...original(bytes), key: `f${i}` })) === family).toBe(true);
  });

  it('fail by name when one cannot be fetched', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
    await expect((await resolver())(ARIMO)).rejects.toThrow('Could not load font /app/fonts/arimo-regular.ttf');
  });
});

describe('a password', () => {
  it('is asked for by the file from then on', async () => {
    editorWith([], blankPages(1));
    const bytes = await buildPdf(exportStateOf(), { password: { userPassword: 'open sesame' } });
    await expect(openSource(fileOf(bytes))).rejects.toMatchObject({ name: 'PasswordRequiredError' });
    expect((await openSource(fileOf(bytes), 'open sesame')).pages).toHaveLength(1);
  });

  it('is not put on a file when none was typed', async () => {
    editorWith([], blankPages(1));
    expect((await openSource(fileOf(await buildPdf(exportStateOf(), { password: { userPassword: '' } })))).source.encrypted).toBe(false);
  });
});

describe('writing a file', () => {
  it('goes on without an element that cannot be drawn', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    editorWith([
      text({ pageId: 'p1', font: { family: 'Lato', bold: false, italic: false } }),
      text({ id: 2, pageId: 'p1', y: 60, text: 'There' }),
      element({ id: 3, type: 'unheard of', pageId: 'p1' }),
    ]);
    const { fetch } = globalThis;
    vi.stubGlobal('fetch', (address: string) => (address.includes('lato') ? Promise.reject(new Error('offline')) : fetch(address)));
    expect((await readBack(await buildPdf(exportStateOf()))).map(found => found.text)).toEqual(['There']);
    expect(warned).toHaveBeenCalledWith('Could not draw text element', expect.any(Error));
  });

  it('says how far it is, and refuses to write a file of no pages', async () => {
    editorWith([], blankPages(2));
    const heard: number[] = [];
    await buildPdf(exportStateOf(), { onProgress: (_message, done) => heard.push(done) });
    expect(heard).toEqual([...heard].sort((a, b) => a - b));
    expect(heard.at(-1)).toBe(0.95);
    await expect(buildPdf(exportStateOf(), { pageIds: ['gone'] })).rejects.toThrow('No pages to export.');
  });

  it('leaves out a page whose file is not there', async () => {
    editorWith([], [...blankPages(1), { ...blankPages(1)[0], id: 'lost', source: { kind: 'pdf', docId: 'gone', pageIndex: 0 } }]);
    expect((await PDFDocument.load(await buildPdf(exportStateOf()))).getPageCount()).toBe(1);
    expect(elements()).toEqual([]);
  });
});
