////////////////////////////////////////////////////////////////////////////////////??TEST
import { wordsOn } from '../../../test/words';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { BREAK, GAP, partsBetween, plainText, SEAM, stripsOf, type Strip } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

/** Each letter is 5 wide in type of 10. */
const on = (...written: Parameters<typeof wordsOn>[1]) => stripsOf(wordsOn('p', written).lines);
const texts = (strips: Strip[]) => strips.map(({ text }) => text);
const said = (strip: Strip, words: string) => {
  const from = strip.text.indexOf(words);
  return partsBetween(strip, from, from + words.length).map(({ line, start, end }) => line.text.slice(start, end));
};

describe('the runs of a row', () => {
  it('are read together, with what stands between them', () => {
    // Each is a run of its own: a size of its own, or a gap that is wider than a space.
    const { rows } = on(['4111 ', 20, 200, 10], ['1111', 45, 200, 14], [' 1111', 73, 200, 10], ['1111', 118, 200, 10]);
    expect(texts(rows)).toEqual([`4111 ${SEAM}1111${SEAM} 1111${GAP}1111`]);
    expect(said(rows[0], rows[0].text)).toEqual(['4111 ', '1111', ' 1111', '1111']);
  });

  it('are not when they are as far apart as columns', () => {
    expect(texts(on(['0115', 20, 200, 10], ['4960123', 75, 200, 10]).rows)).toEqual(['0115', '4960123']);
  });

  it('are read past what is drawn over them, and twice when they are drawn twice', () => {
    const { rows } = on(['020 7946 ', 20, 200, 10], ['x', 40, 200, 10], ['0958', 65, 200, 14]);
    expect(texts(rows)).toEqual([`020 7946 ${SEAM}0958`, 'x']);
    const twice = on(['020 7946 ', 20, 200, 10], ['020 7946 ', 20.3, 200, 10], ['0958', 65, 200, 14], ['0958', 65.3, 200, 14]);
    expect(texts(twice.rows)).toEqual([`020 7946 ${SEAM}0958`, `020 7946 ${SEAM}0958`]);
  });
});

describe('a row and the next', () => {
  it('are read together when one may go on in the other', () => {
    const { rows, pairs } = on(['call us on 020 7946', 20, 200, 10], ['0958 in the morning', 20, 186, 10], ['A paragraph below', 20, 140, 10]);
    expect(rows).toHaveLength(3);
    expect(texts(pairs)).toEqual([`call us on 020 7946${BREAK}0958 in the morning`]);
    expect(said(pairs[0], `7946${BREAK}0958`)).toEqual(['7946', '0958']);
  });

  it('are found in each of two columns, where the rows of both lie side by side', () => {
    const { pairs } = on(['left one', 20, 200, 10], ['right one', 200, 197, 10], ['left two', 20, 186, 10], ['right two', 200, 183, 10]);
    // The third is the price of a row that goes on at the edge of the text. It makes no number of two that are none.
    expect(texts(pairs)).toEqual([`left one${BREAK}left two`, `right one${BREAK}right two`, `right one${BREAK}left two`]);
  });

  it('are when the first has a wide gap, and the second begins at the edge of the text', () => {
    const { pairs } = on(['Call', 20, 200, 10], ['020 7946', 90, 200, 10], ['0958', 20, 186, 10]);
    expect(texts(pairs)).toEqual([`Call${BREAK}0958`, `020 7946${BREAK}0958`]);
  });

  it('are not when they are not under each other, or are of two sizes', () => {
    expect(on(['one', 20, 200, 10], ['two', 200, 186, 10]).pairs).toEqual([]);
    expect(on(['A heading', 20, 200, 20], ['and its text', 20, 180, 10]).pairs).toEqual([]);
  });
});

describe('the characters', () => {
  it('are searched in their plainest form', () => {
    expect(plainText('４１１１ 1–2−3 José oﬃce ٠٧')).toBe('4111 1-2-3 Jose office 07');
    // What nobody sees is left out. A raised one is a footnote, and no digit of the number.
    expect(plainText('07\u00AD700\u200B 900123¹')).toBe('07700 900123¹');
  });

  it('are found again where they were', () => {
    const [strip] = on(['J\u00ADose\u0301 oﬃce 𝟙 end', 20, 200, 10]).rows;
    expect(strip.text).toBe('Jose office 𝟙 end');
    expect(said(strip, 'Jose')).toEqual(['J\u00ADose\u0301']);
    expect(said(strip, 'ff')).toEqual(['ﬃ']);
    expect(said(strip, 'end')).toEqual(['end']);
  });
});
