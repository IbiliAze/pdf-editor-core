////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { installEngine, openWritten, readBack } from '../../../test/engine';
import { element, formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { linesByIdOf, openDocument, type DocDecorations, type EditorElement, type FontSpec } from '../../document';
import { buildPdf } from '../../export';
import { exportStateOf } from '../../export/application/exportState';
import { registry } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readPage } from './readPage';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Piece } from '../domain/piece';
////////////////////////////////////////////////////////////////////////////////////////??

const FONT: FontSpec = { family: 'Arimo', bold: false, italic: false };

beforeEach(() => {
  installEngine();
  editorWith();
});

const pageId = (): string => openDocument.get().pages[0].id;
const add = (...elements: EditorElement[]): void => openDocument.set({ elements });
const seen = (): Piece[] => {
  const state = exportStateOf();
  return readPage(state, state.pages[0], Object.values(linesByIdOf(openDocument.get().pageText)), 0, 1).pieces;
};

/** Where each row begins that has these words: as the editor tells it, and as it is in the file. Both from the top left. */
const placesOf = async (words: string): Promise<{ told: [number, number][]; drawn: [number, number][] }> => {
  const told = seen().filter(({ text }) => text.startsWith(words));
  const drawn = (await readBack(await buildPdf(exportStateOf()))).filter(({ text }) => text.startsWith(words));
  return { told: told.map(({ x, baseline }) => [x, baseline]), drawn: drawn.map(({ x, y }) => [x, 300 - y]) };
};

const near = ({ told, drawn }: Awaited<ReturnType<typeof placesOf>>, rows: number): void => {
  expect(told).toHaveLength(rows);
  // The file has a changed line twice: as it was, under the cover, and as it is now.
  expect(drawn.length).toBeGreaterThanOrEqual(rows);
  for (const [i, [x, y]] of told.entries()) {
    const [left, top] = drawn[drawn.length - rows + i];
    expect(Math.abs(x - left), `row ${i + 1}, across`).toBeLessThan(2);
    expect(Math.abs(y - top), `row ${i + 1}, down`).toBeLessThan(2);
  }
};

describe('words that were added are told where the file has them', () => {
  beforeEach(async () =>
    openWritten([
      {
        lines: [
          ['The first line of a paragraph that goes on', 40, 250],
          ['with a second line which is as long as it', 40, 236],
          ['and then it ends here.', 40, 222],
        ],
      },
    ]),
  );

  it.each(['left', 'center', 'right'] as const)('in a text box, to the %s', async align => {
    add(
      element({
        id: 1,
        type: 'text',
        pageId: pageId(),
        x: 40,
        y: 150,
        w: 120,
        size: 14,
        text: 'Word after word after word\nWord',
        color: '#000000',
        font: FONT,
        align,
      }),
    );
    near(await placesOf('Word'), 2);
  });

  it('in a line that was changed', async () => {
    const [line] = Object.values(linesByIdOf(openDocument.get().pageText));
    add(element({ id: 1, type: 'edit', pageId: pageId(), lineId: line.id, text: 'Changed', bg: '#ffffff', color: '#000000' }));
    near(await placesOf('Changed'), 1);
  });

  it('in a paragraph that was changed', async () => {
    const [block] = openDocument.get().pageText[pageId()].blocks;
    const text =
      'Again and with more words than it had before, so that it needs another row for them all.\nAgain, and once more with a row that is a good deal longer than one.';
    add(element({ id: 1, type: 'blockedit', pageId: pageId(), blockId: block.id, text, bg: '#ffffff', color: '#000000' }));
    near(await placesOf('Again'), 2);
    expect(
      seen()
        .map(({ text: words }) => words)
        .join(' '),
    ).not.toContain('paragraph');
  });

  it('in a header, a footer, a page number, a Bates number and a watermark', async () => {
    const band = { font: FONT, size: 10, color: '#000000', margin: 20, pages: 'all' };
    const decorations: DocDecorations = {
      header: { ...band, left: 'HeadL {filename}', center: 'HeadC', right: 'HeadR' },
      footer: { ...band, left: 'FootL', center: '', right: 'FootR' },
      pageNumbers: { ...band, template: 'Page {n}', position: 'bc', startAt: 4 },
      bates: { ...band, margin: 40, prefix: 'EX', digits: 4, first: 7, suffix: '', position: 'tr' },
      watermark: { text: 'DRAFT', font: FONT, size: 40, color: '#000000', opacity: 0.2, angle: 0, pages: 'all' },
    };
    openDocument.set({ decorations });
    for (const word of ['HeadL letter', 'HeadC', 'HeadR', 'FootL', 'FootR', 'Page 4', 'EX0007', 'DRAFT']) near(await placesOf(word), 1);
    openDocument.set({
      decorations: {
        header: { ...decorations.header!, pages: '2' },
        pageNumbers: { ...decorations.pageNumbers!, pages: '2' },
        bates: { ...decorations.bates!, pages: '2' },
        watermark: { ...decorations.watermark!, text: ' ' },
      },
    });
    expect(
      seen()
        .map(({ text }) => text)
        .join(' '),
    ).toBe('The first line of a paragraph that goes on with a second line which is as long as it and then it ends here.');
  });
});

it('tells a watermark at the angle it stands at', async () => {
  await openWritten([{ lines: [] }]);
  openDocument.set({ decorations: { watermark: { text: 'DRAFT', font: FONT, size: 40, color: '#000000', opacity: 0.2, angle: -45, pages: 'all' } } });
  expect(seen()).toMatchObject([{ text: 'DRAFT', angle: 315, size: 40 }]);
});

it('tells the answers of a form by what somebody reads, where their fields are', async () => {
  await openWritten([{ lines: [['Town', 40, 250]] }]);
  const own = (name: string, y: number, more: object) => formField({ pageId: pageId(), name, id: name + y, rect: { x: 100, y, w: 200, h: 16 }, ...more });
  openDocument.set({
    formFields: {
      [pageId()]: [
        own('town', 38, {
          type: 'select',
          options: [
            { value: 'ls', label: 'Leeds' },
            { value: 'yk', label: 'York' },
          ],
        }),
        own('many', 60, { type: 'select', options: [{ value: 'a', label: 'One' }] }),
        own('news', 80, { type: 'checkbox', exportValue: 'Yes' }),
        own('post', 100, { type: 'checkbox', exportValue: 'Yes' }),
        own('notes', 120, { multiline: true, rect: { x: 100, y: 120, w: 80, h: 60 } }),
        own('empty', 200, {}),
      ],
    },
    formValues: { town: 'ls', many: ['a', 'other'], news: true, notes: 'words that need two rows' },
  });
  const rows = seen().map(({ text, x, baseline }) => [text, Math.round(x), Math.round(baseline)]);
  // How many rows it takes is for the font to say.
  expect(rows.slice(0, 5).map(([text]) => text)).toEqual(['Town', 'Leeds', 'One, other', '[x]', '[ ]']);
  expect(
    rows
      .slice(5)
      .map(([text]) => text)
      .join(' '),
  ).toBe('words that need two rows');
  expect(rows.length).toBeGreaterThan(6);
  for (const [i, [top, bottom]] of (
    [
      [38, 54],
      [60, 76],
      [80, 96],
      [100, 116],
      [120, 140],
      [130, 160],
    ] as const
  ).entries()) {
    const baseline = Number(rows[i + 1][2]);
    expect(baseline).toBeGreaterThan(top);
    expect(baseline).toBeLessThanOrEqual(bottom);
  }
});

it('leaves no kind of element out by an oversight: these say nothing in a file of words', () => {
  editorWith();
  // A note is a remark on the page and no part of it, and a link has the words of the page. A kind that shows words has to
  // tell them. What is in a field is told with the answers of the form (`pageWords` of `forms`). A line under words or through
  // them is a mark, as a highlight is: the words stay on the page, and what is said about it is a remark.
  const silent = [...registry().kinds].filter(([, { words }]) => !words).map(([type]) => type);
  expect(silent.toSorted()).toEqual(['field', 'highlight', 'image', 'linemark', 'link', 'note', 'path', 'redact', 'shape', 'whiteout']);
  // Nor does one that covers the page get by without saying so.
  const open = [...registry().kinds].filter(([, { hides, redacts }]) => !hides && !redacts).map(([type]) => type);
  expect(open.toSorted()).toEqual(['field', 'highlight', 'linemark', 'link', 'note', 'path', 'stamp', 'text']);
});
