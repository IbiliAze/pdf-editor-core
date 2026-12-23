////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { describe, expect, it } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { finish, paragraph, sheet, type Line } from '../../../test/comparing';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { pairPages } from './pairing';
import { ELSEWISE } from './found';
import { findText } from './textChanges';
import type { PageRead } from './word';
import { tellWords } from './wordChanges';
////////////////////////////////////////////////////////////////////////////////////////??

/** The same numbers every time, so that what fails once fails again. */
const dice = (seed: number) => {
  let state = seed;
  return (below: number): number => {
    state = (state * 48_271) % 2_147_483_647;
    return state % below;
  };
};
const ENGLISH =
  'the a of tenant landlord rent house pays keeps within each quarter garden roof repairs writing notice month account transfer deposit annual report revenue growth margin market service agreement liability not may shall must before after 30 60 1,200 85'.split(
    ' ',
  );
const HEBREW =
  'את של הדייר בעל הבית שכר דירה משלם שומר בתוך כל רבעון גינה גג תיקונים בכתב הודעה חודש חשבון העברה פיקדון שנתי דוח לא רשאי חייב לפני אחרי 30 60 1,200 85'.split(
    ' ',
  );
const HEAD = 'Agreement for the house and the garden';
const FOOT = 'Draft for reading, page';

interface Sheet {
  letters: number;
  rows: number;
  columns: number;
  isFromRight: boolean;
}

/** Lays paragraphs out on pages, each with a title at its head and its number at its foot. */
const laidOut = (texts: readonly string[], { letters, rows, columns, isFromRight }: Sheet): PageRead[] => {
  const all = texts.flatMap((text, i) => [...(i ? [''] : []), ...paragraph(text, { letters }).map(([row]) => row)]);
  // A file has every row from its left end, whichever way it is read.
  const drawn = (row: string): string =>
    isFromRight
      ? row
          .split(' ')
          .reverse()
          .map(word => (/\p{L}/u.test(word) ? [...word].reverse().join('') : word.replace(/^(.*)\.$/, '.$1')))
          .join(' ')
      : row;
  const lines = all.map((row, i): Line => {
    const column = Math.floor((i % (rows * columns)) / rows);
    const width = 5 * letters;
    const left = 50 + (isFromRight ? columns - 1 - column : column) * (width + 40);
    return [drawn(row), isFromRight ? left + width - 5 * row.length : left, 80 + (i % rows) * 14];
  });
  const onPage = rows * columns;
  return Array.from({ length: Math.ceil(all.length / onPage) }, (_, page) =>
    sheet([[HEAD, 50, 30], ...lines.slice(page * onPage, (page + 1) * onPage).filter(([row]) => row), [`${FOOT} ${page + 1}`, 50, 770]]),
  );
};

/** Documents that somebody worked on: words put in, taken out and changed, and paragraphs that were moved. */
const versions = (seed: number, { columns = 1, isFromRight = false } = {}) => {
  const roll = dice(seed);
  const vocabulary = isFromRight ? HEBREW : ENGLISH;
  const texts = Array.from({ length: 4 + roll(20) }, () => `${Array.from({ length: 8 + roll(50) }, () => vocabulary[roll(vocabulary.length)]).join(' ')}.`);
  const others = texts.map(text => text.split(' '));
  const edits = roll(8);
  for (let n = 0; n < edits; n += 1) {
    const text = others[roll(others.length)];
    const at = roll(text.length);
    const kind = roll(4);
    const word = isFromRight ? `חדש${n}` : `new${n}`;
    if (kind === 0) text.splice(at, 1);
    else if (kind === 1) text.splice(at, 0, word);
    else if (kind === 2) text[at] = word;
    else others.splice(roll(others.length), 0, ...others.splice(roll(others.length), 1));
  }
  const onSheet = (): Sheet => ({ letters: Math.floor((60 + roll(30)) / columns), rows: 30 + roll(14), columns, isFromRight });
  return {
    edits,
    a: laidOut(
      others.map(words => words.join(' ')),
      onSheet(),
    ),
    b: laidOut(texts, onSheet()),
  };
};

const LAYOUTS = [
  ['rows', {}],
  ['two columns', { columns: 2 }],
  ['Hebrew', { isFromRight: true }],
  ['two columns of Hebrew', { columns: 2, isFromRight: true }],
] as const;
/** More of them can be asked for by hand, and thousands were. */
const SEEDS = Array.from({ length: Number(process.env.VERSIONS ?? 25) }, (_, i) => i + 1);
/** So much more than was done may be told, as when a paragraph that was moved is told as two. */
const MORE = 4;

describe('whatever was done to a document', () => {
  it.each(LAYOUTS)('tells every word that is not the same on both, and calls none the same that is not, in %s', (_name, layout) => {
    for (const seed of SEEDS) {
      const { a, b, edits } = versions(seed, layout);
      const pairs = finish(pairPages(a, b));
      const found = finish(findText(a, b, pairs));
      const { changes, alone } = finish(tellWords(found, pairs, a, b));
      const at = `version ${seed}`;

      // What is taken for the same is the same, and each word once.
      for (const [i, j] of found.ofA.entries()) if (j >= 0) expect([found.a.words[i].key, found.ofB[j]], at).toEqual([found.b.words[j].key, i]);

      // What is in another order is told as moved.
      const moved = new Set(found.moves.flatMap(move => move.a));
      const isOnMovedPage = (page: number): boolean => pairs.some(pair => pair.a === page && pair.moved);
      let last = -1;
      for (const [i, j] of found.ofA.subarray(0, found.a.edge).entries()) {
        if (j < 0 || moved.has(i) || isOnMovedPage(found.a.pages[i])) continue;
        expect(j, `${at}: ${found.a.words[i].text}`).toBeGreaterThan(last);
        last = j;
      }

      // Every other word is in a change.
      const numbers = changes.filter(({ kind }) => kind === 'numbers').length;
      const told = { a: new Set(changes.flatMap(({ words }) => words?.a ?? [])), b: new Set(changes.flatMap(({ words }) => words?.b ?? [])) };
      for (const [side, others] of [['a', found.ofA] as const, ['b', found.ofB] as const]) {
        for (const [i, other] of others.entries()) {
          if (other >= 0) continue;
          const word = found[side].words[i];
          const row = pairs.findIndex(pair => pair[side] === found[side].pages[i]);
          const isEdge = i >= found[side].edge;
          // The head of one page more is the one that the others have.
          if (other === ELSEWISE) expect([isEdge, pairs[row].a === null || pairs[row].b === null], at).toEqual([true, true]);
          else if (!alone.has(row) && !(numbers && isEdge && /^\d+$/.test(word.key))) expect(told[side].has(i), `${at}: ${side} ${word.text}`).toBe(true);
        }
      }
      // And not much more is told than was done: nothing, where nothing was.
      expect(changes.length - numbers, at).toBeLessThanOrEqual(edits && edits + MORE);
    }
  });
});
