////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { installEngine, openBytes, openWritten } from '../../../test/engine';
import { madeElsewhere } from '../../../test/files';
import { element, formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type EditorElement, type Line } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import type { ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { writeTables } from './writeTables';
import { writeMarkdown, writePlainText } from './writeWords';
////////////////////////////////////////////////////////////////////////////////////////??

const WRITERS = { text: writePlainText, markdown: writeMarkdown, csv: writeTables };

beforeEach(() => {
  installEngine();
  editorWith();
});

const read = async (kind: keyof typeof WRITERS, options: ExportOptions = {}): Promise<string> => {
  const { bytes } = await WRITERS[kind](exportStateOf(), options);
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes as Uint8Array);
};
const add = (...elements: EditorElement[]): void => openDocument.set({ elements });
const pageId = (n = 1): string => openDocument.get().pages[n - 1].id;
const lineWith = (word: string): Line => {
  const line = Object.values(openDocument.get().pageText)
    .flatMap(({ lines }) => lines)
    .find(({ text }) => text.includes(word));
  if (!line) throw new Error(`No line says ${word}`);
  return line;
};
const over = ({ x, top, width, height }: Line, from = 0, to = 1) => ({ x: x + width * from, y: top, w: width * (to - from), h: height });

describe('a page that another program made', () => {
  it('is its words, a paragraph to a row', async () => {
    await openBytes(await madeElsewhere('letter-chrome'));
    const text = await read('text');
    expect(text.split('\n').slice(0, 8)).toEqual([
      'A. Example   B. Specimen',
      '1 Sample Street   2 Other Road',
      'London   Leeds',
      '',
      '3 May 2026',
      '',
      'Dear neighbour,',
      '',
    ]);
    expect(text).toContain('cut twice a year.\n\nWe could share the cost of that. The man who does it asks');
    // One column after the other, and what is under both comes last.
    const at = ['Thank you', 'before the first frost.', 'There is also', 'a cup of tea.', 'Yours sincerely,'].map(words => text.indexOf(words));
    expect(at).toEqual(at.toSorted((a, b) => a - b));
    expect(at).not.toContain(-1);
  });

  it('has its headings, lists and tables marked in Markdown', async () => {
    await openBytes(await madeElsewhere('table-chrome'));
    expect(await read('markdown')).toBe(`# The harbour in a year

The harbour was dredged in the spring, and the two older cranes were taken down. What follows says what was done, what it cost and what is left for the coming year, in that order.

- Dredged the channel
- Replaced the lamps on the quay, which had been failing since the storm of the winter before last and could not be repaired
    - North side
    - South side

## What it cost

| Item | Contractor | Budget | Spent |
| --- | --- | ---: | ---: |
| Dredging | North Sea Works | 120,000 | 118,450 |
| Lamps and the cables that lead to them, with the digging | Bright & Sons | 14,000 | 15,210 |
| Paint, "sea grey" | Own crew | 900 | -655 |

## Staff

| Name | Role | Since |
| --- | --- | ---: |
| A. Example | Harbour master | 2011 |
| B. Sample | Crane driver | 2019 |
| C. Specimen | Clerk | 2022 |
`);
  });

  it('is as it is seen, with what was changed and added', async () => {
    await openWritten(
      [
        {
          lines: [
            ['Dear Mr Example,', 40, 250],
            ['The meeting is on Monday.', 40, 200],
          ],
        },
      ],
      'letter.pdf',
    );
    const line = lineWith('Monday');
    add(
      element({ id: 1, type: 'edit', pageId: pageId(), lineId: line.id, text: 'The meeting is on Friday.', color: '#000000', background: '#ffffff' }),
      element({ id: 2, type: 'text', pageId: pageId(), x: 40, y: 200, w: 200, size: 12, text: 'Bring the plans.', color: '#000000', font: line.font }),
    );
    openDocument.set({
      decorations: {
        pageNumbers: { template: 'Page {n} of {N}', position: 'bc', margin: 20, size: 10, color: '#000000', font: line.font, startAt: 1 },
      } as never,
    });
    expect(await read('text')).toBe('Dear Mr Example,\n\nThe meeting is on Friday.\n\nBring the plans.\n\nPage 1 of 1\n');
  });

  it('is said to have no words when it is a picture', async () => {
    openDocument.set({ pages: blankPages(1) });
    for (const kind of ['text', 'markdown', 'csv'] as const) await expect(read(kind)).rejects.toThrow('no words in these pages');
  });

  it('is only what was asked for', async () => {
    await openWritten([{ lines: [['The first page', 40, 200]] }, { lines: [['The second page', 40, 200]] }]);
    const heard: string[] = [];
    expect(await read('text', { pageIds: [pageId(2)], onProgress: message => heard.push(message) })).toBe('The second page\n');
    expect(heard).toEqual(['Reading page 1 of 1…']);
  });
});

/** A small table with a word in it that nobody may read, in the middle of its row. No other word has any of its letters. */
const WITH_QXZVKJ = [
  {
    lines: [
      ['Name', 40, 250],
      ['Code', 160, 250],
      ['Paid', 300, 250],
      ['Alder', 40, 230],
      ['QXZVKJ', 160, 230],
      ['12.50', 300, 230],
      ['Birch', 40, 210],
      ['Open', 160, 210],
      ['14.00', 300, 210],
      ['Cedar', 40, 190],
      ['Shut', 160, 190],
      ['9.75', 300, 190],
      ['Elder', 40, 170],
      ['Open', 160, 170],
      ['3.20', 300, 170],
    ] as [string, number, number][],
  },
];

describe.each(['text', 'markdown', 'csv'] as const)('what cannot be seen is not in the file: %s', kind => {
  beforeEach(async () => openWritten(WITH_QXZVKJ));

  it('has the word as long as nothing covers it', async () => {
    expect(await read(kind)).toContain('QXZVKJ');
  });

  it.each([
    ['a redaction', 'redact', {}],
    ['a white-out', 'whiteout', { color: '#ffffff' }],
    ['a filled shape', 'shape', { shape: 'rect', fill: '#000000', stroke: '#000000', strokeWidth: 1, opacity: 1 }],
  ])('has nothing of what is under %s, and all that is beside it', async (_, type, more) => {
    add(element({ id: 1, type, pageId: pageId(), ...over(lineWith('QXZVKJ')), ...more }));
    const said = await read(kind);
    expect(said).not.toMatch(/[QXZVKJ]/);
    for (const word of ['Alder', '12.50', 'Code', 'Open']) expect(said).toContain(word);
  });

  it('has nothing of what is under a round shape that is hardly higher than the words', async () => {
    const { x, y, w, h } = over(lineWith('QXZVKJ'));
    const round = { x: x - w / 2, y: y + h / 2 - 6.5, w: w * 2, h: 13, shape: 'ellipse', fill: '#000000', color: '#000000', strokeWidth: 1, opacity: 1 };
    add(element({ id: 1, type: 'shape', pageId: pageId(), ...round }));
    expect(await read(kind)).not.toMatch(/[QXZVKJ]/);
  });

  it('has nothing of what stood there before a change', async () => {
    add(element({ id: 1, type: 'edit', pageId: pageId(), lineId: lineWith('QXZVKJ').id, text: 'Public', color: '#000000', background: '#ffffff' }));
    const said = await read(kind);
    expect(said).not.toContain('QXZVKJ');
    expect(said).toContain('Public');
  });

  it('has nothing of what was cropped away', async () => {
    const [page] = openDocument.get().pages;
    openDocument.set({ pages: [{ ...page, crop: { x: 0, y: 75, w: 400, h: 225 } }] });
    const said = await read(kind);
    expect(said).not.toContain('QXZVKJ');
    expect(said).toContain('Birch');
  });

  it('has no letter of an added text that lies partly under a redaction, and says so', async () => {
    const { font } = lineWith('QXZVKJ');
    const tell = vi.fn();
    add(
      element({ id: 1, type: 'text', pageId: pageId(), x: 40, y: 140, w: 300, size: 12, text: 'HIDDEN words', color: '#000000', font }),
      element({ id: 2, type: 'redact', pageId: pageId(), x: 30, y: 135, w: 40, h: 25 }),
    );
    const said = await read(kind, { tell });
    expect(said).not.toMatch(/HIDDEN|DEN|words/);
    expect(tell).toHaveBeenCalledWith('Text that you added or changed and that lies partly under a redaction was left out whole.');
  });

  it('has nothing of an answer that is under a redaction', async () => {
    const id = pageId();
    openDocument.set({
      formFields: { [id]: [formField({ pageId: id, name: 'who', rect: { x: 40, y: 150, w: 120, h: 18 } })] },
      formValues: { who: 'ANSWERED' },
    });
    if (kind !== 'csv') expect(await read(kind)).toContain('ANSWERED');
    add(element({ id: 1, type: 'redact', pageId: id, x: 60, y: 145, w: 10, h: 30 }));
    expect(await read(kind)).not.toMatch(/ANS|ERED/);
  });
});

it('has the words that stand over a redaction, because they are drawn on it', async () => {
  await openWritten(WITH_QXZVKJ);
  const line = lineWith('QXZVKJ');
  add(
    element({ id: 1, type: 'redact', pageId: pageId(), ...over(line) }),
    element({ id: 2, type: 'text', pageId: pageId(), x: line.x, y: line.top, w: 120, size: 10, text: 'Removed', color: '#ffffff', font: line.font }),
  );
  const said = await read('text');
  expect(said).toContain('Removed');
  expect(said).not.toContain('QXZVKJ');
});

it('has the letters of a word that are beside a redaction, and none that it touches', async () => {
  await openWritten([{ lines: [['ABCDEFGHIJ', 40, 200, 20]] }]);
  const [span] = lineWith('ABC').spans;
  const [[left], [, right]] = [span.edges?.[3] ?? [0, 0], span.edges?.[5] ?? [0, 0]];
  add(element({ id: 1, type: 'redact', pageId: pageId(), x: left + 0.5, y: 70, w: right - left - 1, h: 40 }));
  expect(await read('text')).toMatch(/^ABC +GHIJ\n$/);
});
