////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRawStream, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { drawnPage, installEngine, keepDrawingsSecret } from '../../../../test/engine';
import { drawing, jpegOf, photo, pictureOf, pictureOn } from '../../../../test/pictures';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportOptions } from '../../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Smaller } from '../../domain/smaller';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { makeSmaller, withRoomFor } from './makeSmaller';
////////////////////////////////////////////////////////////////////////////////////////??

const SIZE = 400;
const OF_THREE = { Width: SIZE, Height: SIZE, ColorSpace: 'DeviceRGB' };
const OF_ONE = { Width: SIZE, Height: SIZE, ColorSpace: 'DeviceGray' };
const n = PDFName.of;

/** A page of 200 points with a picture as `P` an inch and a half wide on yellow: 400 points of a picture are far more than it shows. */
const pageWith = async (picture: (doc: PDFDocument) => PDFRef, pages = 1, side = 100): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const ref = picture(doc);
  for (let i = 0; i < pages; i += 1) {
    const page = doc.addPage([200, 200]);
    page.node.setXObject(n('P'), ref);
    page.node.addContentStream(doc.context.register(doc.context.stream(`1 1 0 rg 0 0 200 200 re f q ${side} 0 0 ${side} 50 50 cm /P Do Q`)));
  }
  return doc.save();
};

const made = async (bytes: Uint8Array, smaller: Smaller = 'medium', options: ExportOptions = {}) => {
  const notes: string[] = [];
  const out = await makeSmaller(bytes, { smaller, tell: note => notes.push(note), ...options });
  const doc = await PDFDocument.load(out, { updateMetadata: false });
  const picture = pictureOn(doc, 0, 'P');
  const says = (key: string, of = picture) => of.dict.lookup(n(key));
  return { out, doc, picture, notes, says, width: (says('Width') as PDFNumber).asNumber(), filter: String(says('Filter')) };
};

/** `toEqual` looks at every byte by itself, which takes a second for a picture. */
const isSame = (a: Uint8Array, b: Uint8Array): boolean => Buffer.from(a).equals(b);
const partsOf = (colour: string): number[] => [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
/** How far the colours of two files are from each other at the most, over the whole of the first page. */
const distance = async (a: Uint8Array, b: Uint8Array): Promise<number> => {
  const [before, after] = [await drawnPage(a), await drawnPage(b)];
  let most = 0;
  for (let y = 5; y < 200; y += 10) {
    for (let x = 5; x < 200; x += 10) {
      const [one, other] = [partsOf(before.at(x, y)), partsOf(after.at(x, y))];
      most = Math.max(most, ...one.map((part, i) => Math.abs(part - other[i])));
    }
  }
  return most;
};

beforeEach(installEngine);

it('leaves the file as it is when nobody asked', async () => {
  const bytes = await pageWith(doc => pictureOf(doc, photo(SIZE, SIZE), OF_THREE));
  expect(await makeSmaller(bytes, {})).toBe(bytes);
});

describe('a photograph', () => {
  const bytes = () => pageWith(doc => pictureOf(doc, photo(SIZE, SIZE), OF_THREE));

  it('becomes a JPEG as fine as the page shows it, and coarser the more is asked', async () => {
    const before = await bytes();
    const widths = [];
    let last = before.length;
    for (const level of ['light', 'medium', 'strong'] as const) {
      const { out, width, filter, says } = await made(before, level);
      expect(filter).toBe('/DCTDecode');
      expect(String(says('ColorSpace'))).toBe('/DeviceRGB');
      expect(out.length).toBeLessThan(last);
      last = out.length;
      widths.push(width);
    }
    expect(widths).toEqual([306, 208, 133]);
  });

  it('looks the same', async () => {
    const before = await bytes();
    expect(await distance(before, (await made(before, 'light')).out)).toBeLessThan(24);
  });

  it('says what came of it', async () => {
    const before = await bytes();
    const { notes } = await made(before);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/^It is \d+ KB now, and was \d+ KB\.$/);
  });

  it('is written once for all the pages it is on, and each page is still there', async () => {
    const { doc, picture } = await made(await pageWith(d => pictureOf(d, photo(SIZE, SIZE), OF_THREE), 3));
    expect(doc.getPageCount()).toBe(3);
    expect(pictureOn(doc, 2, 'P')).toBe(picture);
  });
});

describe('a JPEG', () => {
  const at =
    (quality: number, size = SIZE) =>
    (doc: PDFDocument) =>
      pictureOf(doc, jpegOf(photo(size, size), size, size, quality), { Width: size, Height: size, ColorSpace: 'DeviceRGB', Filter: 'DCTDecode' });

  it('that is finer than it has to be is written again', async () => {
    const before = await pageWith(at(95));
    const { width, out } = await made(before);
    expect(width).toBe(208);
    expect(out.length).toBeLessThan(before.length / 3);
  });

  it('that has given up as much already is let be, and nothing is lost by writing it twice', async () => {
    const before = await pageWith(at(20, 200));
    const { out, notes, picture } = await made(before);
    expect(out.length).toBeLessThanOrEqual(before.length);
    expect(isSame(picture.contents, pictureOn(await PDFDocument.load(before), 0, 'P').contents)).toBe(true);
    expect(notes[0]).toMatch(/^There was nothing in it to make smaller, so it is still \d+ KB\.$/);
  });

  it('that cannot be read stays as it was', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const before = await pageWith(doc => pictureOf(doc, photo(60, 60), { ...OF_THREE, Filter: 'DCTDecode' }));
    const { picture } = await made(before);
    expect([...picture.contents]).toEqual([...photo(60, 60)]);
    expect(warn).toHaveBeenCalledWith('A picture could not be made smaller', expect.any(Error));
  });
});

describe('what is see-through', () => {
  const opacity = Uint8Array.from({ length: SIZE * SIZE }, (_, i) => (i % SIZE < SIZE / 2 ? 255 : 60));

  it('stays so, in as many steps, with a mask that is kept to the point', async () => {
    const before = await pageWith(doc => pictureOf(doc, photo(SIZE, SIZE), { ...OF_THREE, SMask: pictureOf(doc, opacity, OF_ONE) }));
    const { out, says } = await made(before);
    const mask = says('SMask') as PDFRawStream;
    expect(String(says('Filter', mask))).toBe('/FlateDecode');
    expect(String(says('Width', mask))).toBe('208');
    expect(await distance(before, out)).toBeLessThan(40);
    // Yellow shows through on the right, and not on the left.
    const drawn = await drawnPage(out);
    expect(partsOf(drawn.at(130, 100))[0]).toBeGreaterThan(200);
    expect(partsOf(drawn.at(130, 100))[2]).toBeLessThan(80);
  });

  it('is so by one mask for two pictures, which is still one', async () => {
    const doc = await PDFDocument.create();
    const SMask = pictureOf(doc, opacity, OF_ONE);
    const [first, second] = [photo(SIZE, SIZE), photo(SIZE, SIZE).map(value => 255 - value)].map(points => pictureOf(doc, points, { ...OF_THREE, SMask }));
    const page = doc.addPage([200, 200]);
    page.node.setXObject(n('P'), first);
    page.node.setXObject(n('Q'), second);
    page.node.addContentStream(doc.context.register(doc.context.stream('q 90 0 0 90 0 0 cm /P Do Q q 90 0 0 90 100 0 cm /Q Do Q')));
    const { doc: after, picture } = await made(await doc.save());
    expect(picture.dict.get(n('SMask'))).toBe(pictureOn(after, 0, 'Q').dict.get(n('SMask')));
  });

  it('is let be when its colours are mixed with a ground, or when it is cut out', async () => {
    for (const says of [
      (doc: PDFDocument) => ({ SMask: pictureOf(doc, opacity, { ...OF_ONE, Matte: [0, 0, 0] }) }),
      (doc: PDFDocument) => ({
        Mask: pictureOf(doc, opacity.slice(0, (SIZE * SIZE) / 8), { Width: SIZE, Height: SIZE, BitsPerComponent: 1, ImageMask: true }),
      }),
      () => ({ Mask: [0, 10, 0, 10, 0, 10] }),
      (doc: PDFDocument) => ({ SMask: pictureOf(doc, opacity, { ...OF_ONE, Filter: 'JPXDecode' }) }),
    ]) {
      const { width, filter } = await made(await pageWith(doc => pictureOf(doc, photo(SIZE, SIZE), { ...OF_THREE, ...says(doc) })), 'strong');
      expect([width, filter]).toEqual([SIZE, '/FlateDecode']);
    }
  });
});

describe('a drawing', () => {
  it('keeps its edges, and has no more colours to it than it needs', async () => {
    const before = await pageWith(doc => pictureOf(doc, drawing(200, 200), { ...OF_THREE, Width: 200, Height: 200, Filter: undefined }), 1, 100);
    const { filter, out } = await made(before);
    expect(filter).toBe('/FlateDecode');
    expect(await distance(before, out)).toBe(0);
  });

  it('may be a JPEG when all that counts is the size', async () => {
    const lively = photo(SIZE, SIZE);
    const grainy = drawing(SIZE, SIZE).map((value, i) => (Math.floor(i / 3) % SIZE < SIZE / 3 ? lively[i] : value));
    const before = await pageWith(doc => pictureOf(doc, grainy, OF_THREE));
    expect((await made(before, 'medium')).filter).toBe('/FlateDecode');
    expect((await made(before, 'strong')).filter).toBe('/DCTDecode');
  });

  it('whose points name colours of a list is read by them', async () => {
    // The list goes from one colour to another, so that what lies between two points of it lies between their colours too.
    const colours = Uint8Array.from({ length: 256 * 3 }, (_, i) => [Math.floor(i / 3), 40, 255 - Math.floor(i / 3)][i % 3]);
    const indices = photo(SIZE, SIZE).filter((_, i) => i % 3 === 0);
    for (const list of [
      (doc: PDFDocument) => doc.context.register(doc.context.flateStream(colours)),
      () => PDFHexString.of(Buffer.from(colours).toString('hex')),
    ]) {
      const before = await pageWith(doc => pictureOf(doc, indices, { ...OF_THREE, ColorSpace: [n('Indexed'), n('DeviceRGB'), 255, list(doc)] }));
      const { width, out } = await made(before, 'strong');
      expect(width).toBe(133);
      expect(out.length).toBeLessThan(before.length / 2);
      expect(await distance(before, out)).toBeLessThan(60);
    }
  });
});

describe('the colours of a picture', () => {
  it('stay a grey of the same kind', async () => {
    const grey = photo(SIZE, SIZE).filter((_, i) => i % 3 === 0);
    const before = await pageWith(doc => pictureOf(doc, grey, { ...OF_ONE, ColorSpace: [n('CalGray'), { WhitePoint: [0.95, 1, 1.09] }] }));
    const { says, filter, out } = await made(before);
    expect(filter).toBe('/DCTDecode');
    expect(String(says('ColorSpace'))).toContain('/CalGray');
    expect(await distance(before, out)).toBeLessThan(30);
  });

  it('stay four inks for a printer, with their profile', async () => {
    const colours = photo(SIZE, SIZE);
    const inks = Uint8Array.from({ length: SIZE * SIZE * 4 }, (_, i) => (i % 4 === 3 ? 20 : colours[(i >> 2) * 3 + (i % 4)]));
    const before = await pageWith(doc =>
      pictureOf(doc, inks, {
        ...OF_THREE,
        ColorSpace: [n('ICCBased'), doc.context.register(doc.context.stream('profile', { N: 4, Alternate: 'DeviceCMYK' }))],
      }),
    );
    const { says, filter, picture, width, out } = await made(before);
    expect(filter).toBe('/DCTDecode');
    expect(width).toBe(208);
    expect(String(says('ColorSpace'))).toContain('/ICCBased');
    // The frame of the JPEG says how many there are to a point.
    const frame = picture.contents.findIndex((byte, i, all) => byte === 0xff && all[i + 1] === 0xc0);
    expect(picture.contents[frame + 9]).toBe(4);
    expect(await distance(before, out)).toBeLessThan(40);
  });

  it('are let be when nobody here can tell what its numbers mean, or it is packed too finely', async () => {
    const lab = [n('Lab'), { WhitePoint: [0.95, 1, 1.09] }];
    for (const says of [
      { ColorSpace: lab },
      { ColorSpace: 'Unheard' },
      { ColorSpace: undefined },
      { ColorSpace: [n('ICCBased'), 3] },
      { BitsPerComponent: 1 },
      { ImageMask: true },
      { Filter: ['JPXDecode'] },
      { Width: 0 },
    ]) {
      const before = await pageWith(doc => pictureOf(doc, photo(SIZE, SIZE), { ...OF_THREE, ...says }));
      const { picture } = await made(before, 'strong');
      expect(isSame(picture.contents, pictureOn(await PDFDocument.load(before), 0, 'P').contents)).toBe(true);
    }
  });
});

describe('the rest of the file', () => {
  it('keeps its form, and what was typed into it', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 200]);
    const field = doc.getForm().createTextField('name');
    field.setText('Example');
    field.addToPage(page, { x: 10, y: 10, width: 100, height: 20 });
    const image = await doc.embedJpg(jpegOf(photo(SIZE, SIZE), SIZE, SIZE));
    page.drawImage(image, { x: 50, y: 50, width: 100, height: 100 });
    const out = await makeSmaller(await doc.save(), { smaller: 'strong' });
    const after = await PDFDocument.load(out);
    expect(after.getForm().getTextField('name').getText()).toBe('Example');
    expect((await drawnPage(out)).at(80, 80)).not.toBe('#ffffff');
  });

  it('is never larger than it was', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    const small = await doc.save();
    const notes: string[] = [];
    const out = await makeSmaller(small, { smaller: 'strong', tell: note => notes.push(note) });
    expect(out.length).toBeLessThanOrEqual(small.length);
    expect(notes).toEqual([`There was nothing in it to make smaller, so it is still ${small.length} bytes.`]);
  });

  it('is let be in a browser that keeps what was drawn to itself', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const before = await pageWith(doc => pictureOf(doc, photo(SIZE, SIZE), OF_THREE));
    keepDrawingsSecret();
    expect((await made(before)).width).toBe(SIZE);
  });
});

describe('the bar', () => {
  it('leaves room for the pictures, and never goes back', async () => {
    const seen: number[] = [];
    const options = withRoomFor({ smaller: 'medium', onProgress: (_message, done) => seen.push(done) });
    for (const done of [0, 0.4, 0.95]) options.onProgress?.('', done);
    await makeSmaller(await pageWith(doc => pictureOf(doc, photo(SIZE, SIZE), OF_THREE)), options);
    expect(seen).toEqual(seen.toSorted((a, b) => a - b));
    expect(seen[2]).toBeCloseTo(0.3);
    expect(seen.at(-1)).toBeLessThanOrEqual(1);
  });

  it('is as it was when nothing is to be made smaller', () => {
    const options = { onProgress: () => {} };
    expect(withRoomFor(options)).toBe(options);
    expect(withRoomFor({ smaller: 'light' })).toEqual({ smaller: 'light' });
  });

  it('stops the work when somebody no longer wants it', async () => {
    const bytes = await pageWith(doc => pictureOf(doc, photo(SIZE, SIZE), OF_THREE));
    const stop = () => {
      throw new Error('stopped');
    };
    await expect(makeSmaller(bytes, { smaller: 'light', onProgress: stop })).rejects.toThrow('stopped');
  });
});
