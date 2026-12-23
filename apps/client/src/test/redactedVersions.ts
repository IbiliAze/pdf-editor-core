////////////////////////////////////////////////////////////////////////////////////??TEST
import { sheet, type Line } from './comparing';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../modules/document/domain';
import type { PageRead } from '../modules/compare/domain/word';
////////////////////////////////////////////////////////////////////////////////////////??

/** The same numbers every time, so that what fails once fails again. */
export const dice = (seed: number) => {
  let state = seed;
  return (below: number): number => {
    state = (state * 48_271) % 2_147_483_647;
    return state % below;
  };
};
type Roll = ReturnType<typeof dice>;

export const ENGLISH =
  'the a of tenant landlord rent house pays keeps within each quarter garden roof repairs writing notice month account transfer deposit annual report revenue growth margin market service agreement liability not may shall must before after 30 60 1,200 85'.split(
    ' ',
  );
export const HEBREW =
  'את של הדייר בעל הבית שכר דירה משלם שומר בתוך כל רבעון גינה גג תיקונים בכתב הודעה חודש חשבון העברה פיקדון שנתי דוח לא רשאי חייב לפני אחרי 30 60 1,200 85'.split(
    ' ',
  );

/** Words that stand under redactions and nowhere else, so that one of them in the list is one that was given away. */
const SECRETS = 'Zqarn Zqeld Zqomberg zqint Zqovale-Zqip 98,417 Zqai ZQ/9841 zqern@zqost.example 98.5 Zqu Zqarnsen'.split(' ');
const HEBREW_SECRETS = 'ףףאבן ףףברק ףףגלים ףףדן 98,417 ףףהר-ףףים ףףון 98.5 ףףטל'.split(' ');
export const SECRET = /zq|98|ףף/i;

/** The same as somebody else writes it: a sum with its pence, with its currency or in groups, and a name without its ending. */
const otherwise = (text: string): string[] =>
  /^\p{N}+,\p{N}+$/u.test(text) ? [`${text}.00`, `GBP${text}`, text.replace(',', ' ')] : /^\p{L}{5,}$/u.test(text) ? [text.slice(0, -1)] : [];

export interface Token {
  text: string;
  /** With nothing between it and the one before. */
  isGlued?: boolean;
  /** In a table it is in the same cell as the one after it. */
  isBeside?: boolean;
  isHidden?: boolean;
}

interface Paper {
  letters: number;
  rows: number;
  columns: number;
  isFromRight: boolean;
  isTable: boolean;
}

interface Put extends Token {
  x: number;
  y: number;
}

const WIDE = 5;
const HIGH = 14;
/** A row of a table has so many cells, each for so many words and letters. */
const CELLS = 3;
const CELL = { words: 2, letters: 56 };

/** The same as rows of a table, with a few words in each cell. */
const inCells = (texts: readonly (readonly Token[])[], { rows }: Paper): Put[][] => {
  const pages: Put[][] = [];
  let row = 0;
  for (const text of texts) {
    let [cell, words, used] = [0, 0, 0];
    for (const token of text) {
      if (!token.isGlued && words === CELL.words) [cell, words, used] = [cell + 1, 0, 0];
      if (cell === CELLS) [cell, row] = [0, row + 1];
      if (used && !token.isGlued) used += 1;
      const page = Math.floor(row / rows);
      pages[page] = [...(pages[page] ?? []), { ...token, x: 50 + WIDE * (CELL.letters * cell + used), y: 80 + (row % rows) * HIGH }];
      used += token.text.length;
      words += token.isGlued || token.isBeside ? 0 : 1;
    }
    row += 1;
  }
  return pages;
};

/** Puts paragraphs on pages, each token at its place. */
const placed = (texts: readonly (readonly Token[])[], paper: Paper): Put[][] => {
  const { letters, rows, columns, isFromRight, isTable } = paper;
  if (isTable) return inCells(texts, paper);
  const all: Token[][] = [];
  for (const [i, text] of texts.entries()) {
    if (i) all.push([]);
    let row: Token[] = [];
    let used = 0;
    for (const token of text) {
      if (!token.isGlued && used && used + 1 + token.text.length > letters) {
        all.push(row);
        [row, used] = [[], 0];
      }
      used += token.text.length + (used && !token.isGlued ? 1 : 0);
      row.push(token);
    }
    all.push(row);
  }
  const onPage = rows * columns;
  return Array.from({ length: Math.ceil(all.length / onPage) }, (_, page) =>
    all.slice(page * onPage, (page + 1) * onPage).flatMap((row, i) => {
      const column = Math.floor(i / rows);
      const left = 50 + (isFromRight ? columns - 1 - column : column) * (WIDE * letters + 40);
      let at = 0;
      return row.map((token, n): Put => {
        if (n && !token.isGlued) at += 1;
        const width = token.text.length;
        const x = left + WIDE * (isFromRight ? letters - at - width : at);
        at += width;
        return { ...token, x, y: 80 + (i % rows) * HIGH };
      });
    }),
  );
};

/** As a file has it: the letters of Hebrew from the left, as they are drawn. */
const drawn = ({ text, x, y }: Put): Line => [/\p{Script=Hebrew}/u.test(text) ? [...text].reverse().join('') : text, x, y];

const areaOf = ({ text, x, y }: Put): Rect => ({ x: x - 3, y: y - 10, w: WIDE * text.length + 6, h: HIGH + 1 });

const written = (pages: readonly (readonly Put[])[], isRedacted: boolean): PageRead[] =>
  pages.map(tokens => {
    const isUnder = ({ isHidden }: Put): boolean => isRedacted && Boolean(isHidden);
    return sheet(
      tokens.filter(token => !isUnder(token)).map(drawn),
      isRedacted ? { redactions: tokens.filter(isUnder).map(areaOf), hidden: tokens.filter(isUnder).map(drawn) } : {},
    );
  });

export interface Versions {
  /** The open document, with redactions, and the other file, without them. */
  a: PageRead[];
  b: PageRead[];
  /** The open document as it was before anything was redacted in it. */
  bare: PageRead[];
  /** What was done, for whoever looks at a version that fails. */
  done: string[];
}

export interface Way {
  columns?: number;
  isFromRight?: boolean;
  isTable?: boolean;
  /** Only what is under the redactions is changed. */
  isOnlySecrets?: boolean;
  /** What is redacted is at the beginning, and what else is changed is not beside it. */
  isApart?: boolean;
}
/** So many paragraphs are at the beginning, and one more is the same in both. */
const FIRST = 2;

/**
 * Two documents of which one is redacted: words, ends of sentences, paragraphs, pages and feet. Between them words were
 * changed, put in and taken out, paragraphs moved and put in, and what is under the redactions was changed as well.
 */
export const redactedVersions = (
  seed: number,
  { columns = 1, isFromRight = false, isTable = false, isOnlySecrets = false, isApart = false }: Way = {},
): Versions => {
  const roll: Roll = dice(seed);
  for (let n = 0; n < 5; n += 1) roll(7);
  const [vocabulary, secrets] = isFromRight ? [HEBREW, HEBREW_SECRETS] : [ENGLISH, SECRETS];
  const pick = <T>(from: readonly T[]): T => from[roll(from.length)];
  const done: string[] = [];
  const plain = (count: number): Token[] => Array.from({ length: count }, () => ({ text: pick(vocabulary) }));
  const stop = (): Token => ({ text: '.', isGlued: true });
  const secret = (): Token => ({ text: pick(secrets), isHidden: true });
  /** A name, or a sentence of names with little words between them. */
  const passage = (count: number): Token[] =>
    Array.from({ length: count }, (_, i) => [
      ...(i && !roll(3) ? [vocabulary[2], vocabulary[0]].map((text): Token => ({ text, isHidden: true })) : []),
      secret(),
    ]).flat();

  const paragraph = (): Token[] => [...plain(8 + roll(30)), stop(), ...(roll(2) ? [...plain(5 + roll(12)), stop()] : [])];
  const texts: Token[][] = Array.from({ length: (isApart ? FIRST + 4 : 4) + roll(14) }, paragraph);
  for (let n = 1 + roll(4); n; n -= 1) {
    const text = pick(isApart ? texts.slice(0, FIRST) : texts);
    const kind = roll(4);
    if (kind === 0) {
      // A paragraph as a whole, whose ordinary words are hidden with it.
      const own = passage(2 + roll(8));
      text.splice(0, text.length, ...plain(roll(6)).map(token => ({ ...token, isHidden: true })), ...own, { ...stop(), isHidden: true });
    } else if (kind === 1) {
      const end = text.findIndex(({ isGlued }) => isGlued);
      text.splice(end, 0, ...passage(1 + roll(4)));
      const last = text.findIndex(({ isGlued }) => isGlued);
      if (roll(2)) text[last] = { ...text[last], isHidden: true };
    } else {
      let at = roll(text.length);
      while (text[at]?.isGlued) at += 1;
      text.splice(at, 0, ...passage(1 + roll(3)));
    }
  }
  const foot = roll(3) ? null : passage(1 + roll(2));
  const copy = (): Token[][] => texts.map(text => text.map(token => ({ ...token })));
  const [now, before] = [copy(), copy()];
  let footBefore = foot;
  const hasSecret = (text: readonly Token[]): boolean => text.some(({ isHidden }) => isHidden);

  const edits = isOnlySecrets ? 0 : roll(8);
  const kept = isApart ? FIRST + 1 : 0;
  for (let n = 0; n < edits; n += 1) {
    // Either of the two may be the one that was worked on.
    const own = roll(2) ? now : before;
    const name = own === now ? 'now' : 'before';
    const text = pick(own.slice(kept));
    const place = (more = 0): number => kept + roll(own.length - kept + more);
    const open = text.flatMap(({ isHidden, isGlued }, i) => (isHidden || isGlued ? [] : [i]));
    const kind = roll(7);
    if (kind === 3) {
      own.splice(place(), 0, ...own.splice(place(), 1));
      done.push(`${name}: moved`);
    } else if (kind === 4) {
      const words = Array.from({ length: 10 + roll(40) }, (_, i): Token => ({ text: `${pick(vocabulary)}${isFromRight ? 'ש' : 'en'}${i % 7}` }));
      own.splice(place(1), 0, roll(3) ? [...words, stop()] : words);
      done.push(`${name}: paragraph`);
    } else if (kind === 5) {
      const free = own.findIndex((one, i) => i >= kept && !hasSecret(one));
      if (free < 0 || own.length < kept + 3) continue;
      own.splice(free, 1);
      done.push(`${name}: paragraph out`);
    } else if (open.length) {
      const at = pick(open);
      const word = { text: `${isFromRight ? 'חדש' : 'new'}${n}` };
      if (kind === 0) text.splice(at, 1);
      else if (kind === 1) text.splice(at, 0, word);
      else text[at] = word;
      done.push(`${name}: word ${text[at]?.text}`);
    }
  }
  /** What is under the redactions is something else in the other file. */
  for (let n = roll(4); n; n -= 1) {
    const text = pick(before);
    const own = text.flatMap(({ text: said, isHidden }, i) => (isHidden && SECRET.test(said) ? [i] : []));
    if (!own.length) continue;
    // Of a paragraph with nothing to know it by some of it stays.
    const least = text.every(({ isHidden }) => isHidden) ? Math.ceil(own.length / 2) : 0;
    const changed = own.filter(() => roll(2)).slice(0, own.length - least);
    for (const at of changed) text[at] = { ...secret(), isBeside: text[at].isBeside };
    if (changed.length && !roll(4)) text.splice(changed[0], 0, { ...secret(), isBeside: true });
    done.push(`secret of ${changed.length}`);
  }
  if (foot && !roll(3)) {
    footBefore = passage(foot.length);
    done.push('foot');
  }
  // And it is said again elsewhere, in words that nobody covered, because the open document does not have them.
  const said = [...before.flat(), ...(footBefore ?? [])].filter(({ text, isHidden }) => isHidden && SECRET.test(text));
  if (!isOnlySecrets && !isApart && said.length && !roll(2)) {
    const { text } = pick(said);
    const shape = pick([text, text.toUpperCase(), `${text}’s`, ...otherwise(text)]);
    const own = pick(before.filter(one => !one.every(({ isHidden }) => isHidden)).concat([before[0]]));
    own.splice(roll(own.length), 0, ...shape.split(' ').map((part): Token => ({ text: part })));
    done.push(`again: ${shape}`);
  }

  const paper = (): Paper => ({ letters: Math.floor((60 + roll(30)) / columns), rows: 24 + roll(20), columns, isFromRight, isTable });
  const spread = (all: readonly Token[][], last: readonly Token[] | null, own: Paper): Put[][] => {
    const pages = placed(
      all.filter(({ length }) => length),
      own,
    );
    if (!last) return pages;
    return pages.map((tokens, page) => {
      let x = 50;
      const row = [...last, { text: `${page + 1}` }].map((token): Put => {
        const put = { ...token, x, y: 770 };
        x += WIDE * (token.text.length + 1);
        return put;
      });
      return [...tokens, ...row];
    });
  };
  const own = paper();
  const pages = spread(now, foot, own);
  if (!isApart && !roll(5)) {
    const page = roll(pages.length);
    pages[page] = pages[page].map(token => ({ ...token, isHidden: true }));
    done.push(`page ${page + 1} hidden`);
  }
  return { a: written(pages, true), b: written(spread(before, footBefore, isOnlySecrets ? own : paper()), false), bare: written(pages, false), done };
};
