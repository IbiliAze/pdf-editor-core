//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { splitRanges } from './split';
////////////////////////////////////////////////////////////////////////////////////////??

describe('splitRanges', () => {
  it('makes a file of each range, or one of them all', () => {
    expect(splitRanges('1-3, 5; 7-', true)).toEqual(['1-3', '5', '7-']);
    expect(splitRanges('1-3, 5', false)).toEqual(['1-3, 5']);
    expect(splitRanges(' , ', true)).toEqual([]);
  });
});
