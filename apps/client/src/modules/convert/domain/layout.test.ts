//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Block } from './blocks';
import { layOut } from './layout';
import type { Piece } from './piece';
import { NO_RULES, type Rules } from './rules';
import { markdown, plainText } from './write';
////////////////////////////////////////////////////////////////////////////////////////??

type Row = [text: string, x: number, baseline: number, more?: Partial<Piece>];

/** Words of half their size a letter, as a page has them. */
const written = (rows: readonly Row[]): Piece[] =>
  rows.flatMap(([text, x, baseline, more = {}]) => {
    const size = more.size ?? 10;
    let at = x;
    return text.split(/ (?!\])/).map((word, i): Piece => {
      const piece = { text: word, x: at, width: word.length * size * 0.5, baseline, size, bold: false, angle: 0, spaced: i > 0, ...more };
      at += piece.width + size * 0.3;
      return piece;
    });
  });

const pages = (...all: (readonly Row[])[]) => layOut(all.map(rows => ({ pieces: written(rows), rules: NO_RULES })));
const said = (...all: (readonly Row[])[]): string => plainText(pages(...all).pages);
const marked = (rows: readonly Row[], rules: Rules = NO_RULES): string => {
  const { pages: read, usual } = layOut([{ pieces: written(rows), rules }]);
  return markdown(read, usual);
};
const kinds = (blocks: readonly Block[]): string[] => blocks.map(({ kind }) => kind);

/** A paragraph of so many rows, each nearly as wide as the last. */
const prose = (x: number, from: number, rows: string[], pitch = 12): Row[] => rows.map((text, i) => [text, x, from + i * pitch]);
const LEFT = [
  'the first column begins with this row',
  'and goes on with another one as long',
  'and with a third that is like the two',
  'and it ends here with a last long row',
];
const RIGHT = [
  'while the second has rows of its own',
  'that have nothing to do with those of',
  'the first and are read after all of it',
  'which is how anybody would read them',
];

describe('paragraphs', () => {
  it('go on until there is a space, an indent, or a row that begins again though there was room', () => {
    expect(
      said([
        ...prose(40, 100, ['this is a paragraph of three rows that', 'goes on over the end of each of them', 'until here.']),
        ['After a space comes the next one, again', 40, 140],
        ['with two rows.', 40, 152],
        ['An indent begins another, as in a book,', 52, 164],
        ['and it goes on at the edge.', 40, 176],
        ['Short', 40, 200],
        ['rows', 40, 212],
      ]),
    ).toBe(
      [
        'this is a paragraph of three rows that goes on over the end of each of them until here.',
        'After a space comes the next one, again with two rows.',
        'An indent begins another, as in a book, and it goes on at the edge.',
        'Short\nrows\n',
      ].join('\n\n'),
    );
  });

  it('are one when their rows are in the middle, or end at one edge', () => {
    expect(
      said([
        ['A title in the middle', 100, 100],
        ['of two rows', 126.5, 112],
        ['something as wide as the page is in all, and then some', 40, 140],
      ]),
    ).toMatch(/^A title in the middle\nof two rows\n\n/);
  });

  it('have the parts of a word put together again, and keep the hyphen of one that has it elsewhere', () => {
    const rows = ['the harbour had no interna-', 'tional trade and a well-', 'known crane of a well-known', 'maker that is not yet paid'];
    expect(said(prose(40, 100, rows))).toBe('the harbour had no international trade and a well-known crane of a well-known maker that is not yet paid\n');
  });

  it('go on over the end of a page in the middle of a sentence, and not after one', () => {
    expect(said([['the sentence goes on', 40, 280]], [['over the page.', 40, 40]], [['A new one', 40, 40]])).toBe(
      'the sentence goes on over the page.\n\nA new one\n',
    );
  });

  it('go on past what stands at the foot of every page, and past a watermark', () => {
    const foot = (words: string): Row => [words, 200, 380];
    const [begins, ends, stamp]: Row[] = [
      ['The meeting was attended by', 40, 280],
      ['people from the council.', 40, 40],
      ['DRAFT', 200, 90, { size: 60, angle: 315 }],
    ];
    expect(said([begins, foot('12')], [ends, foot('13')])).toBe('The meeting was attended by people from the council.\n\n12\n\n13\n');
    expect(said([begins, foot('Page 1 of 2'), stamp], [ends])).toBe('The meeting was attended by people from the council.\n\nPage 1 of 2\n\nDRAFT\n');
    expect(said([begins, foot('Harbour report 2026')], [ends, foot('Harbour report 2026')])).toContain('attended by people from the council.');
    // A page that is only its number has nothing that could go on.
    expect(said([foot('12')], [ends])).toBe('12\n\npeople from the council.\n');
  });

  it('come after each other by the order they are read in, a watermark last', () => {
    const { pages: read } = pages([
      ['The words of the page', 40, 100],
      ['DRAFT', 200, 90, { size: 60, angle: 315 }],
    ]);
    expect(read[0]).toMatchObject([{ text: 'The words of the page' }, { text: 'DRAFT', aside: true }]);
    expect(
      marked([
        ['The words of the page', 40, 100],
        ['DRAFT', 200, 90, { size: 60, angle: 315 }],
      ]),
    ).toBe('The words of the page\n\nDRAFT\n');
  });

  it('of a language that is written from the right are told in its order', () => {
    expect(
      said([
        ['שלום', 100, 100],
        ['עולם', 75, 100],
      ]),
    ).toBe('שלום עולם\n');
    expect(
      said([
        ['שלום', 100, 100],
        ['עולם', 20, 100],
      ]),
    ).toBe('שלום   עולם\n');
  });
});

describe('what stands side by side', () => {
  it('is read one column after the other when it is text, with what is over and under them', () => {
    const rows: Row[] = [
      ['One heading stands over both of these columns, all the way across', 40, 80],
      ...prose(40, 110, LEFT),
      ...prose(300, 116, RIGHT),
      ['Under both', 40, 190],
    ];
    expect(said(rows)).toBe(`One heading stands over both of these columns, all the way across\n\n${LEFT.join(' ')}\n\n${RIGHT.join(' ')}\n\nUnder both\n`);
  });

  it('is read so too when both columns have their rows at the same height', () => {
    expect(said([...prose(40, 110, LEFT), ...prose(300, 110, RIGHT)])).toBe(`${LEFT.join(' ')}\n\n${RIGHT.join(' ')}\n`);
  });

  it('is read so when the rows of a narrow column have nothing to do with those of the other', () => {
    const narrow = prose(40, 103, ['Rope work', 'Joinery', 'Welding', 'Dutch', 'English'], 13);
    expect(said([...narrow, ...prose(200, 100, [...RIGHT, ...LEFT], 17)])).toMatch(/^Rope work\nJoinery\nWelding\nDutch\nEnglish\n\nwhile the second/);
  });

  it('is read row by row when it is two short things, as at the head of a letter', () => {
    expect(
      said([
        ['A. Example', 40, 100],
        ['3 May 2026', 300, 100],
        ['Leeds', 40, 112],
        ['Our sign: 12', 300, 112],
        ['A row that goes over the whole width of the page and is long', 40, 160],
      ]),
    ).toMatch(/^A. Example {3}3 May 2026\nLeeds {3}Our sign: 12\n\n/);
  });

  it('is read before the rows it is beside when it is a title in large type', () => {
    expect(
      said([
        ['A. Example', 40, 100],
        ['1 Sample Street', 40, 112],
        ['Invoice', 300, 118, { size: 26 }],
        ['Leeds', 40, 124],
      ]),
    ).toBe('Invoice\n\nA. Example\n1 Sample Street\nLeeds\n');
  });
});

describe('lists', () => {
  it('are known by their dots, numbers and boxes, and by how far they are set in', () => {
    const rows: Row[] = [
      ['• The first, which goes on over the', 40, 100],
      ['next row', 48, 112],
      ['◦ One within it', 60, 124],
      ['• The second', 40, 136],
      ['1. One', 40, 160],
      ['2. Two', 40, 172],
      ['[x] Done', 40, 196],
      ['[ ] To do', 40, 208],
    ];
    expect(said(rows)).toBe('- The first, which goes on over the next row\n  - One within it\n- The second\n\n1. One\n2. Two\n\n[x] Done\n[ ] To do\n');
    expect(marked(rows)).toBe('- The first, which goes on over the next row\n    - One within it\n- The second\n\n1. One\n2. Two\n\n- [x] Done\n- [ ] To do\n');
  });

  it('keep the letters that Markdown has no numbers for', () => {
    expect(
      marked([
        ['A. One', 40, 100],
        ['B. Two', 40, 112],
        ['(iii) Three', 60, 124],
        ['(iv) Four', 60, 136],
      ]),
    ).toBe('- A. One\n- B. Two\n    - (iii) Three\n    - (iv) Four\n');
  });

  it('are none of a date or a dash at the beginning of a sentence', () => {
    expect(marked([['3. May is when it was', 40, 100]])).toBe('3\\. May is when it was\n');
    expect(kinds(pages([['3. May is when it was', 40, 100]]).pages[0])).toEqual(['paragraph']);
  });

  it('have dots that were drawn and not written', () => {
    const rules = { ...NO_RULES, dots: [{ x: 45, y: 97 }] };
    expect(
      marked(
        [
          ['Drawn', 55, 100],
          ['Not', 55, 130],
        ],
        rules,
      ),
    ).toBe('- Drawn\n\nNot\n');
  });
});

describe('headings', () => {
  it('are what is larger than the text, by their sizes, and what stands alone in bold', () => {
    const text = prose(40, 100, LEFT);
    expect(
      marked([
        ['The largest', 40, 40, { size: 24 }],
        ['Smaller', 40, 70, { size: 15 }],
        ...text,
        ['In bold', 40, 170, { bold: true }],
        ['goes on in the text', 40, 190],
        ['Another as small', 40, 220, { size: 15.2 }],
        ['A sentence, in bold.', 40, 250, { bold: true }],
      ]),
    ).toBe(`# The largest\n\n## Smaller\n\n${LEFT.join(' ')}\n\n### In bold\n\ngoes on in the text\n\n## Another as small\n\nA sentence, in bold.\n`);
  });

  it('keep their number', () => {
    const rows: Row[] = [
      ['1. What was done', 40, 40, { size: 16 }],
      ...prose(40, 70, LEFT),
      ['2. What it cost', 40, 140, { size: 16 }],
      ...prose(40, 170, RIGHT),
    ];
    expect(marked(rows)).toMatch(/^# 1\. What was done\n\n[^#]+\n\n# 2\. What it cost\n/);
  });
});

it('has nothing to say of a page with nothing on it', () => {
  expect(layOut([{ pieces: [], rules: NO_RULES }]).pages).toEqual([[]]);
});
