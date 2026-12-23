////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFName, PDFNull, PDFRawStream, PDFRef, PDFStream, type PDFContext, type PDFDocument, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;

/** Every object that something names, from the top of the file down. */
const reachable = (context: PDFContext): Set<string> => {
  const seen = new Set<string>();
  const { Root, Info, ID } = context.trailerInfo;
  const waiting: (PDFObject | undefined)[] = [Root, Info, ID];
  while (waiting.length) {
    const object = waiting.pop();
    if (object instanceof PDFRef) {
      if (seen.has(object.tag)) continue;
      seen.add(object.tag);
      waiting.push(context.lookup(object));
    } else if (object instanceof PDFStream) waiting.push(object.dict);
    // One by one, because a list may be longer than what a browser takes as the arguments of one call.
    else if (object instanceof PDFArray) for (const one of object.asArray()) waiting.push(one);
    else if (object instanceof PDFDict) for (const one of object.values()) waiting.push(one);
  }
  return seen;
};

/**
 * Takes out what nothing names any more, such as the pictures that were written again: pdf-lib writes every object it has.
 * Their numbers stay, with nothing behind them, because strict readers refuse a table with gaps.
 */
export const sweep = ({ context }: PDFDocument): void => {
  const seen = reachable(context);
  const present = new Set<number>();
  for (const [ref] of context.enumerateIndirectObjects()) {
    if (seen.has(ref.tag)) present.add(ref.objectNumber);
    else context.delete(ref);
  }
  context.largestObjectNumber = [...present].reduce((most, number) => Math.max(most, number), 0);
  for (let n = 1; n <= context.largestObjectNumber; n += 1) if (!present.has(n)) context.assign(PDFRef.of(n), PDFNull);
};

/** A number to know the same bytes by. Those that have it are still compared. */
const signOf = (bytes: Uint8Array): number => {
  let sign = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) sign = Math.imul(sign ^ bytes[i], 0x01000193);
  return sign;
};
const isSame = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, i) => byte === b[i]);

/** Puts `known` in the place of each name of something that is the same. */
const renamed = (context: PDFContext, known: ReadonlyMap<PDFRef, PDFRef>): void => {
  const inside = (object: PDFObject): void => {
    if (object instanceof PDFArray) {
      for (const [i, value] of object.asArray().entries()) {
        const other = value instanceof PDFRef ? known.get(value) : undefined;
        if (other) object.set(i, other);
        else inside(value);
      }
    } else if (object instanceof PDFDict) {
      for (const [key, value] of object.entries()) {
        const other = value instanceof PDFRef ? known.get(value) : undefined;
        if (other) object.set(key, other);
        else inside(value);
      }
    } else if (object instanceof PDFStream) inside(object.dict);
  };
  for (const [, object] of context.enumerateIndirectObjects()) inside(object);
};

/**
 * Keeps one of all pictures, fonts and profiles that are the same: a letterhead on every page, or a font that each of
 * several documents brought along. What is drawn as one is let be, because a form's box may own its look.
 */
export const shareSame = ({ context }: PDFDocument): void => {
  // A picture is the same only once its mask is, so what names something is looked at again after that.
  for (let isNew = true; isNew;) {
    const first = new Map<string, { ref: PDFRef; stream: PDFRawStream }[]>();
    const same = new Map<PDFRef, PDFRef>();
    for (const [ref, stream] of context.enumerateIndirectObjects()) {
      if (!(stream instanceof PDFRawStream) || stream.dict.lookup(name('Subtype')) === name('Form')) continue;
      const key = `${stream.contents.length} ${signOf(stream.contents)} ${stream.dict.toString()}`;
      const alike = first.get(key) ?? [];
      const known = alike.find(other => isSame(other.stream.contents, stream.contents));
      if (known) same.set(ref, known.ref);
      else first.set(key, [...alike, { ref, stream }]);
    }
    isNew = same.size > 0;
    if (!isNew) return;
    renamed(context, same);
    for (const ref of same.keys()) context.delete(ref);
  }
};

/** Packs what was written as it is. */
export const pack = ({ context }: PDFDocument): void => {
  for (const [ref, stream] of context.enumerateIndirectObjects()) {
    if (!(stream instanceof PDFRawStream) || stream.dict.has(name('Filter')) || stream.dict.has(name('F'))) continue;
    // What describes the document is left for programs that look for it without unpacking anything.
    if (stream.dict.lookup(name('Type')) === name('Metadata')) continue;
    const packed = context.flateStream(stream.contents).contents;
    if (packed.length >= stream.contents.length) continue;
    const dict = stream.dict.clone();
    dict.set(name('Filter'), name('FlateDecode'));
    dict.delete(name('DecodeParms'));
    context.assign(ref, PDFRawStream.of(dict, packed));
  }
};
