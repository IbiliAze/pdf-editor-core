////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFBool, PDFDict, PDFName, PDFNumber, PDFRawStream, type PDFDocument, type PDFObject } from 'pdf-lib';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Size } from '../../domain/smaller';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;

/** A picture that can be written again. */
export interface Picture extends Size {
  stream: PDFRawStream;
  /** How many numbers each of its points has: a grey, three colours or four inks. */
  components: 1 | 3 | 4;
  /** A JPEG already. */
  isJpeg: boolean;
  /** Its points name colours of a list. What they are is known only once they are looked up. */
  isIndexed: boolean;
  /** How opaque each of its points is. */
  mask?: PDFRawStream;
}

/** What gives points in black and white alone, or is too fine a way to pack for a browser to read. */
const LEFT_ALONE = new Set(['JPXDecode', 'JBIG2Decode', 'CCITTFaxDecode', 'Crypt'].map(name));
const BY_NAME = new Map<PDFObject, 1 | 3 | 4>([
  [name('DeviceGray'), 1],
  [name('CalGray'), 1],
  [name('DeviceRGB'), 3],
  [name('CalRGB'), 3],
  [name('DeviceCMYK'), 4],
]);

const filtersOf = (dict: PDFDict): PDFObject[] => {
  const filter = dict.lookup(name('Filter'));
  return filter instanceof PDFArray
    ? filter
        .asArray()
        .map((_, i) => filter.lookup(i))
        .filter(each => each !== undefined)
    : filter
      ? [filter]
      : [];
};

const numberOf = (dict: PDFDict, key: string): number => {
  const value = dict.lookup(name(key));
  return value instanceof PDFNumber ? value.asNumber() : 0;
};

/** How many numbers a colour has in this space. Nothing for one whose numbers cannot be taken for a grey, three colours or four inks. */
const componentsOf = (space: PDFObject | undefined): 1 | 3 | 4 | null => {
  if (!space) return null;
  const known = BY_NAME.get(space);
  if (known) return known;
  if (!(space instanceof PDFArray)) return null;
  const kind = space.lookup(0);
  if (kind === name('ICCBased')) {
    const profile = space.lookup(1);
    const n = profile instanceof PDFRawStream ? numberOf(profile.dict, 'N') : 0;
    return n === 1 || n === 3 || n === 4 ? n : null;
  }
  // One ink by itself is as good as a grey: what is written is how much of it there is.
  return kind === name('Separation') ? 1 : (kind && BY_NAME.get(kind)) || null;
};

/** What is known of a picture, or nothing for one that is let be. */
export const pictureIn = (doc: PDFDocument, object: PDFObject | undefined): Picture | null => {
  const stream = doc.context.lookup(object);
  if (!(stream instanceof PDFRawStream) || stream.dict.lookup(name('Subtype')) !== name('Image')) return null;
  const { dict } = stream;
  const filters = filtersOf(dict);
  const [width, height] = [numberOf(dict, 'Width'), numberOf(dict, 'Height')];
  const isStencil = dict.lookup(name('ImageMask')) === PDFBool.True || dict.has(name('Mask'));
  const isFine = numberOf(dict, 'BitsPerComponent') < 2;
  if (!width || !height || isStencil || isFine || filters.some(filter => LEFT_ALONE.has(filter as PDFName))) return null;

  const mask = dict.lookup(name('SMask'));
  // The colours of one with a matte are mixed with it, and would have to be taken apart first.
  if (mask && (!(mask instanceof PDFRawStream) || mask.dict.has(name('Matte')) || filtersOf(mask.dict).some(filter => LEFT_ALONE.has(filter as PDFName))))
    return null;

  const space = dict.lookup(name('ColorSpace'));
  const isIndexed = space instanceof PDFArray && space.lookup(0) === name('Indexed');
  const components = componentsOf(isIndexed ? space.lookup(1) : space);
  if (!components || (components === 4 && (isIndexed || mask))) return null;
  return { stream, width, height, components, isIndexed, isJpeg: filters.at(-1) === name('DCTDecode'), ...(mask instanceof PDFRawStream && { mask }) };
};

/** The colours that a picture's numbers stand for. Those of a list are of the space that the list is in. */
export const spaceOf = ({ stream, isIndexed }: Picture): PDFObject | undefined => {
  const key = name('ColorSpace');
  const space = stream.dict.lookup(key);
  return isIndexed && space instanceof PDFArray ? space.get(1) : stream.dict.get(key);
};
