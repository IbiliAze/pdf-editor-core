////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, type PDFPage } from 'pdf-lib';
import { expect } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { canvasOf, fileOf, openBytes, written } from './engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib, type EditorElement } from '../modules/document';
import { compareWith, openComparison } from '../modules/compare/application/compare';
import { comparison } from '../modules/compare/application/comparison';
import { describe, noteSaid, pageSaid } from '../modules/compare/domain/describe';
////////////////////////////////////////////////////////////////////////////////////////??

export type Lines = [text: string, x: number, y: number, size?: number][];

export const LEASE = [
  'The tenant pays the rent within 30 days of each quarter.',
  'The landlord shall not be liable for loss of trade.',
  'Either side may end this lease in writing.',
  'The garden is kept in order by the tenant alone.',
];
export const rows = (texts: readonly string[], x = 40, top = 250): Lines => texts.map((text, i) => [text, x, top - i * 18]);

/** A PDF with these lines on each page, and whatever `draw` adds. */
export const pdf = async (pages: readonly Lines[], draw?: (page: PDFPage, index: number, doc: PDFDocument) => unknown): Promise<Uint8Array> => {
  const doc = await written(pages.map(lines => ({ lines })));
  for (const [i, page] of doc.getPages().entries()) await draw?.(page, i, doc);
  return doc.save();
};

/** The pages of a PDF as they come out of a scanner: printed, on paper that is not quite white, with a grain, and pressed as a JPEG. */
export const scanOf = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const [from, to] = [await pdfjsLib.getDocument({ data: bytes.slice() }).promise, await PDFDocument.create()];
  for (let n = 1; n <= from.numPages; n += 1) {
    const page = await from.getPage(n);
    const viewport = page.getViewport({ scale: 200 / 72 });
    const canvas = canvasOf(Math.round(viewport.width), Math.round(viewport.height));
    const context = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
    context.fillStyle = '#f4f2ec';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport, background: 'rgba(0,0,0,0)' }).promise;
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < image.data.length; i += 1) if (i % 4 !== 3) image.data[i] += ((i * 7919) % 17) - 8;
    context.putImageData(image, 0, 0);
    const { width, height } = page.getViewport({ scale: 1 });
    to.addPage([width, height]).drawImage(await to.embedJpg(canvas.toBuffer('image/jpeg', 75)), { x: 0, y: 0, width, height });
  }
  await from.destroy();
  return to.save();
};

/** What is said of the open document, as the later one, against another. */
export const said = (): string[] => {
  const { changes, notes, pairs } = comparison.get();
  return [
    ...changes.map(change => `${pageSaid(pairs[change.row], 'a')}: ${describe(change, 'a')}`),
    ...notes.map(note => `${pageSaid(pairs[note.row], 'a')}: ${noteSaid(note, 'a')}`),
  ];
};
export const comparedWith = async (other: Uint8Array): Promise<string[]> => {
  openComparison();
  await compareWith(fileOf(other, 'earlier.pdf'));
  expect(comparison.get()).toMatchObject({ stage: 'done', fault: null });
  return said();
};
export const told = async (open: Uint8Array, other: Uint8Array): Promise<string[]> => {
  await openBytes(open);
  return comparedWith(other);
};
export const added = (...elements: object[]): void =>
  openDocument.set({ elements: elements.map((own, i) => ({ id: 900 + i, pageId: openDocument.get().pages[0].id, ...own }) as unknown as EditorElement) });
