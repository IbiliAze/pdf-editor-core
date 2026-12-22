////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { drawnPage, installEngine, readBack } from '../../../test/engine';
import { element, everything, PIXEL } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, wrapLines, type EditorElement, type Rotation } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { rotatePages } from '../../pages/application/pageActions';
////////////////////////////////////////////////////////////////////////////////////////??

const ARIMO = { family: 'Arimo', bold: false, italic: false };
const on = (value: object) => element({ id: 1, pageId: 'p1', x: 50, y: 40, w: 200, h: 100, ...value });
const text = (value: object) => on({ type: 'text', size: 16, color: '#111827', font: ARIMO, ...value });
const shape = (value: object) => on({ type: 'shape', color: '#ff0000', strokeWidth: 4, fill: null, opacity: 1, ...value });

const exported = (...elements: EditorElement[]): Promise<Uint8Array> => {
  editorWith(elements);
  return buildPdf(exportStateOf());
};
const drawn = async (...elements: EditorElement[]) => drawnPage(await exported(...elements));

beforeEach(installEngine);

describe('a picture in the file', () => {
  /** Red and green above, blue and yellow below. */
  const quarters = (): Uint8Array => {
    const canvas = createCanvas(40, 20);
    const ctx = canvas.getContext('2d');
    for (const [i, color] of ['#ff0000', '#00ff00', '#0000ff', '#ffff00'].entries()) {
      ctx.fillStyle = color;
      ctx.fillRect((i % 2) * 20, Math.floor(i / 2) * 10, 20, 10);
    }
    return new Uint8Array(canvas.toBuffer('image/png'));
  };
  const picture = on({ type: 'image', assetId: 'a', kind: 'signature', w: 120, h: 60 });
  /** The colours of its four quarters, read as text is: where it is on the page now. */
  const seen = async (rotation: Rotation, turnedBy = 0): Promise<string[]> => {
    editorWith([picture], [{ ...blankPages(1)[0], rotation }]);
    openDocument.set({ assets: { a: { id: 'a', bytes: quarters(), mime: 'image/png', url: '', width: 40, height: 20 } as never } });
    if (turnedBy) rotatePages(['p1'], turnedBy);
    const [{ x, y, w, h }] = openDocument.get().elements as unknown as { x: number; y: number; w: number; h: number }[];
    const { at } = await drawnPage(await buildPdf(exportStateOf()));
    return [at(x + w / 4, y + h / 4), at(x + (w * 3) / 4, y + h / 4), at(x + w / 4, y + (h * 3) / 4), at(x + (w * 3) / 4, y + (h * 3) / 4)];
  };
  const [RED, GREEN, BLUE, YELLOW] = ['#ff0000', '#00ff00', '#0000ff', '#ffff00'];

  it.each([0, 90, 180, 270] as const)('stands upright on a page that was turned by %i before', async rotation => {
    expect(await seen(rotation)).toEqual([RED, GREEN, BLUE, YELLOW]);
  });

  it.each([
    [90, [BLUE, RED, YELLOW, GREEN]],
    [180, [YELLOW, BLUE, GREEN, RED]],
    [-90, [GREEN, YELLOW, RED, BLUE]],
  ])('turns with its page when that is turned by %i after', async (turnedBy, quartersNow) => {
    expect(await seen(0, turnedBy)).toEqual(quartersNow);
    expect(await seen(90, turnedBy)).toEqual(quartersNow);
  });
});

describe('a text box in the file', () => {
  const SENTENCE = 'This sentence is a good deal longer than the box it stands in, so it has to be broken into lines.';

  it('is broken into lines that stay inside its width', async () => {
    const lines = await readBack(await exported(text({ text: SENTENCE })));
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.map(line => line.text).join(' ')).toBe(SENTENCE);
    const { default: fontkit } = await import('@pdf-lib/fontkit');
    const measuring = await PDFDocument.create();
    measuring.registerFontkit(fontkit);
    const font = await measuring.embedFont(await (await fetch('/app/fonts/arimo-regular.ttf')).arrayBuffer());
    for (const line of lines) expect(font.widthOfTextAtSize(line.text, 16)).toBeLessThanOrEqual(200);
    expect(lines).toHaveLength(wrapLines(SENTENCE, 200, part => font.widthOfTextAtSize(part, 16)).length);
  });

  it('begins at the top of the box and goes down a line at a time', async () => {
    const [first, second] = await readBack(await exported(text({ text: 'One\nTwo' })));
    expect(first).toMatchObject({ text: 'One', x: 50, size: 16 });
    expect(first.y).toBeCloseTo(300 - 40 - 16 * 0.8, 1);
    expect(first.y - second.y).toBeCloseTo(20, 1);
  });

  it('keeps to the middle or the right when it was told to', async () => {
    const xOf = async (align?: string) => (await readBack(await exported(text({ text: 'Word', align }))))[0].x;
    const [left, middle, right] = [await xOf(), await xOf('center'), await xOf('right')];
    expect(left).toBe(50);
    expect(middle).toBeCloseTo((left + right) / 2, 1);
    expect(right).toBeGreaterThan(200);
  });

  it('is nothing when it is empty', async () => {
    expect(await readBack(await exported(text({ text: '  \n ' })))).toEqual([]);
  });
});

describe('what is drawn on a page', () => {
  it('lies where it lay on the screen', async () => {
    const { at } = await drawn(on({ type: 'whiteout', color: '#00ff00' }));
    expect([at(51, 41), at(249, 139)]).toEqual(['#00ff00', '#00ff00']);
    expect([at(48, 41), at(252, 139), at(51, 38), at(249, 142)]).toEqual(Array(4).fill('#ffffff'));
  });

  it('is white when a whiteout has no colour, and lets the text show through a highlight', async () => {
    const { at } = await drawn(
      on({ id: 1, type: 'whiteout', color: '#0000ff' }),
      on({ id: 2, type: 'whiteout', w: 100 }),
      on({ id: 3, type: 'highlight', x: 260, w: 40 }),
    );
    expect(at(60, 60)).toBe('#ffffff');
    expect(at(200, 60)).toBe('#0000ff');
    expect(at(270, 60)).toMatch(/^#f[ef]f[0-9a-f]/);
    expect(at(270, 60)).not.toBe('#ffffff');
  });

  it('follows the pen, and a marker is seen through', async () => {
    const points = [
      { x: 50, y: 50 },
      { x: 150, y: 50 },
      { x: 150, y: 150 },
    ];
    const { at } = await drawn(element({ id: 1, type: 'path', pageId: 'p1', points, color: '#ff0000', width: 6 }));
    expect([at(100, 50), at(150, 100), at(100, 100)]).toEqual(['#ff0000', '#ff0000', '#ffffff']);
    expect(everything(await exported(element({ id: 1, type: 'path', pageId: 'p1', points, color: '#ff0000', width: 6, marker: true })))).toContain('/Multiply');
  });

  it.each(['rect', 'ellipse'])('is an outline without a fill, and filled with one: %s', async kind => {
    const empty = await drawn(shape({ shape: kind }));
    expect([empty.at(150, 40), empty.at(150, 90)]).toEqual(['#ff0000', '#ffffff']);
    const filled = await drawn(shape({ shape: kind, fill: '#0000ff' }));
    expect([filled.at(150, 40), filled.at(150, 90)]).toEqual(['#ff0000', '#0000ff']);
  });

  it('runs the way a line was drawn, with a head where an arrow ends', async () => {
    const line = await drawn(shape({ shape: 'line', x: 50, y: 140, w: 200, h: -100 }));
    expect([line.at(150, 90), line.at(60, 45)]).toEqual(['#ff0000', '#ffffff']);
    const arrow = await drawn(shape({ shape: 'arrow', y: 90, h: 0 }));
    expect(arrow.at(242, 86)).toBe('#ff0000');
    expect(arrow.at(58, 86)).toBe('#ffffff');
    const point = await drawn(shape({ shape: 'arrow', w: 0, h: 0 }));
    expect(point.at(60, 60)).toBe('#ffffff');
  });
});

describe('a picture in the file', () => {
  const asset = (id: string, mime: 'image/png' | 'image/jpeg', bytes: Uint8Array) => ({
    id,
    mime,
    bytes: bytes.slice().buffer as ArrayBuffer,
    url: '',
    width: 1,
    height: 1,
  });
  const withPictures = async (...elements: EditorElement[]): Promise<Uint8Array> => {
    editorWith(elements, blankPages(2));
    const canvas = document.createElement('canvas') as unknown as { encode: (kind: 'jpeg') => Promise<Buffer> };
    openDocument.get().addAsset(asset('png', 'image/png', PIXEL));
    openDocument.get().addAsset(asset('jpg', 'image/jpeg', new Uint8Array(await canvas.encode('jpeg'))));
    return buildPdf(exportStateOf());
  };

  it('is put in once, however often it is shown', async () => {
    const bytes = await withPictures(on({ type: 'image', assetId: 'png' }), on({ id: 2, type: 'image', assetId: 'png', pageId: 'p2', opacity: 0.5 }));
    const images = (await PDFDocument.load(bytes)).context.enumerateIndirectObjects().filter(([, object]) => String(object).includes('/Subtype /Image\n'));
    // The picture, and what is see-through in it.
    expect(images.length).toBeLessThanOrEqual(2);
  });

  it('can be a photograph, and is left out when it is gone', async () => {
    expect(everything(await withPictures(on({ type: 'image', assetId: 'jpg' })))).toContain('DCTDecode');
    expect(everything(await withPictures(on({ type: 'image', assetId: 'gone' })))).not.toContain('/Image');
  });
});
