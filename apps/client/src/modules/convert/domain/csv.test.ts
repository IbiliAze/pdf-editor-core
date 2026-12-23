//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Block, Item, Paragraph } from './blocks';
import { csv, tablesOf } from './csv';
////////////////////////////////////////////////////////////////////////////////////////??

const table = (...cells: string[][]): Block => ({ kind: 'table', cells });
const words: Paragraph = { kind: 'paragraph', text: 'words', size: 10, bold: false, rows: 1 };

describe('a table as CSV', () => {
  it('begins with the mark of UTF-8, and has a row to a line and its commas and quotes guarded', () => {
    expect(
      csv([
        ['a', 'b, c'],
        ['say "so"', ''],
      ]),
    ).toBe('\uFEFFa,"b, c"\r\n"say ""so""",\r\n');
  });

  it.each([
    ['=SUM(A1:A9)', "'=SUM(A1:A9)"],
    ['@cmd', "'@cmd"],
    ['+cmd|calc', "'+cmd|calc"],
    ['- not in stock', "'- not in stock"],
    ['-5.00', '-5.00'],
    ['-£5.00', '-£5.00'],
    ['+11%', '+11%'],
    ['+44 20 7946 0000', '+44 20 7946 0000'],
    ['-', '-'],
    ['a=b', 'a=b'],
  ])('lets no cell be a sum that a spreadsheet works out: %s', (cell, expected) => {
    expect(csv([[cell]])).toBe(`\uFEFF${expected}\r\n`);
  });
});

describe('a table that goes on over the page', () => {
  const HEAD = ['Day', 'Paid'];
  it('is one when its heading comes again, whatever stands around it', () => {
    expect(
      tablesOf([
        [words, table(HEAD, ['1', '2']), words],
        [words, table(HEAD, ['3', '4'])],
      ]),
    ).toEqual([{ cells: [HEAD, ['1', '2'], ['3', '4']], pages: [0, 1] }]);
  });

  const said = (text: string, more: Partial<Paragraph> = {}): Block => ({ ...words, text, ...more });

  it('is one past what stands at the head and the foot of the pages, and past a word that it goes on', () => {
    const head = said('Harbour report');
    const [a, b] = [table(HEAD, ['1', '2']), table(HEAD, ['3', '4'])];
    expect(
      tablesOf([
        [head, a, said('Page 1 of 2')],
        [head, b],
      ]),
    ).toHaveLength(1);
    expect(
      tablesOf([
        [a, said('Harbour report, 1')],
        [said('DRAFT', { aside: true }), b, said('Harbour report, 2')],
      ]),
    ).toHaveLength(1);
    expect(tablesOf([[a], [said('Payments (continued)'), b]])).toHaveLength(1);
  });

  it('is another one when something else was said in between, though it has the same heading', () => {
    const [a, b] = [table(HEAD, ['1', '2']), table(HEAD, ['3', '4'])];
    expect(
      tablesOf([
        [said('January'), a],
        [said('February'), b],
      ]),
    ).toHaveLength(2);
    expect(tablesOf([[a, said('That was all.')], [b]])).toHaveLength(2);
    expect(tablesOf([[a], [{ kind: 'item', text: 'one', marker: { text: '•', x: 0 } as Item['marker'], depth: 0 }, b]])).toHaveLength(2);
  });

  const [first, second] = [table(HEAD, ['1', '2']), table(HEAD, ['3', '4'])];

  it.each([
    ['January 2024', 'February 2024'],
    ['Table 1', 'Table 2'],
    ['Invoice 1002', 'Invoice 1003'],
    ['Room 12', 'Room 14'],
    ['2023', '2024'],
    ['Statement 01/2024', 'Statement 02/2024'],
    ['Period to 31/01/2024', 'Period to 29/02/2024'],
  ])('is another one under a title that has another number: %s, %s', (one, other) => {
    expect(
      tablesOf([
        [said(one), first],
        [said(other), second],
      ]),
    ).toHaveLength(2);
    expect(tablesOf([[first], [said(other), second]])).toHaveLength(2);
  });

  it.each([
    ['Total: 500', 'Total: 800'],
    ['Table 1', 'Table 2'],
    ['The work was continued by others.', 'It was continued on Monday.'],
  ])('is another one after words of its own: %s', (one, other) => {
    expect(tablesOf([[first, said(one)], [second]])).toHaveLength(2);
    expect(
      tablesOf([
        [first, said(one)],
        [second, said(other)],
      ]),
    ).toHaveLength(2);
  });

  it.each([['2'], ['- 2 -'], ['Page 2'], ['page 2 of 3'], ['2 / 3'], ['2 of 3'], ['Seite 2 von 3'], ['p. 2']])(
    'is one past the number of a page: %s',
    number => {
      expect(tablesOf([[first], [said(number), second]])).toHaveLength(1);
      expect(tablesOf([[first, said(number)], [second]])).toHaveLength(1);
    },
  );

  it('is one past a head with the number of the page in it, whatever other numbers it has', () => {
    const head = (page: number): Block => said(`Statement 4471, page ${page} of 3`);
    expect(
      tablesOf([
        [head(1), first],
        [head(2), second],
      ]),
    ).toHaveLength(1);
    expect(
      tablesOf([
        [head(1), first],
        [said('Statement 4472, page 1 of 3'), second],
      ]),
    ).toHaveLength(2);
  });

  it.each([
    ['Continued on next page'],
    ['Continued on page 2'],
    ['continued overleaf'],
    ['Payments (continued from page 3)'],
    ['Continued from previous page'],
    ['Payments, cont.'],
    ['To be continued'],
  ])('is one past words that say so: %s', text => {
    expect(tablesOf([[first, said(text)], [second]])).toHaveLength(1);
    expect(tablesOf([[first], [said(text), second]])).toHaveLength(1);
  });

  it('never goes on into what begins anew there, though both say the same around it', () => {
    const page = [said('Monthly report'), first, said('Prepared by the harbour office.')];
    expect(tablesOf([page, page, page], at => at === 2)).toMatchObject([{ pages: [0, 1] }, { pages: [2] }]);
    expect(tablesOf([[first], [second]], () => true)).toHaveLength(2);
  });

  it('is one when nothing stands between the two parts', () => {
    expect(tablesOf([[table(HEAD, ['1', '2'])], [table(['3', '4'])]])).toEqual([{ cells: [HEAD, ['1', '2'], ['3', '4']], pages: [0, 1] }]);
  });

  it('is two otherwise', () => {
    const [a, b, wide] = [table(HEAD, ['1', '2']), table(['3', '4'], ['5', '6']), table(['3', '4', '5'])];
    expect(tablesOf([[a, words], [b]])).toHaveLength(2);
    expect(tablesOf([[a], [wide]])).toHaveLength(2);
    expect(tablesOf([[a], [], [b]])).toHaveLength(2);
    expect(tablesOf([[a, b]])).toHaveLength(2);
  });
});
