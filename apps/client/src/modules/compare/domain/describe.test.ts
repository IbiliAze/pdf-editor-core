////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { describe as group, expect, it } from 'vitest';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Change, Note, Part } from './change';
import { deedOf, describe, noteSaid, pageSaid, pairName } from './describe';
import { asText, counted, inWords, notInFull } from './inWords';
////////////////////////////////////////////////////////////////////////////////////////??

const box = { x: 10, y: 10, w: 40, h: 12 };
const part = (text = '', ...pages: number[]): Part => ({ text, places: (pages.length ? pages : [0]).map(page => ({ page, boxes: [box] })) });
const change = (own: Partial<Change>): Change => ({ id: 'one', kind: 'words', row: 0, a: part('new'), b: part('old'), ...own });
/** What is said when the open document is the later one, and when it is the earlier. */
const both = (own: Partial<Change>): [string, string] => [describe(change(own), 'a'), describe(change(own), 'b')];

group('what is said of a change', () => {
  it('is said from the earlier to the later one, whichever is open', () => {
    expect(both({})).toEqual(['“old” became “new”', '“new” became “old”']);
    expect(both({ b: null })).toEqual(['“new” was put in', '“new” was taken out']);
    expect(both({ b: null, around: 'a new roof' })).toEqual(['“new” was put into “a new roof”', '“new” was taken out of “a new roof”']);
    expect(both({ line: 'Rent' })[0]).toBe('“old” became “new” in the row “Rent”');
    expect(both({ kind: 'shifted', a: part('85'), b: part('85'), by: -120, line: 'Water' })).toEqual([
      '“85” in the row “Water” went into another column, further to the right',
      '“85” in the row “Water” went into another column, further to the left',
    ]);
    expect(both({ kind: 'moved', a: part('text', 2), b: part('text', 0) })[0]).toBe('“text” was moved to another place on the page');
    expect(both({ kind: 'moved', isElsewhere: true, a: part('text', 2), b: part('text', 0) })).toEqual([
      '“text” was moved from page 1 to page 3',
      '“text” was moved from page 3 to page 1',
    ]);
    expect(both({ kind: 'moved', a: null })[0]).toBe('');
  });

  it('keeps words from the right in their own order in the sentence', () => {
    expect(both({ a: part('שלום'), b: null })[0]).toBe('“\u2068שלום\u2069” was put in');
  });

  it('tells how words look that are the same', () => {
    const looks = (['colour', 'ground', 'drawn', 'size', 'lined', 'unlined', undefined] as const).map(how => both({ kind: 'look', how })[0]);
    expect(looks).toEqual([
      '“new” has another colour',
      '“new” has another colour behind it',
      '“new” is drawn in another way, as in another type',
      '“new” is set in another size',
      '“new” was crossed out or underlined',
      '“new” is no longer crossed out or underlined',
      '“new” is drawn in another way, as in another type',
    ]);
    expect(both({ kind: 'look', how: 'lined' })[1]).toBe('“old” is no longer crossed out or underlined');
    expect(both({ kind: 'look', how: 'unlined' })[1]).toBe('“old” was crossed out or underlined');
    expect(both({ kind: 'type', how: 'size' })[0]).toBe('The words of this page are set in another size');
    expect(both({ kind: 'type', how: 'drawn' })[0]).toContain('set in another type');
  });

  it('tells what is no words by where it is', () => {
    expect(both({ kind: 'picture', spot: 'at the top' })[0]).toBe('A picture or drawing looks different at the top');
    expect(both({ kind: 'picture', b: null, spot: 'on the left' })).toEqual([
      'A picture or drawing was put in on the left',
      'A picture or drawing was taken out on the left',
    ]);
    expect(both({ kind: 'picture', isAsPicture: true })[0]).toBe('The page looks different');
  });

  it('tells of pages as a whole', () => {
    expect(both({ kind: 'page', a: null })).toEqual(['This page was taken out', 'This page was put in']);
    expect(both({ kind: 'page-moved', a: part('', 4), b: part('', 1) })).toEqual([
      'This page was moved: it was page 2 and is page 5',
      'This page was moved: it was page 5 and is page 2',
    ]);
    expect(both({ kind: 'size', a: part('595×842'), b: part('612×792') })[0]).toBe('The page has another size: 216 × 279 mm became 210 × 297 mm');
    expect(both({ kind: 'turned', by: 90 })).toEqual(['The page was turned by a quarter to the left', 'The page was turned by a quarter to the right']);
    expect(both({ kind: 'turned', by: 270 })).toEqual(['The page was turned by a quarter to the right', 'The page was turned by a quarter to the left']);
    expect(both({ kind: 'turned', by: 180 })[0]).toBe('The page was turned upside down');
    expect(both({ kind: 'numbers', a: part('5'), b: part('4') })[0]).toContain('from “4” to “5” on this page');
  });

  it('never says what the other file has where the open one is redacted', () => {
    const own = { kind: 'redacted', b: part('hidden name') } as const;
    for (const said of [...both({ ...own, a: part('The tenant') }), ...both({ ...own, a: part('') })]) {
      expect(said).toContain('redacted');
      expect(said).not.toContain('hidden name');
    }
  });

  it('names the other pages that have the same, and counts them when they are many', () => {
    expect(both({ a: part('new', 0, 1) })[0]).toBe('“old” became “new”');
    expect(both({ a: part('new', 0, 1, 2) })[0]).toBe('“old” became “new”, and the same on pages 2 and 3');
    expect(both({ a: part('new', ...Array(9).keys()) })[0]).toBe('“old” became “new”, and the same on 8 more pages');
    expect(both({ a: null, b: part('old', 0, 3, 5) })[0]).toBe('“old” was taken out, and the same on pages 4 and 6');
    // A page that was moved is one by itself.
    expect(both({ kind: 'page-moved', a: part('', 0, 1, 2) })[0]).not.toContain('the same on');
  });

  it('has a sign for what was put in, taken out, moved and is another', () => {
    const deed = (own: Partial<Change>) => [deedOf(change(own), 'a'), deedOf(change(own), 'b')];
    expect([deed({}), deed({ b: null }), deed({ kind: 'moved' }), deed({ kind: 'redacted', b: null })]).toEqual([
      ['other', 'other'],
      ['in', 'out'],
      ['moved', 'moved'],
      ['other', 'other'],
    ]);
  });
});

group('what is said of pages', () => {
  it('names a page by its number in the later one, and tells when it is only in the earlier', () => {
    expect([pageSaid({ a: 2, b: null }, 'a'), pageSaid({ a: null, b: 2 }, 'a'), pageSaid({ a: 2, b: null }, 'b')]).toEqual([
      'Page 3',
      'Page 3 of the earlier PDF',
      'Page 3 of the earlier PDF',
    ]);
    expect([pairName({ a: 1, b: 1 }, 'a'), pairName({ a: 2, b: 1 }, 'a'), pairName({ a: 2, b: 1 }, 'b'), pairName({ a: null, b: 1 }, 'b')]).toEqual([
      'Page 2',
      'Page 3, page 2 before',
      'Page 2, page 3 before',
      'Page 2',
    ]);
  });

  it('says of which one it speaks when a page could not be compared', () => {
    const said = (kind: Note['kind'], side: Note['side']) => noteSaid({ row: 0, kind, side }, 'a');
    expect(said('no-text', null)).toMatch(/^This page has no text that can be read, as with a scan\. It was compared as a picture only\.$/);
    expect(said('no-text', 'b')).toContain('that can be read in the earlier PDF');
    expect(said('garbled', 'a')).toContain('cannot be read in the later PDF, because its font');
    expect(said('undrawn', 'a')).toContain('could not be drawn in the later PDF');
    expect(said('unlike', null)).toContain('look different nearly everywhere');
    expect(said('run-on', 'a')).toContain('on other pages');
  });
});

group('the list as text', () => {
  const pairs = [
    { a: 0, b: 0 },
    { a: 1, b: 1 },
  ];
  const notes: Note[] = [
    { row: 1, kind: 'no-text', side: null },
    { row: 1, kind: 'unlike', side: null },
    { row: 0, kind: 'run-on', side: 'a' },
  ];
  const names = { earlier: 'draft', later: 'lease', missing: ['A note could not be written.'] };

  it('has every change and note with its page, and what was not compared', () => {
    const said = inWords({ pairs, changes: [change({ row: 0 })], notes, later: 'a' });
    expect(said.map(({ name }) => name)).toEqual(['Page 1', 'Page 2']);
    const text = asText(said, names);
    expect(text).toMatch(
      /^Changes from “draft” to “lease”\n\nPage 1: “old” became “new”\nPage 1: No page of the other PDF[^\n]+\nPage 2: This page has no text[^\n]+\nPage 2: The two pages look different/,
    );
    expect(text).toContain('Not compared: links');
    expect(text).toContain('A note could not be written.');
    expect(text).not.toContain('No changes were found');
  });

  it('says that there are none also when there is something to know of a page', () => {
    expect(asText(inWords({ pairs, changes: [], notes, later: 'a' }), names)).toContain('No changes were found.');
    expect(inWords({ pairs, changes: [], notes: [], later: 'a' })).toEqual([]);
  });

  it('counts the pages that were not compared in full, each once, and none whose text is only on another page', () => {
    expect(notInFull(notes)).toBe(1);
    expect([counted(1, 'change'), counted(2, 'change')]).toEqual(['1 change', '2 changes']);
  });
});
