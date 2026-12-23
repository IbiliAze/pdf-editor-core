////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFHexString, PDFName, PDFRawStream, type PDFDocument, type PDFObject, type PDFRef } from 'pdf-lib';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { encodeJpeg } from '../../domain/jpeg';
import { filledIn, flatness, greyOf, paletteOf, predicted, rgbOf, type Pixels } from '../../domain/pixels';
import { sizeFor, type Level, type Size } from '../../domain/smaller';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import type { Drawer } from './draw';
import { pictureIn, spaceOf, type Picture } from './picture';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;

/** A picture as it may be written: its bytes, and what a reader has to know to unpack them. */
interface Written {
  bytes: Uint8Array;
  says: Record<string, PDFObject>;
}

/** What is as small as this is not worth the look. */
const SMALL = 3000;
/** What is not smaller by a tenth stays as it was: each time a JPEG is written again it loses a little. */
const WORTH_IT = 0.9;
/** More of one colour than this is a drawing, a screenshot or a page of text, whose edges a JPEG would smudge. */
const FLAT = 0.6;
/** Less is a photograph, which takes several times the room when each of its points is kept. */
const LIVELY = 0.3;
/** More points than this are more than the canvas of a phone can hold. */
const MOST_POINTS = 16_777_216;

const flate = (doc: PDFDocument, bytes: Uint8Array, says: Record<string, PDFObject>): Written => ({
  bytes: doc.context.flateStream(bytes).contents,
  says: { ...says, Filter: name('FlateDecode'), BitsPerComponent: doc.context.obj(8) },
});

/** Every point as it is, in the least room. */
const exactly = (doc: PDFDocument, pixels: Pixels, components: 1 | 3, space: PDFObject): Written => {
  const samples = components === 1 ? greyOf(pixels) : rgbOf(pixels);
  const parms = doc.context.obj({ Predictor: 15, Colors: components, BitsPerComponent: 8, Columns: pixels.width });
  const plain = flate(doc, predicted(samples, pixels, components), { ColorSpace: space, DecodeParms: parms });
  const palette = components === 3 ? paletteOf(pixels) : null;
  if (!palette) return plain;
  const list = PDFHexString.of([...palette.colours].map(byte => byte.toString(16).padStart(2, '0')).join(''));
  const indexed = flate(doc, palette.indices, { ColorSpace: doc.context.obj([name('Indexed'), space, palette.colours.length / 3 - 1, list]) });
  return indexed.bytes.length < plain.bytes.length ? indexed : plain;
};

const asJpeg = async (doc: PDFDocument, drawer: Drawer, pixels: Pixels, components: 1 | 3, space: PDFObject, quality: number): Promise<Written> => ({
  bytes: components === 1 ? encodeJpeg(greyOf(pixels), pixels, 1, quality) : await drawer.jpeg(pixels, quality),
  says: { ColorSpace: space, Filter: name('DCTDecode'), BitsPerComponent: doc.context.obj(8) },
});

const smallest = (all: readonly Written[]): Written => all.reduce((least, one) => (one.bytes.length < least.bytes.length ? one : least));

/** A picture with these bytes and otherwise all that it was, but for what only the old ones had. */
const rewritten = (stream: PDFRawStream, { width, height }: Size, { bytes, says }: Written): PDFRawStream => {
  const { context } = stream.dict;
  const dict = context.obj({});
  for (const [key, value] of stream.dict.entries()) if (!OF_THE_BYTES.has(key)) dict.set(key, value);
  dict.set(name('Width'), context.obj(width));
  dict.set(name('Height'), context.obj(height));
  for (const [key, value] of Object.entries(says)) dict.set(name(key), value);
  return PDFRawStream.of(dict, bytes);
};
const OF_THE_BYTES = new Set(
  ['Width', 'Height', 'BitsPerComponent', 'ColorSpace', 'Filter', 'DecodeParms', 'Decode', 'Length', 'SMask', 'Alternates', 'DL'].map(name),
);

/** Writes the pictures of a document again, each as small as the level lets it be, and puts it in the place of the old one if it is smaller. */
export class Recompressor {
  /** One mask may be that of several pictures. */
  private readonly masks = new Map<PDFRawStream, Map<string, PDFRef>>();

  constructor(
    private readonly doc: PDFDocument,
    private readonly drawer: Drawer,
    private readonly level: Level,
  ) {}

  /** Whether anything came of it. */
  async rewrite(ref: PDFRef, shown: Size): Promise<boolean> {
    const picture = pictureIn(this.doc, ref);
    if (!picture) return false;
    const was = picture.stream.contents.length + (picture.mask?.contents.length ?? 0);
    const size = sizeFor(picture, shown, this.level);
    const isScaled = size.width < picture.width;
    const isLeanJpeg = picture.isJpeg && !isScaled && (picture.stream.contents.length * 8) / (picture.width * picture.height) < this.level.bitsPerPoint;
    if (was < SMALL || size.width * size.height > MOST_POINTS || isLeanJpeg) return false;

    const written = await this.written(picture, size);
    const mask = picture.mask && (await this.maskFor(picture.mask, sizeFor(sizeIn(picture.mask.dict), shown, this.level)));
    if (written.bytes.length + (mask?.contents.length ?? 0) > was * WORTH_IT) return false;
    const stream = rewritten(picture.stream, size, written);
    if (mask) stream.dict.set(name('SMask'), this.registered(picture.mask!, mask));
    this.doc.context.assign(ref, stream);
    return true;
  }

  private async written(picture: Picture, size: Size): Promise<Written> {
    const space = spaceOf(picture)!;
    const { quality, isRough } = this.level;
    if (picture.components === 4) {
      const bytes = encodeJpeg(await this.drawer.inks(picture, size), size, 4, quality);
      return { bytes, says: { ColorSpace: space, Filter: name('DCTDecode'), BitsPerComponent: this.doc.context.obj(8) } };
    }
    const { components, mask, isJpeg } = picture;
    const points = await this.drawer.points(picture, size);
    const seen = mask ? filledIn(points) : points;
    const flat = isJpeg ? 0 : flatness(seen);
    const ways = [
      ...(flat < LIVELY ? [] : [exactly(this.doc, seen, components, space)]),
      ...(flat > FLAT && !isRough ? [] : [await asJpeg(this.doc, this.drawer, seen, components, space, quality)]),
    ];
    return smallest(ways);
  }

  /** A mask is kept to the point. What is half seen through at an edge would be seen through in blocks. */
  private async maskFor(mask: PDFRawStream, size: Size): Promise<PDFRawStream> {
    const written = exactly(this.doc, await this.drawer.opacity(mask, size), 1, name('DeviceGray'));
    const isBetter = written.bytes.length < mask.contents.length || size.width < sizeIn(mask.dict).width;
    return isBetter ? rewritten(mask, size, written) : mask;
  }

  private registered(from: PDFRawStream, mask: PDFRawStream): PDFRef {
    const bySize = this.masks.get(from) ?? new Map<string, PDFRef>();
    this.masks.set(from, bySize);
    const { width, height } = sizeIn(mask.dict);
    const ref = bySize.get(`${width} ${height}`) ?? this.doc.context.register(mask);
    bySize.set(`${width} ${height}`, ref);
    return ref;
  }
}

const sizeIn = (dict: PDFDict): Size => {
  const [width, height] = ['Width', 'Height'].map(key => Number(dict.lookup(name(key))?.toString()));
  return { width, height };
};
