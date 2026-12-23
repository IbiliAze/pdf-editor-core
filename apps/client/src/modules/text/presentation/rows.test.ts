////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { FontSpec } from '../../document';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { rowsOf } from './rows';
////////////////////////////////////////////////////////////////////////////////////////??

const FONT: FontSpec = { family: 'Arimo', bold: false, italic: false };

describe('the rows a paragraph takes', () => {
  // Without a page to measure on, a letter is half as wide as it is high.
  it('are more in a narrower column or in larger type', () => {
    expect(rowsOf('one two three', 65, 10, FONT)).toBe(1);
    expect(rowsOf('one two three', 40, 10, FONT)).toBe(2);
    expect(rowsOf('one two three', 65, 20, FONT)).toBe(3);
  });

  it('count the breaks that were typed, and an empty paragraph as one', () => {
    expect(rowsOf('one\n\ntwo', 100, 10, FONT)).toBe(3);
    expect(rowsOf('', 100, 10, FONT)).toBe(1);
  });
});
