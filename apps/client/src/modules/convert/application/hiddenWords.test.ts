////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
import { layered } from '../../../test/layers';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { findInLines } from '../../search/application/find';
import { findingsOn } from '../../search/application/findKinds';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { writeTables } from './writeTables';
import { writeMarkdown, writePlainText } from './writeWords';
////////////////////////////////////////////////////////////////////////////////////////??

// A layer that is off is seen by nobody, so its words are in no file of words. They are in the PDF all the same.

const HIDDEN = 'jane@example.com';
/** Lines with words on both sides of some that are on the layer that is off, and a page with a table where one cell is. */
const more = (doc: PDFDocument): void => {
  const [page, table] = doc.getPages();
  const [font] = page.node.normalizedEntries().Font.keys();
  const line = (content: string, y: number, x = 20): string => `BT ${font} 12 Tf ${x} ${y} Td ${content} ET`;
  const add = (to: typeof page, lines: string[]): void => to.node.addContentStream(doc.context.register(doc.context.stream(lines.join('\n'))));
  add(page, [
    line('(before ) Tj /OC /Off BDC (between ) Tj EMC (after) Tj', 160),
    line('/OC /On BDC (shown) Tj EMC', 140),
    line('/OC /Off BDC /Span <</ActualText (x)>> BDC (nested) Tj EMC EMC (outside) Tj', 60),
  ]);
  const cells = ['Item', 'Price', 'Paid', 'Chair', '12', 'yes', 'Table', '/OC /Off BDC (COST) Tj EMC', 'no', 'Lamp', '7', 'yes'];
  add(
    table,
    cells.map((cell, i) => line(cell.startsWith('/OC') ? cell : `(${cell}) Tj`, 230 - Math.floor(i / 3) * 16, 40 + (i % 3) * 110)),
  );
};

beforeEach(async () => {
  installEngine();
  freshEditor();
  await openBytes(await layered({ words: HIDDEN, change: more }));
});

const said = async (write: typeof writePlainText, page: number): Promise<string> => {
  const { bytes } = await write(exportStateOf(), { pageIds: [openDocument.get().pages[page].id] });
  return new TextDecoder().decode(bytes as Uint8Array);
};

it.each(Object.entries({ text: writePlainText, markdown: writeMarkdown }))('has none of its words in a file of them: %s', async (_, write) => {
  const words = await said(write, 0);
  for (const word of [HIDDEN, 'between', 'nested']) expect(words, word).not.toContain(word);
  for (const word of ['Page 1', 'before', 'after', 'shown', 'outside']) expect(words, word).toContain(word);
});

it('leaves its cell of a table empty', async () => {
  const words = await said(writeTables, 1);
  expect(words).toContain('Chair,12,yes');
  expect(words).toContain('Table,,no');
  for (const word of ['COST', HIDDEN]) expect(words, word).not.toContain(word);
});

it('is found all the same, to be removed', () => {
  const [{ id }] = openDocument.get().pages;
  const text = openDocument.get().pageText[id];
  expect(findInLines(text.lines, HIDDEN)).toHaveLength(1);
  expect(findingsOn({ pageId: id, text }, {}, { words: [], wholeWord: false }).map(({ words }) => words)).toEqual([HIDDEN]);
});
