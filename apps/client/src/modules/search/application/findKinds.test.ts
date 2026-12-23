////////////////////////////////////////////////////////////////////////////////////??TEST
import { formField } from '../../../test/pdfs';
import { wordsOn } from '../../../test/words';
import { workOf } from '../../../test/work';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { viewTransform, type FormField, type FormValue, type PageText } from '../../document';
import { groupIntoBlocks } from '../../text/domain/blocks';
import { projectLines } from '../../text/domain/lines';
import type { RawItem } from '../../text/domain/rawText';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { findingsOn } from './findKinds';
////////////////////////////////////////////////////////////////////////////////////////??

const NO_WORDS = { words: [], wholeWord: false };
const on = (text: PageText, words: string[] = [], wholeWord = false) => findingsOn({ pageId: 'p1', text }, {}, { words, wholeWord });
const said = (text: PageText, words?: string[]) => on(text, words).map(({ kind, words: found }) => [kind, found]);

/** A piece of text of which it is known where each letter is: `width` for each. */
const exact = (str: string, x: number, y: number, width: number, more: Partial<RawItem> = {}): RawItem => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  width: str.length * width,
  fontHeight: 10,
  ascent: 0.8,
  descent: 0.2,
  fontName: 'f1',
  realName: 'Arial',
  font: { family: 'Arimo', bold: false, italic: false },
  hasEOL: false,
  edges: [...str].map((_, i) => [i * width, (i + 1) * width] as const),
  ...more,
});
const pageOf = (...items: RawItem[]): PageText => {
  const lines = projectLines(items, { transform: viewTransform([0, 0, 600, 300], 0) }, 'p1');
  return { lines, blocks: groupIntoBlocks(lines) };
};

describe('what is found on a page', () => {
  it('has its kind, its words and its page, from the top', () => {
    const found = on(
      wordsOn('p1', [
        ['Card 4111 1111 1111 1111', 40, 150],
        ['Jane Example, jane@example.com', 40, 250],
        ['AB123456C and GB29NWBK60161331926819', 40, 200],
      ]),
      ['jane example'],
    );
    expect(found.map(({ pageId, kind, words }) => [pageId, kind, words])).toEqual([
      ['p1', 'own', 'Jane Example'],
      ['p1', 'email', 'jane@example.com'],
      ['p1', 'insurance', 'AB123456C'],
      ['p1', 'iban', 'GB29NWBK60161331926819'],
      ['p1', 'card', '4111 1111 1111 1111'],
    ]);
  });

  it('is found with a digit misread where the words were recognised in a picture, and only there', () => {
    const text = wordsOn('p1', [['Card 4111 1111 1111 1112', 40, 150]]);
    expect(said(text)).toEqual([]);
    expect(said({ ...text, lines: text.lines.map(line => ({ ...line, recognised: true as const })) })).toEqual([['card', '4111 1111 1111 1112']]);
  });

  it('is told apart by an id of its own, which stays when the page is read again', () => {
    const page = () =>
      wordsOn('p1', [
        ['jane@example.com', 40, 250],
        ['jane@example.com', 40, 200],
        ['tom@example.com', 40, 150],
      ]);
    const ids = on(page()).map(({ id }) => id);
    expect(new Set(ids).size).toBe(3);
    expect(on(page()).map(({ id }) => id)).toEqual(ids);
  });

  it('keeps its id when the page is turned, so that what was left out is still the same one', () => {
    const items = [exact('jane@example.com', 50, 200, 5), exact('jane@example.com', 50, 100, 5)];
    const turned = (rotation: number): PageText => {
      const lines = projectLines(items, { transform: viewTransform([0, 0, 600, 300], rotation) }, 'p1');
      return { lines, blocks: groupIntoBlocks(lines) };
    };
    const ids = (rotation: number) => on(turned(rotation)).map(({ id }) => id);
    expect(ids(180)).toEqual(ids(0).toReversed());
    expect(new Set(ids(90))).toEqual(new Set(ids(0)));
  });

  it('is one’s own words only as whole ones when that is asked', () => {
    const page = wordsOn('p1', [['The annual plan of Ann', 40, 250]]);
    expect(on(page, ['Ann']).map(({ words }) => words)).toEqual(['ann', 'Ann']);
    expect(on(page, ['Ann'], true).map(({ words }) => words)).toEqual(['Ann']);
  });

  it('is nothing on a page that has not been read', () => {
    expect(findingsOn({ pageId: 'p1' }, {}, { words: ['Ann'], wholeWord: false })).toEqual([]);
  });
});

/** A cover around letters of size 10: past them by what a slanted one leans over. */
const around = (x: number, w: number) => ({ x: expect.closeTo(x - 2.52), w: expect.closeTo(w + 2 * 2.52) }) as { x: number; w: number };

describe('a number that a PDF cut into runs', () => {
  it('is one, with one box around all of it', () => {
    // Three runs: the second in larger type, the third a gap further on.
    const page = pageOf(
      exact('4111 1111 ', 50, 200, 5),
      exact('1111', 100, 200, 8, { transform: [14, 0, 0, 14, 100, 200], fontHeight: 14 }),
      exact('1111', 150, 200, 5),
    );
    expect(page.lines).toHaveLength(3);
    const [{ words, parts }, ...others] = on(page);
    expect(others).toEqual([]);
    expect(words).toBe('4111 1111  1111 1111');
    expect(parts).toHaveLength(1);
    const [{ cover }] = parts;
    expect(cover.x).toBeLessThan(50);
    expect(cover.x + cover.w).toBeGreaterThan(170);
    // As high as the largest of them.
    expect(cover.y).toBeLessThan(100 - 0.9 * 14);
  });

  it('is found where a word is cut in the middle of a letter pair, with no gap', () => {
    const page = pageOf(exact('jane@exa', 50, 200, 5), exact('mple.com', 90, 200, 5, { hasEOL: true }), exact(' and more', 130, 200, 5));
    expect(said(page)).toEqual([['email', 'jane@example.com']]);
  });
});

describe('what goes on in the next row', () => {
  const page = pageOf(exact('call us on 020 7946', 50, 200, 5), exact('0958 in the morning', 50, 186, 5));

  it('is one, with a box in each row and none between', () => {
    const [{ words, parts }, ...others] = on(page);
    expect(others).toEqual([]);
    expect(words).toBe('020 7946 0958');
    expect(parts.map(({ text }) => text)).toEqual(['020 7946', '0958']);
    expect(parts[0].cover).toMatchObject(around(50 + 55, 40));
    expect(parts[1].cover).toMatchObject(around(50, 20));
  });

  it('is told once, and not again for its part in one row', () => {
    const iban = wordsOn('p1', [
      ['Pay to +49 30 23125', 40, 250],
      ['012 in the morning', 40, 236],
    ]);
    expect(said(iban)).toEqual([['phone', '+49 30 23125 012']]);
  });

  it('is not made of the end of one number and the beginning of the next', () => {
    const list = wordsOn('p1', [
      ['0113 496 0123', 40, 250],
      ['0113 496 0124', 40, 236],
      ['0113 496 0125', 40, 222],
    ]);
    expect(said(list)).toEqual(['0123', '0124', '0125'].map(end => ['phone', `0113 496 ${end}`]));
  });

  it('is found for one’s own words, broken with a hyphen', () => {
    const broken = wordsOn('p1', [
      ['written by Jane Exam-', 40, 250],
      ['ple in March', 40, 236],
    ]);
    expect(said(broken, ['Jane Example'])).toEqual([['own', 'Jane Exam- ple']]);
  });

  it('is found for one’s own words also where another of them begins inside it', () => {
    const rows = wordsOn('p1', [
      ['a letter to Jane', 40, 250],
      ['Smith Road, London', 40, 236],
    ]);
    expect(said(rows, ['Jane Smith', 'Smith Road'])).toEqual([
      ['own', 'Jane Smith'],
      ['own', 'Smith Road'],
    ]);
  });
});

describe('text that is drawn twice', () => {
  it('is told once and covered twice', () => {
    const page = pageOf(exact('jane@example.com', 50, 200, 5), exact('jane@example.com', 51, 199, 5));
    const [{ parts }, ...others] = on(page);
    expect(others).toEqual([]);
    expect(parts.map(({ cover }) => cover.x)).toEqual([around(50, 80).x, around(51, 80).x]);
  });
});

describe('text at an angle', () => {
  it('is covered where it is on the page', () => {
    const page = pageOf(exact('jane@example.com', 200, 100, 5, { transform: [0, 10, -10, 0, 200, 100] }));
    const [{ parts }] = on(page);
    expect(parts[0].cover.h).toBeGreaterThan(80);
    expect(parts[0].cover.w).toBeLessThan(15);
  });
});

describe('where the letters are not known', () => {
  it('the whole piece of text is covered, and never an estimate', () => {
    const page = pageOf(exact('Write to jane@example.com', 50, 200, 5, { edges: undefined, reach: 140 }));
    const [{ parts }] = on(page);
    expect(parts[0].cover).toMatchObject(around(50, 140));
  });
});

describe('the answers of a form', () => {
  const found = (fields: Partial<FormField>[], answers: Record<string, FormValue> = {}, words: string[] = []) =>
    findingsOn({ pageId: 'p1', fields: fields.map(formField) }, answers, { words, wholeWord: false });

  it('are searched, and covered with the whole field', () => {
    const [{ kind, words, parts }, ...others] = found([{ name: 'email', defaultValue: 'jane@example.com' }]);
    expect(others).toEqual([]);
    expect([kind, words]).toEqual(['email', 'jane@example.com']);
    expect(parts[0].cover).toEqual({ x: 49, y: 199, w: 202, h: 22 });
  });

  it('are those that are there now', () => {
    expect(found([{ name: 'a', defaultValue: 'jane@example.com' }], { a: 'nobody' })).toEqual([]);
    expect(found([{ name: 'a' }], { a: '07700 900123' }).map(({ words }) => words)).toEqual(['07700 900123']);
  });

  it('are the words of a choice, and never a tick', () => {
    const options = [{ value: '1', label: 'Jane Example' }];
    const fields = [
      { name: 'a', type: 'combo' as const, defaultValue: '1', options },
      { name: 'b', type: 'list' as const, defaultValue: ['1', 'Jane'], options },
      { name: 'c', type: 'checkbox' as const, defaultValue: true },
    ];
    expect(found(fields, {}, ['jane']).map(({ words, parts }) => [words, parts[0].lineId])).toEqual([
      ['Jane', 'f'],
      ['Jane', 'f'],
      ['Jane', 'f'],
    ]);
  });
});

describe('a page of a very long line', () => {
  it('is searched in a moment', () => {
    const text = pageOf(exact('jane@example.com, 07700 900123; '.repeat(12_800), 0, 200, 5));
    expect(workOf(() => expect(findingsOn({ pageId: 'p1', text }, {}, NO_WORDS)).toHaveLength(25_600))).toBeLessThan(4000);
  });
});
