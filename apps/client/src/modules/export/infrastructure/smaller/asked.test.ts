////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, StandardFonts } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../../test/editor';
import { installEngine, openBytes, readBack } from '../../../../test/engine';
import { contains, element } from '../../../../test/pdfs';
import { jpegOf, photo } from '../../../../test/pictures';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib } from '../../../document';
import type { ExportOptions } from '../../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { exportStateOf } from '../../application/exportState';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from '../buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

const WORD = 'QXZVKJ';

/** Two pages with a photograph and a word on each. */
const open = async (): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  // This font is written letter by letter, so that a word that is still in the file is found there.
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const word of [WORD, `${WORD} too`]) doc.addPage([400, 300]).drawText(word, { x: 40, y: 250, size: 12, font });
  const image = await doc.embedJpg(jpegOf(photo(600, 600), 600, 600));
  for (const page of doc.getPages()) page.drawImage(image, { x: 40, y: 40, width: 150, height: 150 });
  const bytes = await doc.save();
  await openBytes(bytes);
  return bytes;
};
const write = async (options: ExportOptions = {}) => {
  const notes: string[] = [];
  return { bytes: await buildPdf(exportStateOf(), { smaller: 'medium', tell: note => notes.push(note), ...options }), notes };
};

beforeEach(() => {
  installEngine();
  editorWith();
});

it('makes the file that was asked for smaller, and says so', async () => {
  const before = await open();
  const { bytes, notes } = await write();
  expect(bytes.length).toBeLessThan(before.length / 2);
  expect(notes).toEqual([expect.stringMatching(/^It is \d+ KB now, and was \d+ KB\.$/)]);
  expect(contains(bytes, WORD)).toBe(true);
  expect((await readBack(bytes)).map(({ page, text }) => [page, text])).toEqual([
    [1, WORD],
    [2, `${WORD} too`],
  ]);
});

it('has nothing in it of what was redacted', async () => {
  await open();
  const { pages } = openDocument.get();
  openDocument.set({ elements: [element({ type: 'redact', pageId: pages[0].id, x: 30, y: 30, w: 200, h: 40 })] });
  const { bytes } = await write({ pageIds: [pages[0].id] });
  expect(contains(bytes, WORD)).toBe(false);
  expect(await readBack(bytes)).toEqual([]);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
});

it('is locked after that, and opens with its password', async () => {
  const before = await open();
  const { bytes } = await write({ password: { userPassword: 'example' } });
  expect(bytes.length).toBeLessThan(before.length / 2);
  await expect(pdfjsLib.getDocument({ data: bytes.slice() }).promise).rejects.toThrow(/password/i);
  const opened = await pdfjsLib.getDocument({ data: bytes.slice(), password: 'example' }).promise;
  expect(opened.numPages).toBe(2);
  await opened.destroy();
});
