//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { rangeOf, splitRanges } from './split';
////////////////////////////////////////////////////////////////////////////////////////??

describe('splitRanges', () => {
  it('makes a file of each range, or one of them all', () => {
    expect(splitRanges('1-3, 5; 7-', true)).toEqual(['1-3', '5', '7-']);
    expect(splitRanges('1-3, 5', false)).toEqual(['1-3, 5']);
    expect(splitRanges(' , ', true)).toEqual([]);
  });
});

describe('rangeOf', () => {
  it('writes pages as somebody would', () => {
    expect(rangeOf([0, 1, 2, 6])).toBe('1-3, 7');
    expect(rangeOf([4])).toBe('5');
    expect(rangeOf([])).toBe('');
  });
});
