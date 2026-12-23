//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Block, Paragraph, Usual } from './blocks';
import { markdown, plainText } from './write';
////////////////////////////////////////////////////////////////////////////////////////??

const USUAL: Usual = { size: 10, pitch: 1.2, words: new Set() };
const paragraph = (text: string, more: Partial<Paragraph> = {}): Paragraph => ({ kind: 'paragraph', text, size: 10, bold: false, rows: 1, ...more });
const marked = (...blocks: Block[]): string => markdown([blocks], USUAL);

describe('Markdown', () => {
  it.each([
    ['5 * 3 = 15 in some_long_name', '5 \\* 3 = 15 in some\\_long\\_name'],
    ['see [this] <there> or `that` \\ now', 'see \\[this\\] \\<there> or \\`that\\` \\\\ now'],
    ['# no heading', '\\# no heading'],
    ['> no quote', '\\> no quote'],
    ['- no list', '\\- no list'],
    ['+ no list', '\\+ no list'],
    ['1986. A great year', '1986\\. A great year'],
    ['-5 degrees', '\\-5 degrees'],
    ['=====', '\\====='],
    ['~~not struck~~', '\\~~not struck\\~~'],
    ['a &amp; b & c', 'a \\&amp; b & c'],
    ['a plain sentence, with (brackets) and #5.', 'a plain sentence, with (brackets) and #5.'],
  ])('leaves its own signs as they were: %s', (text, expected) => {
    expect(marked(paragraph(text))).toBe(`${expected}\n`);
  });

  it('keeps a row that was begun on purpose, and guards its beginning too', () => {
    expect(marked(paragraph('Account 1\n- 2'))).toBe('Account 1  \n\\- 2\n');
  });

  it('has a table with its figures to the right, and bars that are no edges', () => {
    const cells = [
      ['What', 'Paid'],
      ['this | that', '1.50'],
      ['a_b', '£20'],
    ];
    expect(marked({ kind: 'table', cells })).toBe('| What | Paid |\n| --- | ---: |\n| this \\| that | 1.50 |\n| a\\_b | £20 |\n');
  });

  it('sets the rows of an item in under it', () => {
    expect(marked({ kind: 'item', marker: { text: '•', x: 0 }, depth: 1, text: 'one\ntwo' })).toBe('    - one  \n        two\n');
  });

  it('takes no bold for a heading where everything is bold', () => {
    const all = ['One', 'Two', 'Three'].map(text => paragraph(text, { bold: true }));
    expect(marked(...all)).toBe('One\n\nTwo\n\nThree\n');
  });
});

describe('plain text', () => {
  it('has tables in columns, however wide their letters are', () => {
    const cells = [
      ['Name', 'Paid', 'Left'],
      ['東京', '1.50', ''],
      ['x'.repeat(70), '2.00', '1'],
    ];
    expect(
      plainText([[{ kind: 'table', cells }]])
        .split('\n')
        .slice(0, 2),
    ).toEqual([`Name${' '.repeat(58)}Paid  Left`, `東京${' '.repeat(58)}1.50`]);
  });

  it('sets the rows of an item in under it', () => {
    expect(plainText([[{ kind: 'item', marker: { text: '12.', x: 0, number: { value: 12, style: '1.' } }, depth: 0, text: 'one\ntwo' }]])).toBe(
      '12. one\n    two\n',
    );
  });
});
