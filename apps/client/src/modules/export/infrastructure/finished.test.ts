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
  const resolver = async (onMissing?: (characters: string[]) => void) => {
    const out = await PDFDocument.create();
    out.registerFontkit((await import('@pdf-lib/fontkit')).default);
    return createFontResolver(out, onMissing);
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

  it('give way to one that has the letters they lack', async () => {
    const fontFor = await resolver();
    // Lato and Helvetica know no Greek and no Ł, and Tinos is nearer to Times than Arimo is.
    const nameOf = async (family: FontSpec['family'], sample: string) => (await fontFor({ ...ARIMO, family }, sample)).name;
    expect(await nameOf('Lato', 'Letter')).toMatch(/^Lato/);
    expect(await nameOf('Lato', 'Γράμμα')).toMatch(/^Arimo/);
    expect(await nameOf('Helvetica', 'Letter')).toBe('Helvetica');
    expect(await nameOf('Helvetica', 'Łódź')).toMatch(/^Arimo/);
    expect(await nameOf('Times', 'Łódź')).toMatch(/^Tinos/);
    // A dash that Helvetica has to write as another is no reason to leave it.
    expect(await nameOf('Helvetica', 'one‐two')).toBe('Helvetica');
  });

  it('stay what was chosen when none has them all', async () => {
    const fontFor = await resolver();
    expect((await fontFor({ ...ARIMO, family: 'Lato' }, 'Tea 茶')).name).toMatch(/^Lato/);
  });

  it('are the ones that lack the fewest, so that one odd sign does not take a word with it', async () => {
    const missing: string[][] = [];
    const fontFor = await resolver(characters => void missing.push(characters));
    expect((await fontFor({ ...ARIMO, family: 'Helvetica' }, 'Привет 茶')).name).toMatch(/^Arimo/);
    expect(missing).toEqual([['茶']]);
  });

  it.each([
    ['is not there', async () => new Response(null, { status: 404 })],
    ['does not arrive', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('say what to do when one %s', async (_how, fetched) => {
    vi.stubGlobal('fetch', fetched);
    await expect((await resolver())(ARIMO)).rejects.toThrow('A font could not be loaded. Check your connection, then download again.');
  });
});

describe('a password', () => {
  it('is asked for by the file from then on', async () => {
    editorWith([], blankPages(1));
    const bytes = await buildPdf(exportStateOf(), { password: { userPassword: 'open sesame' } });
    await expect(openSource(fileOf(bytes))).rejects.toMatchObject({ name: 'PasswordRequiredError' });
    expect((await openSource(fileOf(bytes), 'open sesame')).pages).toHaveLength(1);
  });

  it('leaves the file under the name of its maker', async () => {
    editorWith([], blankPages(1));
    const bytes = await buildPdf(exportStateOf(), { password: { userPassword: 'open sesame' } });
    const { pdfjs } = (await openSource(fileOf(bytes), 'open sesame')).source;
    expect((await pdfjs.getMetadata()).info).toMatchObject({ Producer: expect.stringContaining('pdf-editor.eightmile.co.uk') });
  });

  it('is not put on a file when none was typed', async () => {
    editorWith([], blankPages(1));
    expect((await openSource(fileOf(await buildPdf(exportStateOf(), { password: { userPassword: '' } })))).source.encrypted).toBe(false);
  });
});

describe('writing a file', () => {
  const damaged = { id: 'img-1', bytes: new Uint8Array([1, 2, 3]).buffer, mime: 'image/png' as const, url: '', width: 1, height: 1 };
  const picture = (value: object) => element({ type: 'image', assetId: 'img-1', x: 20, y: 30, w: 20, h: 20, ...value });

  it('goes on without an element that cannot be drawn, and says on which page it was', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    editorWith(
      [picture({ id: 1, pageId: 'p2' }), text({ id: 2, pageId: 'p1', y: 60, text: 'There' }), element({ id: 3, type: 'unheard of', pageId: 'p1' })],
      blankPages(2),
    );
    openDocument.get().addAsset(damaged);
    const told = vi.fn();
    expect((await readBack(await buildPdf(exportStateOf(), { tell: told }))).map(found => found.text)).toEqual(['There']);
    expect(warned).toHaveBeenCalledWith('Could not draw image element', expect.anything());
    expect(told.mock.calls).toEqual([['Something you added to page 2 could not be written, and is missing from the file.', true]]);
  });

  it('says the right page also when it was on its way to becoming a picture', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    editorWith([picture({ id: 1, pageId: 'p2' }), element({ id: 2, type: 'redact', pageId: 'p2', x: 0, y: 0, w: 90, h: 90 })], blankPages(2));
    openDocument.get().addAsset(damaged);
    const told = vi.fn();
    await buildPdf(exportStateOf(), { tell: told });
    expect(told.mock.calls).toEqual([['Something you added to page 2 could not be written, and is missing from the file.', true]]);
  });

  it('is given up when a font does not arrive, because the words would be missing and the next try may have them', async () => {
    editorWith([text({ pageId: 'p1', font: { family: 'Lato', bold: false, italic: false } })]);
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(buildPdf(exportStateOf())).rejects.toThrow('A font could not be loaded.');
  });

  it('says which letters it had to leave out, and leaves no empty box where they were', async () => {
    editorWith([text({ pageId: 'p1', text: 'Tea\t茶 for 茶 and 二\u200d' }), text({ id: 2, pageId: 'p1', y: 60, text: '一三四五六七' })]);
    const told: string[] = [];
    const [{ text: said }] = await readBack(await buildPdf(exportStateOf(), { tell: note => told.push(note) }));
    expect(said.replace(/\s+/g, ' ')).toBe('Tea for and');
    expect(told).toEqual(['“茶”, “二”, “一”, “三”, “四” and 3 more could not be written, because the font does not have them.']);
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
