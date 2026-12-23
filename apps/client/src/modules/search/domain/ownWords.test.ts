////////////////////////////////////////////////////////////////////////////////////??TEST
import { workOf } from '../../../test/work';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { ownWords, wordsOf } from './ownWords';
import { BREAK, GAP, SEAM } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

const found = (text: string, words: string[], options?: { wholeWord?: boolean }) => ownWords(text, words, options).map(({ from, to }) => text.slice(from, to));

describe('the list that somebody types', () => {
  it('is one on each line, each once, without empty ones and single letters', () => {
    expect(wordsOf('Jane Example\n\n  Project   Falcon \nx\nJane Example\n')).toEqual(['Jane Example', 'Project Falcon']);
    expect(wordsOf('')).toEqual([]);
  });
});

describe('words of one’s own', () => {
  it('are found in capitals or not, with accents or without, and wherever they are part of another', () => {
    expect(found('Jane, JANE and Janet met jane.', ['jane'])).toEqual(['Jane', 'JANE', 'Jane', 'jane']);
    expect(found('Jose Munoz', ['José Muñoz'])).toEqual(['Jose Munoz']);
    expect(found('ΠΑΠΑΔΟΠΟΥΛΟΣ', ['Παπαδοπουλος'])).toEqual(['ΠΑΠΑΔΟΠΟΥΛΟΣ']);
  });

  it('or only as whole words', () => {
    expect(found('Ann’s annual plan for Ann, Joanne and Ann2', ['Ann'], { wholeWord: true })).toEqual(['Ann', 'Ann']);
  });

  it('are found over the end of a row, broken with a hyphen or without', () => {
    expect(found(`Jane${BREAK}Example`, ['Jane Example'])).toEqual([`Jane${BREAK}Example`]);
    expect(found(`Jane Exam-${BREAK}ple`, ['Jane Example'])).toEqual([`Jane Exam-${BREAK}ple`]);
    expect(found(`Jane Exam${BREAK}ple`, ['Jane Example'])).toEqual([`Jane Exam${BREAK}ple`]);
    expect(found(`Mary-${BREAK}Jane`, ['Mary-Jane'])).toEqual([`Mary-${BREAK}Jane`]);
  });

  it('are found where a PDF cut them into pieces', () => {
    expect(found(`J${SEAM}ane  E${GAP}xample`, ['Jane Example'])).toEqual([`J${SEAM}ane  E${GAP}xample`]);
  });

  it('are found one after another, and beside a beginning that was none', () => {
    expect(found('aaaa', ['aa'])).toEqual(['aa', 'aa']);
    expect(found('JaJane', ['Jane'])).toEqual(['Jane']);
    expect(found('Jane', ['Jane Example', '--', '\u00AD\u00AD'])).toEqual([]);
  });

  it('are looked for in a very long line in a moment', () => {
    const work = workOf(() => {
      expect(ownWords('a'.repeat(100_000), [`${'a'.repeat(100)}b`])).toEqual([]);
      expect(ownWords(BREAK.repeat(100_000), ['a b'])).toEqual([]);
    });
    expect(work).toBeLessThan(2000);
  });
});
