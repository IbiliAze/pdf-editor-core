////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFName, type PDFDocument, type PDFPage } from 'pdf-lib';
import { beforeEach, describe, expect, it } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { added, comparedWith, LEASE, pdf, rows, type Lines } from '../../../test/comparedFiles';
import { freshEditor } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib, type PDFDocumentProxy, type Rect } from '../../document';
import { unionRect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readFilePage, readRedactedPage } from './readPages';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Word } from '../domain/word';
////////////////////////////////////////////////////////////////////////////////////////??

/** Writes these lines in a font that says of every letter that it is this one, or of a few letters that they are others: of its spaces that they are nothing. */
const inFont =
  (letter: string | null, lines: Lines, others: Record<string, string> = { ' ': '0000' }) =>
  (page: PDFPage, doc: PDFDocument): void => {
    const { context } = doc;
    const codes = Object.entries(others).map(([own, other]) => `<${own.charCodeAt(0).toString(16)}> <${other}>`);
    const asOthers = `1 beginbfrange <20> <7E> <0020> endbfrange ${codes.length} beginbfchar ${codes.join(' ')} endbfchar`;
    const map = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Own def /CMapType 2 def
1 begincodespacerange <00> <FF> endcodespacerange
${letter ? `1 beginbfrange <21> <7E> [${`<${letter}> `.repeat(94)}] endbfrange` : asOthers}
endcmap end end`;
    const ToUnicode = context.register(context.flateStream(map));
    const { Resources } = page.node.normalizedEntries();
    const fonts = (Resources.lookup(PDFName.of('Font')) as PDFDict | undefined) ?? context.obj({});
    fonts.set(PDFName.of('Own'), context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding', ToUnicode }));
    Resources.set(PDFName.of('Font'), fonts);
    const steps = lines.map(([text, x, y]) => `BT /Own 12 Tf ${x} ${y} Td (${text}) Tj ET`).join('\n');
    page.node.addContentStream(context.register(context.flateStream(steps)));
  };
/** A redaction over one row, counted from the bottom as in the file. */
const over = (page: number, y: number): object => {
  const { id, height } = openDocument.get().pages[page];
  return { type: 'redact', pageId: id, x: 36, y: height - y - 12, w: 330, h: 16 };
};

/** A file of one page with these lines, in a font that says that a few letters are others. */
const fileIn = async (lines: Lines, others?: Record<string, string>): Promise<PDFDocumentProxy> =>
  pdfjsLib.getDocument({ data: await pdf([[]], (page, _, own) => inFont(null, lines, others)(page, own)) }).promise;

beforeEach(() => {
  installEngine();
  freshEditor();
});

describe('a document with something redacted in it', () => {
  it('is compared also when another page has a letter that its font calls nothing', async () => {
    const written = (sum: string) =>
      pdf([rows(LEASE), rows([`Marker Person pays ${sum}.`, ...LEASE.toReversed()])], (page, i, doc) => i || inFont('0000', [['A', 40, 60]])(page, doc));
    await openBytes(await written('98,417'));
    added(over(1, 250));
    expect(await comparedWith(await written('12'))).toEqual(['Page 2: This place is redacted in the open PDF and was not compared']);
  });

  it('is not quoted from another page when much of its own cannot be made out', async () => {
    const strange: Lines = ['none of these words', 'can be made out by', 'whoever reads them'].map((text, i) => [text, 40, 200 - 18 * i]);
    const written = (last: string) =>
      pdf([[['Marker Person', 40, 250]], rows([...LEASE, last])], (page, i, doc) => {
        if (i) return;
        inFont('E000', strange)(page, doc);
        page.drawRectangle({ x: 40, y: 40, width: 200, height: 60 });
      });
    await openBytes(await written('The end.'));
    added(over(0, 250));
    const said = (await comparedWith(await written('Marker Person has the keys.'))).join('\n');
    expect(said).toContain('its font does not say which letters it has');
    expect(said).toContain('has the keys');
    expect(said).not.toMatch(/Marker|Person/);
  });

  it('is not quoted when two places are redacted on a page of which much cannot be made out', async () => {
    const strange: Lines = ['none of these words', 'can be made out by', 'whoever reads them'].map((text, i) => [text, 40, 200 - 18 * i]);
    const common = rows([...LEASE, 'The old house has a mill by the river.']);
    const written = (more: Lines) =>
      pdf(
        [
          [
            ['the old mill', 40, 250],
            ['by the river', 40, 60],
          ],
          [...common, ...more],
        ],
        (page, i, doc) => {
          if (!i) inFont('E000', strange)(page, doc);
        },
      );
    await openBytes(await written([]));
    added(over(0, 250), over(0, 60));
    const said = (await comparedWith(await written([['Now the old mill is sold.', 40, 20]]))).join('\n');
    expect(said).toContain('Page 2: “[redacted]');
    expect(said).not.toContain('old mill');
  });

  it('is not said to have a drawing on a page that its text runs on to, where the words themselves are', async () => {
    const [first, ...rest] = LEASE;
    const secret = 'Marker Person of Hidden Street has the keys.';
    await openBytes(await pdf([rows([first, ...rest, secret, 'The lease ends in the month of May.'])]));
    added(over(0, 250 - 4 * 18));
    const said = await comparedWith(await pdf([rows([first, ...rest]), rows([secret, 'The lease ends in the month of May.'])]));
    expect(said.join('\n')).not.toMatch(/Marker|Person|Hidden|drawn on it/);
  });
});

it('reads the words of a page whose font calls its spaces nothing', async () => {
  const lines = rows(['The rent is 1,200 in all.', 'It is paid within 30 days.']);
  const doc = await fileIn(lines);
  const { words, isGarbled } = await readFilePage(doc, 0);
  expect(isGarbled).toBe(false);
  expect(words.map(({ text }) => text)).toEqual('The rent is 1,200 in all . It is paid within 30 days .'.split(' '));
  await doc.destroy();
});

it('does not take letters for spaces because their font calls them nothing', async () => {
  const lines = rows(['The rent is 1,200 in all.', 'It is paid within 30 days.']);
  const doc = await fileIn(lines, { e: '0000', r: '0000', a: '0000', i: '0000' });
  const { words, isGarbled } = await readFilePage(doc, 0);
  expect(isGarbled).toBe(true);
  expect(words.map(({ key }) => key.length)).toEqual([...'The rent is 1,200 in all . It is paid within 30 days .'.split(' ').map(word => word.length)]);
  await doc.destroy();
});

describe('a page that is read without its redactions', () => {
  /** What is read of these lines when `areas` of them are redacted. */
  const readUnder = async (lines: Lines, others: Record<string, string>, areasOf: (words: readonly Word[]) => Rect[]): Promise<Word[]> => {
    const [bare, over] = [await fileIn(lines, others), await fileIn([], {})];
    const { words } = await readRedactedPage(over, bare, 0, areasOf((await readFilePage(bare, 0)).words));
    await Promise.all([bare.destroy(), over.destroy()]);
    return words;
  };
  const under = ({ boxes: [{ x, y, w, h }] }: Word): Rect => ({ x: x - 1, y, w: w + 2, h });

  it('has something in its place for a picture that is redacted, also where its font has a space that is nothing', async () => {
    const words = await readUnder([['Marker Person       has the keys', 40, 150]], { ' ': '0000' }, ([first, last]) => {
      const { x, y, w, h } = under(last);
      return [unionRect([under(first), under(last)]) as Rect, { x: x + w + 6, y, w: 6, h }];
    });
    expect(words.map(({ text, hidden }) => (hidden ? 'hidden' : text))).toEqual(['hidden', 'hidden', '[redacted]', 'has', 'the', 'keys']);
  });

  it.each([
    ['a soft hyphen', '00AD'],
    ['a hyphen', '002D'],
  ])('hides %s that parts a hidden word along with it', async (_, code) => {
    const lines: Lines = [
      ['The rent is paid to Mar~', 40, 200],
      ['ker on the first day.', 40, 182],
    ];
    const words = await readUnder(lines, { '~': code }, all => {
      const at = all.findIndex(({ text }) => text === 'Mar');
      return [all[at].boxes[0], all[at + 2].boxes[0]];
    });
    expect(words.map(({ text, hidden }) => (hidden ? 'hidden' : text))).toEqual([...'The rent is paid to hidden hidden hidden on the first day .'.split(' ')]);
  });
});
