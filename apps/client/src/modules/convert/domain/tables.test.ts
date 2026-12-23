//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { gridsIn } from './grid';
import type { Piece } from './piece';
import { rowsOf } from './rows';
import { NO_RULES, type Rules } from './rules';
import { tablesIn } from './tables';
////////////////////////////////////////////////////////////////////////////////////////??

type Cell = [text: string, x: number, more?: Partial<Piece>];

/** Rows of cells, each a word or several, `pitch` apart. A number for `x` below 0 is where the cell ends. */
const rows = (all: readonly Cell[][], pitch = 16, from = 100): Piece[] =>
  all.flatMap((cells, i) =>
    cells.flatMap(([text, x, more = {}]) => {
      const width = text.length * 5;
      let at = x < 0 ? -x - width : x;
      return text.split(' ').map((word, n): Piece => {
        const piece = { text: word, x: at, width: word.length * 5, baseline: from + i * pitch, size: 10, bold: false, angle: 0, spaced: n > 0, ...more };
        at += piece.width + 5;
        return piece;
      });
    }),
  );
const tables = (pieces: readonly Piece[], rules: Rules = NO_RULES): string[][][] => tablesIn(rowsOf(pieces), rules).map(({ cells }) => cells);
const lines = (xs: number[], ys: number[]): Rules => ({
  dots: [],
  across: ys.map(y => ({ y, from: xs[0], to: xs[xs.length - 1] })),
  down: xs.map(x => ({ x, from: ys[0], to: ys[ys.length - 1] })),
});

describe('a table without lines', () => {
  it('is known by its columns of figures', () => {
    const all: Cell[][] = [
      [
        ['Region', 40],
        ['Sold', -200],
        ['Left', -260],
      ],
      [
        ['North', 40],
        ['1,204', -200],
        ['11%', -260],
      ],
      [
        ['South', 40],
        ['980', -200],
        ['7%', -260],
      ],
    ];
    expect(tables(rows(all))).toEqual([
      [
        ['Region', 'Sold', 'Left'],
        ['North', '1,204', '11%'],
        ['South', '980', '7%'],
      ],
    ]);
  });

  it('has the rows of a cell that takes several put together, when its rows stand further apart', () => {
    const pieces = [
      ...rows(
        [
          [
            ['What', 40],
            ['Paid', 200],
          ],
        ],
        1,
        100,
      ),
      ...rows(
        [
          [
            ['A long name that', 40],
            ['12.00', 200],
          ],
          [['takes two rows', 40]],
        ],
        12,
        125,
      ),
      ...rows(
        [
          [
            ['Short', 40],
            ['9.00', 200],
          ],
        ],
        1,
        162,
      ),
      ...rows(
        [
          [
            ['Last', 40],
            ['8.00', 200],
          ],
        ],
        1,
        187,
      ),
    ];
    expect(tables(pieces)).toEqual([
      [
        ['What', 'Paid'],
        ['A long name that takes two rows', '12.00'],
        ['Short', '9.00'],
        ['Last', '8.00'],
      ],
    ]);
  });

  it('ends where a heading in bold begins another', () => {
    const one: Cell[][] = [
      [
        ['North', 40],
        ['12', 200],
      ],
      [
        ['South', 40],
        ['13', 200],
      ],
      [
        ['East', 40],
        ['14', 200],
      ],
      [
        ['West', 40],
        ['15', 200],
      ],
    ];
    const pieces = [
      ...rows(one),
      ...rows([[['Prices', 40, { bold: true }]]], 1, 175),
      ...rows(
        [
          [
            ['Dog', 40],
            ['2.00', 120],
            ['x', 200],
          ],
          [
            ['Cat', 40],
            ['3.00', 120],
            ['y', 200],
          ],
          [
            ['Owl', 40],
            ['4.00', 120],
            ['z', 200],
          ],
        ],
        16,
        195,
      ),
    ];
    expect(tables(pieces).map(({ length }) => length)).toEqual([4, 3]);
  });

  it('is one of names and what they are, when the names are marked as such', () => {
    const cells = (mark: Partial<Piece>, after = ''): Cell[][] =>
      ['Name', 'Town', 'Work'].map((name, i) => [
        [name + after, 40, mark],
        [['Alder', 'Leeds', 'Joiner'][i], 160],
      ]);
    expect(tables(rows(cells({}, ':')))).toEqual([]);
    expect(tables(rows([...cells({}, ':'), ...cells({ bold: true }, ':')]))).toHaveLength(1);
  });
});

describe('what is no table', () => {
  it.each<[string, Cell[][]]>([
    [
      'two addresses beside each other',
      [
        [
          ['A. Example', 40],
          ['B. Specimen', 300],
        ],
        [
          ['1 Sample Street', 40],
          ['2 Other Road', 300],
        ],
        [
          ['London', 40],
          ['Leeds', 300],
        ],
      ],
    ],
    [
      'a list whose dots stand apart',
      ['One thing', 'And another', 'A third', 'A fourth', 'The last'].map((text): Cell[] => [
        ['•', 40],
        [text, 60],
      ]),
    ],
    [
      'a list with numbers',
      ['One thing', 'And another', 'A third', 'A fourth', 'The last'].map((text, i): Cell[] => [
        [`${i + 1}.`, 40],
        [text, 60],
      ]),
    ],
    [
      'one row alone',
      [
        [
          ['Total', 40],
          ['12.00', 200],
        ],
      ],
    ],
    ['a page with nothing on it', []],
  ])('%s', (_, all) => {
    expect(tables(rows(all))).toEqual([]);
  });

  it('text in two columns', () => {
    const all = Array.from({ length: 8 }, (): Cell[] => [
      ['a row of the first column of it', 40],
      ['and one of the second beside it', 230],
    ]);
    expect(tables(rows(all, 12))).toEqual([]);
  });
});

describe('a table with lines around its cells', () => {
  it('is known by them, however near its columns are and however many rows a cell takes', () => {
    const pieces = [
      ...rows(
        [
          [
            ['One', 42],
            ['Two', 82],
          ],
          [
            ['three', 42],
            ['four', 82],
          ],
          [['more', 42]],
        ],
        12,
        110,
      ),
      ...rows(
        [
          [
            ['five', 42],
            ['six', 82],
          ],
        ],
        1,
        152,
      ),
    ];
    expect(tables(pieces, lines([40, 80, 120], [100, 115, 140, 160]))).toEqual([
      [
        ['One', 'Two'],
        ['three more', 'four'],
        ['five', 'six'],
      ],
    ]);
  });

  it('has a whole paragraph in one cell', () => {
    const text = ['this cell has a sentence that', 'goes on over four rows, beside', 'another one that does the same', 'and is just as long as this.'];
    const pieces = [
      ...rows(
        [
          [
            ['What', 42],
            ['Why', 242],
          ],
        ],
        1,
        110,
      ),
      ...rows(
        text.map(row => [
          [row, 42],
          [row, 242],
        ]),
        12,
        130,
      ),
      ...rows(
        [
          [
            ['Last', 42],
            ['One', 242],
          ],
        ],
        1,
        185,
      ),
    ];
    expect(tables(pieces, lines([40, 240, 440], [100, 115, 172, 190]))).toEqual([
      [
        ['What', 'Why'],
        [text.join(' '), text.join(' ')],
        ['Last', 'One'],
      ],
    ]);
  });

  it('has the rows between two lines apart when they are full and stand apart', () => {
    const all: Cell[][] = Array.from({ length: 4 }, (_, i) => [
      [`n${i}`, 42],
      [`v${i}`, 82],
    ]);
    expect(tables(rows(all, 20, 110), lines([40, 80, 120], [100, 115, 190]))).toEqual([all.map(cells => cells.map(([text]) => text))]);
  });

  it('is none when most of it is empty, as the lines behind a chart are', () => {
    const pieces = rows(
      [
        [
          ['20', 42],
          ['peak', 162],
        ],
        [['0', 42]],
      ],
      90,
      105,
    );
    expect(tables(pieces, lines([40, 80, 120, 160, 200], [100, 125, 150, 175, 200]))).toEqual([]);
  });

  it('stands among other rows, and what is before and after it is looked at too', () => {
    const figures = (from: number): Piece[] =>
      rows(
        [
          [
            ['North', 40],
            ['12', 200],
          ],
          [
            ['South', 40],
            ['13', 200],
          ],
          [
            ['East', 40],
            ['14', 200],
          ],
          [
            ['West', 40],
            ['15', 200],
          ],
          [
            ['Up', 40],
            ['16', 200],
          ],
        ],
        16,
        from,
      );
    const pieces = [
      ...figures(100),
      ...rows(
        [
          [
            ['a', 42],
            ['b', 82],
          ],
          [
            ['c', 42],
            ['d', 82],
          ],
        ],
        15,
        230,
      ),
      ...figures(300),
    ];
    expect(tables(pieces, lines([40, 80, 120], [220, 235, 250])).map(({ length }) => length)).toEqual([5, 2, 5]);
  });
});

describe('the lines of a page', () => {
  it('are a grid where they meet, also when each cell was drawn by itself', () => {
    const cell = (x: number, y: number): Rules => lines([x, x + 40], [y, y + 20]);
    const cells = [cell(40, 100), cell(80, 100), cell(40, 120), cell(80, 120)];
    const rules = { dots: [], across: cells.flatMap(({ across }) => across), down: cells.flatMap(({ down }) => down) };
    expect(gridsIn(rules)).toEqual([{ xs: [40, 80, 120], ys: [100, 120, 140] }]);
  });

  it('are none when they are a frame alone, or too many to be a table', () => {
    expect(gridsIn(lines([40, 120], [100, 200]))).toEqual([]);
    expect(gridsIn(NO_RULES)).toEqual([]);
    expect(
      gridsIn(
        lines(
          Array.from({ length: 1500 }, (_, i) => i * 5),
          Array.from({ length: 1500 }, (_, i) => i * 5),
        ),
      ),
    ).toEqual([]);
  });
});
