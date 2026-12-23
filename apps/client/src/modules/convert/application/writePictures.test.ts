////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCanvas, loadImage, type Image } from '@napi-rs/canvas';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { canvasOf, installEngine, keepDrawingsSecret, openBytes, written } from '../../../test/engine';
import { contains, element } from '../../../test/pdfs';
import { unzipped } from '../../../test/unzip';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type EditorElement } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import type { ExportOptions, WrittenFile } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { writePictures } from './writePictures';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { crc32 } from '../domain/crc32';
////////////////////////////////////////////////////////////////////////////////////////??

let bytes: Uint8Array;
beforeAll(async () => {
  const pages = Array.from({ length: 11 }, (_, i) => ({ lines: [[`SECRET ${i + 1}`, 40, 200, 40] as [string, number, number, number]] }));
  bytes = await (await written(pages)).save();
});
beforeEach(async () => {
  installEngine();
  editorWith();
  await openBytes(bytes, 'my/letter.pdf');
});

const png = writePictures('image/png', 'png');
const jpeg = writePictures('image/jpeg', 'jpg');
const ids = (...numbers: number[]): string[] => numbers.map(n => openDocument.get().pages[n - 1].id);
const add = (...elements: EditorElement[]): void => openDocument.set({ elements });
const picture = async ({ bytes: file }: WrittenFile): Promise<Image> => loadImage(Buffer.from(file as Uint8Array));
/** The colour of a point, counted from the top left in pixels. */
const at = (image: Image, x: number, y: number): number[] => {
  const ctx = createCanvas(image.width, image.height).getContext('2d');
  ctx.drawImage(image, 0, 0);
  return [...ctx.getImageData(x, y, 1, 1).data];
};
const darkest = (image: Image, [x, y, w, h]: [number, number, number, number]): number => {
  const ctx = createCanvas(image.width, image.height).getContext('2d');
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(x, y, w, h);
  let least = 255;
  for (let i = 0; i < data.length; i += 4) least = Math.min(least, data[i]);
  return least;
};
const write = (as: typeof png, options: ExportOptions = {}) => as(exportStateOf(), options);

describe('a picture of a page', () => {
  it('is not made of noise, in a browser that keeps what was drawn to itself', async () => {
    keepDrawingsSecret();
    await expect(write(png, { pageIds: ids(1) })).rejects.toThrow('would put noise in your file');
    vi.restoreAllMocks();
  });

  it('is the page on white paper, as fine as was asked for, and says how large it is on paper', async () => {
    const one = await write(png, { pageIds: ids(2), pictureDpi: 144 });
    expect(one).not.toHaveProperty('extension');
    const image = await picture(one);
    expect([image.width, image.height]).toEqual([800, 600]);
    expect(at(image, 5, 5)).toEqual([255, 255, 255, 255]);
    expect(darkest(image, [80, 120, 300, 90])).toBeLessThan(40);
    // 5669 dots to the metre are 144 to the inch.
    const file = Buffer.from(one.bytes as Uint8Array);
    const chunk = file.indexOf('pHYs');
    expect([file.readUInt32BE(chunk + 4), file.readUInt32BE(chunk + 8), file[chunk + 12]]).toEqual([5669, 5669, 1]);
    expect(file.readUInt32BE(chunk + 13)).toBe(crc32(file.subarray(chunk, chunk + 13)));
  });

  it('is only what is left of a page that was cropped', async () => {
    const [page, ...others] = openDocument.get().pages;
    openDocument.set({ pages: [{ ...page, crop: { x: 0, y: 150, w: 400, h: 150 } }, ...others] });
    const image = await picture(await write(png, { pageIds: ids(1), pictureDpi: 72 }));
    expect([image.width, image.height]).toEqual([400, 150]);
    // Its words were above.
    expect(darkest(image, [0, 0, 400, 150])).toBe(255);
  });

  it('is a JPEG when that is asked for, at 150 dots to the inch unless another number is', async () => {
    const one = await write(jpeg, { pageIds: ids(1) });
    const file = one.bytes as Uint8Array;
    expect([...file.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    const image = await picture(one);
    expect([image.width, image.height]).toEqual([833, 625]);
  });

  it('is coarser when the page is too large for a phone to hold, and says so', async () => {
    const huge = await written([{ size: [7000, 7000], lines: [['A plan', 100, 100, 300]] }]);
    await openBytes(await huge.save());
    // Drawing it would take long, and what is asked is how large it would have been.
    const made: HTMLCanvasElement[] = [];
    vi.stubGlobal('document', { createElement: () => made[made.push(canvasOf(1, 1)) - 1] });
    const tell = vi.fn();
    await write(jpeg, { pictureDpi: 300, tell });
    expect(tell.mock.calls).toEqual([['The page is very large, so its picture has 42 dpi.']]);
  });
});

describe('pictures of several pages', () => {
  it('are a zip, each called by its number in the document', async () => {
    const heard: [string, number][] = [];
    const file = await write(png, { pageIds: ids(2, 11), pictureDpi: 72, onProgress: (message, done) => heard.push([message, done]) });
    expect(file).toMatchObject({ extension: 'zip', mime: 'application/zip' });
    const files = await unzipped(file.bytes);
    expect([...files.keys()]).toEqual(['letter 02.png', 'letter 11.png']);
    for (const one of files.values()) expect((await loadImage(Buffer.from(one))).width).toBe(400);
    expect(heard.flatMap(([message, done]) => (message.startsWith('Drawing page') ? [[message, Number(done.toFixed(3))]] : []))).toEqual([
      ['Drawing page 1 of 2…', 0.2],
      ['Drawing page 2 of 2…', 0.6],
    ]);
  });

  it('are called what the download was called', async () => {
    const file = await write(png, { pageIds: ids(2, 11), fileName: 'plans/ground floor' });
    expect([...(await unzipped(file.bytes)).keys()]).toEqual(['plans-ground floor 02.png', 'plans-ground floor 11.png']);
  });

  it('can be unpacked by the programs there are', async () => {
    const { bytes: zip } = await write(png, { pageIds: ids(1, 2, 3), pictureDpi: 72 });
    const folder = mkdtempSync(join(tmpdir(), 'pictures-'));
    try {
      writeFileSync(join(folder, 'pages.zip'), new Uint8Array(await (zip as Blob).arrayBuffer()));
      expect(execFileSync('unzip', ['-t', join(folder, 'pages.zip')], { encoding: 'utf8' })).toContain('No errors detected');
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});

describe('what was redacted', () => {
  const [x, y, w, h] = [35, 60, 150, 50];

  it('is black in the picture, and its words are in none of the bytes', async () => {
    const [pageId] = ids(1);
    add(element({ id: 1, type: 'redact', pageId, x, y, w, h }));
    const one = await write(png, { pageIds: [pageId], pictureDpi: 72 });
    const image = await picture(one);
    for (const [px, py] of [
      [x + 2, y + 2],
      [x + w - 3, y + h - 3],
      [110, 85],
    ])
      expect(Math.max(...at(image, px, py).slice(0, 3))).toBeLessThan(12);
    expect(contains(one.bytes as Uint8Array, 'SECRET')).toBe(false);
    // The number beside the box is still to be seen.
    expect(darkest(image, [200, 60, 60, 50])).toBeLessThan(90);
  });

  it('and what was covered or changed is not to be seen either', async () => {
    const [pageId] = ids(1);
    add(element({ id: 1, type: 'whiteout', pageId, x: 0, y: 0, w: 400, h: 300 }));
    expect(darkest(await picture(await write(png, { pageIds: [pageId], pictureDpi: 72 })), [0, 0, 400, 300])).toBe(255);
  });
});
