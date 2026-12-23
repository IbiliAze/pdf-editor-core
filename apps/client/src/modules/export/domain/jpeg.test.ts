////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { PDFDocument, PDFName } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { drawnPage, installEngine } from '../../../test/engine';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { encodeJpeg } from './jpeg';
////////////////////////////////////////////////////////////////////////////////////////??

/** Each point is made from where it is. */
const samples = (width: number, height: number, of: (x: number, y: number) => number[]): Uint8Array =>
  Uint8Array.from(Array.from({ length: width * height }, (_, i) => of(i % width, Math.floor(i / width))).flat());

const greysOf = async (jpeg: Uint8Array): Promise<{ width: number; height: number; at: (x: number, y: number) => number }> => {
  const image = await loadImage(Buffer.from(jpeg));
  const ctx = createCanvas(image.width, image.height).getContext('2d');
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, image.width, image.height);
  return { width: image.width, height: image.height, at: (x, y) => data[(y * image.width + x) * 4] };
};

describe('a grey JPEG', () => {
  const waves = (x: number, y: number): number => Math.round(128 + 60 * Math.sin(x / 7) + 50 * Math.cos(y / 5));

  it.each([
    [40, 24],
    [37, 19],
    [1, 1],
    [300, 3],
  ])('has the points it was made from, of %i by %i', async (width, height) => {
    const jpeg = encodeJpeg(
      samples(width, height, (x, y) => [waves(x, y)]),
      { width, height },
      1,
      0.95,
    );
    const read = await greysOf(jpeg);
    expect([read.width, read.height]).toEqual([width, height]);
    let worst = 0;
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) worst = Math.max(worst, Math.abs(read.at(x, y) - waves(x, y)));
    expect(worst).toBeLessThan(6);
  });

  it('has its hard edges, its black and its white', async () => {
    const jpeg = encodeJpeg(
      samples(64, 64, (x, y) => [(x >> 3) % 2 === (y >> 3) % 2 ? 0 : 255]),
      { width: 64, height: 64 },
      1,
      0.9,
    );
    const read = await greysOf(jpeg);
    for (const [x, y, expected] of [
      [3, 3, 0],
      [11, 3, 255],
      [60, 60, 0],
      [52, 60, 255],
    ])
      expect(Math.abs(read.at(x, y) - expected)).toBeLessThan(3);
  });

  it('is smaller and coarser when less is asked of it, and lives through noise', async () => {
    let seed = 1;
    const noise = samples(256, 256, () => {
      seed = (seed * 16807) % 2147483647;
      return [seed % 256];
    });
    const sizes = [1, 0.85, 0.5, 0.1, 0].map(quality => encodeJpeg(noise, { width: 256, height: 256 }, 1, quality).length);
    expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
    expect(new Set(sizes).size).toBe(5);
    const read = await greysOf(encodeJpeg(noise, { width: 256, height: 256 }, 1, 1));
    expect(Math.abs(read.at(100, 100) - noise[100 * 256 + 100])).toBeLessThan(8);
  });
});

it('has four inks as they are, and a reader of PDFs mixes them', async () => {
  installEngine();
  const inks = [
    [255, 0, 0, 0],
    [0, 255, 0, 0],
    [0, 0, 255, 0],
    [0, 0, 0, 255],
  ];
  const jpeg = encodeJpeg(
    samples(64, 16, x => inks[x >> 4]),
    { width: 64, height: 16 },
    4,
    0.9,
  );
  const doc = await PDFDocument.create();
  const page = doc.addPage([64, 16]);
  const picture = doc.context.register(
    doc.context.stream(jpeg, { Type: 'XObject', Subtype: 'Image', Width: 64, Height: 16, BitsPerComponent: 8, ColorSpace: 'DeviceCMYK', Filter: 'DCTDecode' }),
  );
  page.node.setXObject(PDFName.of('P'), picture);
  page.node.addContentStream(doc.context.register(doc.context.stream('64 0 0 16 0 0 cm /P Do')));
  const { at } = await drawnPage(await doc.save());
  const [cyan, magenta, yellow, black] = [8, 24, 40, 56].map(x => [1, 3, 5].map(i => parseInt(at(x, 8).slice(i, i + 2), 16)));
  expect(cyan[0]).toBeLessThan(80);
  expect(cyan[2]).toBeGreaterThan(180);
  expect(magenta[1]).toBeLessThan(80);
  expect(yellow[2]).toBeLessThan(80);
  expect(yellow[0]).toBeGreaterThan(200);
  expect(Math.max(...black)).toBeLessThan(60);
});
