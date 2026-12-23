////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFName, PDFNull, PDFRef, type PDFRawStream } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { everything } from '../../../../test/pdfs';
import { pictureOf, pictureRef } from '../../../../test/pictures';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { pack, shareSame, sweep } from './tidy';
////////////////////////////////////////////////////////////////////////////////////////??

const picturesOf = ({ context }: PDFDocument): PDFRef[] =>
  context
    .enumerateIndirectObjects()
    .flatMap(([ref, object]) => ('contents' in object && (object as PDFRawStream).dict.get(PDFName.of('Subtype')) === PDFName.of('Image') ? [ref] : []));

/** A document whose pages each have a picture of their own as `P`. */
const withPictures = async (make: ((doc: PDFDocument) => PDFRef)[]): Promise<PDFDocument> => {
  const doc = await PDFDocument.create();
  for (const one of make) doc.addPage([100, 100]).node.setXObject(PDFName.of('P'), one(doc));
  return doc;
};
const nameOf = (doc: PDFDocument, page: number): string => pictureRef(doc, page, 'P').toString();

const grey = (doc: PDFDocument, first: number, more: Record<string, unknown> = {}): PDFRef =>
  pictureOf(
    doc,
    Uint8Array.from({ length: 64 }, (_, i) => (i ? i : first)),
    { Width: 8, Height: 8, ColorSpace: 'DeviceGray', ...more },
  );

it('goes through a list that is longer than a browser takes in one call', async () => {
  const doc = await withPictures([d => grey(d, 1)]);
  const last = doc.context.register(doc.context.obj({ Kept: true }));
  doc.catalog.set(PDFName.of('Long'), doc.context.obj([...Array<number>(200_000).fill(500), last]));
  doc.catalog.set(PDFName.of('Many'), doc.context.obj(Object.fromEntries(Array.from({ length: 200_000 }, (_, i) => [`K${i}`, i]))));
  const lost = grey(doc, 2);
  sweep(doc);
  expect(picturesOf(doc)).toHaveLength(1);
  expect(doc.context.lookup(last)).toBeDefined();
  expect(doc.context.lookup(lost)).toBeUndefined();
});

describe('what is there twice', () => {
  it('is kept once, and shown wherever it was', async () => {
    const doc = await withPictures([d => grey(d, 1), d => grey(d, 1), d => grey(d, 2)]);
    shareSame(doc);
    expect(picturesOf(doc)).toHaveLength(2);
    expect(nameOf(doc, 0)).toBe(nameOf(doc, 1));
    expect(nameOf(doc, 2)).not.toBe(nameOf(doc, 0));
  });

  it('is only the same when its mask is, even one that is there twice itself', async () => {
    const masked = (opacity: number) => (d: PDFDocument) => grey(d, 1, { SMask: grey(d, opacity) });
    const doc = await withPictures([masked(9), masked(9), masked(8)]);
    shareSame(doc);
    expect(picturesOf(doc)).toHaveLength(4);
    expect(nameOf(doc, 0)).toBe(nameOf(doc, 1));
    expect(nameOf(doc, 2)).not.toBe(nameOf(doc, 0));
  });

  it('is only the same when it is shown the same way', async () => {
    const doc = await withPictures([d => grey(d, 1), d => grey(d, 1, { Decode: [1, 0] })]);
    shareSame(doc);
    expect(picturesOf(doc)).toHaveLength(2);
  });

  it('is found in lists too, and what is drawn as one is let be: a box of a form may own its look', async () => {
    const doc = await PDFDocument.create();
    const look = () => doc.context.register(doc.context.stream('0 0 5 5 re f', { Subtype: 'Form' }));
    const part = () => doc.context.register(doc.context.stream('q Q'));
    const list = doc.context.obj([part(), [part()], look(), look()]);
    doc.catalog.set(PDFName.of('List'), list);
    shareSame(doc);
    const [first, second, ...looks] = list.asArray().map(String);
    expect(second).toBe(`[ ${first} ]`);
    expect(new Set(looks).size).toBe(2);
  });
});

describe('what nothing names any more', () => {
  it('is gone, and its number stays with nothing behind it', async () => {
    const doc = await withPictures([d => grey(d, 1)]);
    const lost = doc.context.register(doc.context.stream('LOST'));
    const kept = doc.context.register(doc.context.obj({ Deep: [{ Deeper: doc.context.register(doc.context.stream('KEPT')) }] }));
    doc.catalog.set(PDFName.of('Extra'), kept);
    doc.context.register(doc.context.stream('LAST'));
    sweep(doc);
    expect(doc.context.lookup(lost)).toBe(PDFNull);
    expect(doc.context.largestObjectNumber).toBe(kept.objectNumber);
    const bytes = await doc.save({ useObjectStreams: false });
    expect(everything(bytes)).toContain('KEPT');
    expect(everything(bytes)).not.toContain('LOST');
    expect(everything(bytes)).not.toContain('LAST');
  });
});

describe('what was written as it is', () => {
  it('is packed, unless that makes it larger or somebody looks for it as it is', async () => {
    const doc = await PDFDocument.create();
    const words = 'the same again and again '.repeat(20);
    const add = (contents: string, says = {}) => doc.context.register(doc.context.stream(contents, says));
    const [long, short, about, outside] = [add(words), add('q Q'), add(words, { Type: 'Metadata' }), add(words, { F: 'elsewhere' })];
    pack(doc);
    const isPacked = (ref: PDFRef) => (doc.context.lookup(ref) as PDFRawStream).dict.has(PDFName.of('Filter'));
    expect([long, short, about, outside].map(isPacked)).toEqual([true, false, false, false]);
    expect(everything(await doc.save({ useObjectStreams: false }))).toContain(words);
  });
});
