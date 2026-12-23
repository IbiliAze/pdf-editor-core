//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isChangeable, isListed, kindName, rootsOf, stateIn, type FileComment } from './fileComments';
////////////////////////////////////////////////////////////////////////////////////////??

const comment = (name: string, answers?: string, more: Partial<FileComment> = {}): FileComment => ({
  name,
  subtype: 'Text',
  author: '',
  text: name,
  rect: [0, 0, 1, 1],
  ...(answers ? { answers } : {}),
  ...more,
});
const roots = (...all: [string, string?][]) => Object.fromEntries(rootsOf(all.map(([name, answers]) => comment(name, answers))));

describe('what an answer belongs to', () => {
  it('is the comment at the head of all of them, however deep it is', () => {
    expect(roots(['a'], ['b', 'a'], ['c', 'b'], ['d'], ['e', 'c'])).toEqual({ a: 'a', b: 'a', c: 'a', d: 'd', e: 'a' });
    expect(roots(['c', 'b'], ['b', 'a'], ['a'])).toEqual({ a: 'a', b: 'a', c: 'a' });
  });

  it('is itself when what it answers is not there', () => {
    expect(roots(['a', 'gone'], ['b', 'a'])).toEqual({ a: 'a', b: 'a' });
  });

  it('is the first of a ring, for those in it and those that hang on it', () => {
    expect(roots(['x', 'c'], ['b', 'a'], ['a', 'c'], ['c', 'b'])).toEqual({ a: 'b', b: 'b', c: 'b', x: 'b' });
    expect(roots(['a', 'a'])).toEqual({ a: 'a' });
  });

  it('is found at once in a file with very many, in one line or in a ring', () => {
    const many = Array.from({ length: 50_000 }, (_, i) => comment(`c${i}`, `c${i + 1}`));
    const began = performance.now();
    expect(rootsOf(many).get('c0')).toBe('c49999');
    expect(rootsOf([...many, comment('c50000', 'c0')]).get('c300')).toBe('c0');
    expect(performance.now() - began).toBeLessThan(2000);
  });
});

describe('the kinds of comment', () => {
  it('are named for who reads the list', () => {
    expect(['Text', 'Highlight', 'StrikeOut', 'Ink', 'Polygon'].map(kindName)).toEqual(['Note', 'Highlight', 'Strike-out', 'Drawing', 'Drawing']);
  });

  it('are listed without words only when they are there to say something, and changed only when their words are not on the page', () => {
    const kinds = ['Text', 'FreeText', 'Highlight', 'Squiggly', 'Stamp', 'Ink'].map(subtype => comment('a', undefined, { subtype }));
    expect(kinds.map(isListed)).toEqual([true, true, true, true, false, false]);
    expect(kinds.map(isChangeable)).toEqual([true, false, true, true, false, false]);
  });

  it('may have one of five states, and no other', () => {
    expect(['Completed', 'None', 'Marked', 'completed', ''].map(stateIn)).toEqual(['Completed', 'None', undefined, undefined, undefined]);
  });
});
