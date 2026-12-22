//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { wrapLines } from './wrap';
////////////////////////////////////////////////////////////////////////////////////////??

/** Every character is one wide. */
const wrap = (text: string, width: number) => wrapLines(text, width, line => line.length);

describe('wrapLines', () => {
  it('breaks at spaces and leaves none at the end of a line', () => {
    expect(wrap('one two three', 7)).toEqual(['one two', 'three']);
    expect(wrap('one two  three', 7)).toEqual(['one two', 'three']);
  });

  it('keeps the breaks that were typed, empty lines included', () => {
    expect(wrap('one\n\ntwo', 10)).toEqual(['one', '', 'two']);
    expect(wrap('', 10)).toEqual(['']);
  });

  it('keeps the space a line was begun with', () => {
    expect(wrap('  one', 10)).toEqual(['  one']);
  });

  it('cuts a word only when no line is wide enough for it', () => {
    expect(wrap('see abcdefghij now', 4)).toEqual(['see', 'abcd', 'efgh', 'ij', 'now']);
    expect(wrap('abcdefgh ', 4)).toEqual(['abcd', 'efgh']);
  });

  it('ends even when a single letter is too wide', () => {
    expect(wrap('ab', 0)).toEqual(['a', 'b']);
  });
});
