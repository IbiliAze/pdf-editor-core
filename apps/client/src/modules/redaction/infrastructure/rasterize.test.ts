////////////////////////////////////////////////////////////////////////////////////??TEST
import { dragOver, editorWith, elements } from '../../../test/editor';
import { canvasOf, drawnPage, installEngine, openBytes, readBack, written } from '../../../test/engine';
import { contains, element, everything } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { rasterizePage } from './rasterize';
////////////////////////////////////////////////////////////////////////////////////////??

const LINES: [string, number, number, number][] = [
  ['SECRET', 40, 200, 40],
  ['public', 40, 100, 40],
];
let bytes: Uint8Array;
beforeAll(async () => {
  bytes = await (await written([{ lines: LINES }])).save();
});
beforeEach(async () => {
  installEngine();
  editorWith();
  await openBytes(bytes);
});

const [LEFT, TOP, RIGHT, BOTTOM] = [30, 60, 230, 110];
const mark = (): void => {
  editor.set({ tool: 'redact' });
  dragOver(openDocument.get().pages[0], [
    { x: LEFT, y: TOP },
    { x: RIGHT, y: BOTTOM },
  ]);
};

describe('a redacted page', () => {
  it('leaves as a picture with a black box, and nothing of the words is in the file', async () => {
    mark();
    const redacted = await buildPdf(exportStateOf());
    expect(await readBack(redacted)).toEqual([]);
    expect(contains(redacted, 'SECRET')).toBe(false);
    expect(everything(redacted)).toContain('DCTDecode');
    const { at, width, height } = await drawnPage(redacted);
    expect([width, height]).toEqual([400, 300]);
    expect([at(LEFT + 2, TOP + 2), at(RIGHT - 2, BOTTOM - 2), at(100, 85)]).toEqual(['#000000', '#000000', '#000000']);
    expect(at(300, 85)).toBe('#ffffff');
    // The other line can still be read, as a picture.
    const row = Array.from({ length: 100 }, (_, i) => at(40 + i, 190));
    expect(row.some(colour => colour < '#333333')).toBe(true);
  });

  it('is asked for by a drag that was meant', () => {
    editor.set({ tool: 'redact' });
    dragOver(openDocument.get().pages[0], [
      { x: 10, y: 10 },
      { x: 12, y: 60 },
    ]);
    expect(elements()).toEqual([]);
    mark();
    expect(elements()).toMatchObject([{ type: 'redact', x: LEFT, y: TOP, w: RIGHT - LEFT, h: BOTTOM - TOP }]);
  });
});

describe('the picture of a page', () => {
  const page = () => openDocument.get().pages[0];
  const sizeAt = async (dpi: number, size: { width: number; height: number }) => {
    const made: HTMLCanvasElement[] = [];
    vi.stubGlobal('document', {
      createElement: () => {
        const canvas = canvasOf(1, 1);
        made.push(canvas);
        return canvas;
      },
    });
    await rasterizePage(exportStateOf(), { ...page(), ...size }, dpi, bytes);
    return made[0].width;
  };

  it('is as fine as was asked for, and coarser when the page is so large that a phone could not hold it', async () => {
    expect(await sizeAt(144, { width: 400, height: 300 })).toBe(800);
    expect(await sizeAt(144, { width: 4000, height: 4000 })).toBe(400 * 2 * 0.75 ** 2);
  });

  it('covers a part-covered row or column of dots too', async () => {
    const box = { id: 1, type: 'redact', pageId: page().id, x: 200.4, y: 20.4, w: -100, h: 40.2 };
    openDocument.set({ elements: [box, { ...box, id: 2, pageId: 'another', x: 390 }].map(element) });
    const canvas = canvasOf(1, 1);
    vi.stubGlobal('document', { createElement: () => canvas });
    await rasterizePage(exportStateOf(), page(), 72, bytes);
    const dark = (x: number, y: number) => (canvas.getContext('2d') as unknown as CanvasRenderingContext2D).getImageData(x, y, 1, 1).data[0] === 0;
    expect([dark(100, 20), dark(200, 60)]).toEqual([true, true]);
    expect([dark(99, 20), dark(201, 60), dark(395, 30)]).toEqual([false, false, false]);
  });

  it('is none when the browser cannot make one, and then nothing is downloaded', async () => {
    vi.stubGlobal('document', { createElement: () => Object.assign(canvasOf(1, 1), { getContext: () => null }) });
    expect(await rasterizePage(exportStateOf(), page(), 72, bytes)).toBeNull();
    vi.stubGlobal('document', { createElement: () => Object.assign(canvasOf(1, 1), { toBlob: (give: (blob: null) => void) => give(null) }) });
    expect(await rasterizePage(exportStateOf(), page(), 72, bytes)).toBeNull();
    mark();
    await expect(buildPdf(exportStateOf())).rejects.toThrow('Nothing was downloaded');
  });
});
