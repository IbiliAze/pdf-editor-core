////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { describe, expect, it } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { finish, paragraph, sheet, toldOf, type Line } from '../../../test/comparing';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { matchKeys } from './match';
import type { PageRead } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

const LONG = [
  'The tenant pays the rent within 30 days of the first day of each quarter, and the landlord sends him a bill for it.',
  'Repairs to the roof and to the outer walls are for the landlord to make, once the tenant has told him of what is wrong.',
];
const SHORT = 'No animals are kept in the house except for one cat.';

/** The same page, read column by column where it was read row by row. What stands on it stands where it stood. */
const readDown = (page: PageRead): PageRead => {
  const isLeft = ({ boxes: [box] }: PageRead['words'][number]): boolean => box.x < 200;
  const words = [...page.words.filter(isLeft), ...page.words.filter(word => !isLeft(word))];
  let row = -1;
  return {
    ...page,
    words: words.map((word, i) => ({ ...word, row: i && words[i - 1].row === word.row && isLeft(words[i - 1]) === isLeft(word) ? row : (row += 1) })),
  };
};
/** With so few rows nothing on the page tells whether it is a table or two columns. */
const ROWS = [
  ['Rent for the first quarter', 'paid in full by transfer'],
  ['Water and heating since May', 'to be paid by the landlord'],
] as const;
const table = (rows: readonly (readonly [string, string])[]) =>
  sheet(
    rows.flatMap(([left, right], i): Line[] => [
      [left, 50, 100 + 20 * i],
      [right, 260, 100 + 20 * i],
    ]),
  );

describe('what stands where it stood', () => {
  it('is no change when it is only read in another order', () => {
    expect(toldOf([readDown(table(ROWS))], [table(ROWS)])).toEqual([]);
    expect(toldOf([table(ROWS)], [readDown(table(ROWS))])).toEqual([]);
  });

  it('is still told where it was changed', () => {
    const other = ROWS.map(([left, right]) => [left, right.replace('landlord', 'tenant')] as const);
    expect(toldOf([readDown(table(other))], [table(ROWS)])).toEqual(['Page 1: “landlord” became “tenant”']);
  });

  it('was moved all the same when the text beside it went past it', () => {
    // The short one stands at the same height on both. The long one was under it, and is above it now.
    const under = sheet([...paragraph(LONG[0], { y: 60 }), [SHORT, 50, 160], ...paragraph(LONG[1], { y: 180 })]);
    const above = sheet([...paragraph(LONG[0], { y: 60 }), ...paragraph(LONG[1], { y: 110 }), [SHORT, 50, 160]]);
    const told = toldOf([above], [under]);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatch(/was moved to another place on the page$/);
  });
});

describe('a text in other parts', () => {
  it('is no change when the same letters are only cut into words in another way', () => {
    expect(toldOf([sheet([['The land lord pays for the roof.', 50, 100]])], [sheet([['The landlord pays for the roof.', 50, 100]])])).toEqual([]);
  });

  it('is told where a hyphen was put in or taken out', () => {
    expect(toldOf([sheet([['The land-lord pays for the roof.', 50, 100]])], [sheet([['The landlord pays for the roof.', 50, 100]])])).toHaveLength(1);
  });
});

describe('columns', () => {
  const [left, right] = [LONG.join(' '), 'The landlord keeps the roof in order. He sends a bill in May.'];
  const columns = (more = '', isFromRight = false) => {
    const own = [...paragraph(left, { x: isFromRight ? 330 : 50, letters: 40 }), ...paragraph(right + more, { x: isFromRight ? 50 : 330, letters: 40 })];
    return sheet(own);
  };

  it('are read one after the other also when the second of the only page has a row or two', () => {
    const whole = sheet(paragraph(`${left} ${right}`));
    expect(toldOf([columns()], [whole])).toEqual([]);
    expect(toldOf([columns(' Nobody else does.')], [whole])).toEqual(['Page 1: “Nobody else does.” was put in']);
  });
});

describe('two rows of words', () => {
  const same = (a: readonly string[], b: readonly string[]) => finish(matchKeys(a, b)).map(([i, j]) => [a[i], b[j]]);
  const numbers = (from: number, count: number) => Array.from({ length: count }, (_, i) => `${from + i}`);

  it('have the most in common that is in the same order on both sides', () => {
    expect(finish(matchKeys(['a', 'x', 'b', 'c'], ['a', 'b', 'y', 'c']))).toEqual([
      [0, 0],
      [2, 1],
      [3, 3],
    ]);
    expect(finish(matchKeys([], ['a']))).toEqual([]);
  });

  it('are held together by what stands once on each side when they are long', () => {
    const [a, b] = [numbers(0, 600), [...numbers(0, 200), 'more', ...numbers(210, 390)]];
    const found = same(['first', ...a, 'last'], ['begin', ...b, 'end']);
    expect(found).toHaveLength(590);
    expect(found.every(([one, other]) => one === other)).toBe(true);
  });

  it('are matched word by word when nothing stands only once, and not at all when that would take too long', () => {
    const dots = (count: number, odd: string) => Array.from({ length: count }, (_, i) => (i % 2 ? '.' : odd));
    const found = finish(matchKeys(['start', ...dots(400, 'a'), 'end'], ['begin', ...dots(400, 'b'), 'stop']));
    expect(found).toHaveLength(200);
    expect(finish(matchKeys(['start', ...dots(4_200, 'a'), 'end'], ['begin', ...dots(4_200, 'b'), 'stop']))).toEqual([]);
  });
});
