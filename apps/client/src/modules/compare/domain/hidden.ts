//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { worthOf } from './match';
////////////////////////////////////////////////////////////////////////////////////////??

/** Stands in the text of the open document where something is redacted. */
export const COVERED = '\u0000';
/** What is quoted for it, and for what the other document has there. */
export const COVERED_TEXT = '[redacted]';

let open: (hidden: Hidden) => string;

/**
 * How a word is spelled that lies under a redaction. It is held against the words of the other document, and that is all
 * that can be done with it: nothing in this file gives it to anybody, and written into a text it says that it is redacted.
 */
export class Hidden {
  readonly #key: string;

  constructor(key: string) {
    this.#key = key;
  }

  static {
    open = hidden => hidden.#key;
  }

  /** How many there are of them says how much it holds together. */
  get letters(): number {
    return this.#key.length;
  }

  /** Whether it is more than a mark. In a font that does not say what its letters are nobody can tell, but for one alone. */
  get isWordy(): boolean {
    return isWordy(this.#key) || (this.#key.length > 1 && UNKNOWN.test(this.#key));
  }

  toString(): string {
    return COVERED_TEXT;
  }

  toJSON(): string {
    return COVERED_TEXT;
  }
}

/** A word by what it is compared by, which for a hidden one is not in `key`. */
export interface Spelled {
  readonly key: string;
  readonly hidden?: Hidden;
  /** Whether a space or a new row is before it. */
  readonly spaced: boolean;
  /** Which part of its row it is in. */
  readonly cell?: number;
}

/** Stands for a letter that nobody knows. */
const UNKNOWN = /[\p{Co}\p{Cn}\uFFFD]/u;
const spellingOf = ({ key, hidden }: Pick<Spelled, 'key' | 'hidden'>): string => (hidden ? open(hidden) : key);

/** Numbers for words, for as long as two documents are matched: the same for the same word, also when it is hidden. */
export class Names {
  readonly #numbers = new Map<string, number>();
  readonly #worth: number[] = [];

  #add(worth: number): number {
    this.#worth.push(worth);
    return this.#worth.length - 1;
  }

  of(word: Pick<Spelled, 'key' | 'hidden'>): number {
    const key = spellingOf(word);
    // Something is redacted that has no words, so nothing is known of it and it is like nothing else.
    if (key === COVERED) return this.#add(0);
    const known = this.#numbers.get(key) ?? this.#add(worthOf(key));
    this.#numbers.set(key, known);
    return known;
  }

  /** How much it says when both have it. */
  worth(name: number): number {
    return this.#worth[name];
  }

  /** The word that these are the two parts of, at the end of a row and at the beginning of the next, when either document has it whole. */
  whole(start: Spelled, hyphen: Spelled, rest: Spelled): (Pick<Spelled, 'key' | 'hidden'> & { hasHyphen: boolean }) | null {
    const [first, mark, last] = [start, hyphen, rest].map(spellingOf);
    if (mark !== '-' || !/[\p{L}\p{N}]/u.test(first) || !/^\p{L}/u.test(last)) return null;
    const key = [`${first}-${last}`, first + last].find(one => this.#numbers.has(one));
    if (key === undefined) return null;
    const hasHyphen = key !== first + last;
    return start.hidden || hyphen.hidden || rest.hidden ? { key: COVERED, hidden: new Hidden(key), hasHyphen } : { key, hasHyphen };
  }
}

/** A word without its accents, marks and capitals. Only in capitals "ß" is what others write for it. */
const bare = (key: string): string =>
  key
    .normalize('NFKD')
    .toUpperCase()
    .toLowerCase()
    .replaceAll('ς', 'σ')
    .replace(/[^\p{L}\p{N}]/gu, '');

const PENCE = /[.,]\p{N}{2}$/u;
const SUM = /^[^\p{L}\p{N}]*(\p{N}+|\p{N}{1,3}(?:[.,'’]\p{N}{3})+)[.,](\p{N}{1,2})[^\p{L}\p{N}]*$/u;

/** A word as it is looked for elsewhere. "98.50" is the same as "98.5", and neither is 985: a sum keeps the point before its pence. */
const folded = (key: string): string => {
  const [, whole, pence] = SUM.exec(key) ?? [key, key, ''];
  const behind = pence.replace(/0+$/, '');
  return behind ? `${bare(whole)}.${behind}` : bare(whole);
};

/**
 * The figures in a word: a sum with and without what is behind its point, and the parts of a date or of a number with strokes
 * in it. All of them without their marks as well, because a time or a date is written with one and with another.
 */
const figuresIn = (key: string): string[] =>
  [...key.matchAll(/\p{N}+(?:[^\p{L}\p{N}]\p{N}+)*/gu)].flatMap(([figure]) => {
    const [whole] = figure.split(PENCE);
    const parts = /[^\p{N}.,'’]|^\p{N}{1,2}\.\p{N}{1,2}\./u.test(figure) ? figure.split(/[^\p{N}]+/u).filter(part => part.length > 2) : [];
    return [folded(figure), bare(figure), ...(whole.length > 1 ? [bare(whole)] : []), ...parts];
  });

const isFigures = (part: string): boolean => /^\p{N}+$/u.test(part);
/** All of a word, and each name in it, as in an address or a double name. */
const namesIn = (key: string): string[] => [folded(key), ...(/\p{L}/u.test(key) ? key.split(/[^\p{L}\p{M}\p{N}]+/u).map(folded) : [])];

/** What a word tells by itself: all of it, and each name and figure in it. */
const tellingIn = (key: string): string[] => {
  const [word, ...parts] = namesIn(key);
  return [...new Set([word, ...parts.filter(part => part.length > (isFigures(part) ? 2 : 1)), ...figuresIn(key)])];
};

/**
 * What is no secret when this word can be read: its names and its sum, and not each figure in it. "12/750" does not say that
 * something is 750, nor does "1,250.50" say that something is 1,250.
 */
const shownIn = (key: string): string[] => {
  const [word, ...parts] = namesIn(key);
  return [...new Set([word, ...parts.filter(part => part.length > 1 && !isFigures(part))])];
};

/** So many letters more has a name in one of its cases, and never as many as the name itself. */
const ENDING = 3;

/** The same word without the letters that some languages put before it or behind it. */
const withoutEndings = (word: string): string[] => {
  const letters = [...word];
  const isGrown = /^\p{Lo}/u.test(word) ? ENDING : 0;
  const found: string[] = [];
  for (let from = 0; from <= isGrown; from += 1)
    for (let less = from ? 0 : 1; from + less <= Math.min(ENDING, letters.length - from - less - 2); less += 1) {
      const cut = [...letters.slice(0, from), ...letters.slice(letters.length - less)];
      if (cut.every(letter => /\p{L}/u.test(letter))) found.push(letters.slice(from, letters.length - less).join(''));
    }
  return found;
};

/** Whether it may be a part of a name or a sum: "John Smith" tells something also where John is known, and Smith. */
export const isNameLike = (key: string): boolean => /^[\p{Lu}\p{Lt}\p{Lo}\p{N}]/u.test(key);
const isWordy = (key: string): boolean => /[\p{L}\p{N}]/u.test(key);
/** So many words that follow each other are looked for together, and so many when there are figures among the first: an account is written in up to nine groups. */
const TOGETHER = [2, 3, 4];
const IN_GROUPS = [...TOGETHER, 5, 6, 7, 8, 9];
/** From so many letters on they are looked for in one piece as well, and a sum in groups of three figures from its first thousand on. */
const IN_ONE = { letters: 5, figures: 4 };

/** Words that follow each other in one piece, `all`, and what is looked for of it: that, and a sum also without its pence. */
const inOnePiece = (words: readonly Said[]): { all: string; pieces: string[] } => {
  const all = words.map(({ word }) => word).join('');
  const [first, ...groups] = words.map(({ key }, i) => (i === words.length - 1 ? key.replace(PENCE, '') : key));
  const isSum = isFigures(first) && groups.every(group => /^\p{N}{3}$/u.test(group));
  const sum = isSum ? first + groups.join('') : '';
  return { all, pieces: [...(all.length < IN_ONE.letters ? [] : [all]), ...(sum.length < IN_ONE.figures ? [] : [sum])] };
};

/** Whether they are read as one: two numbers in cells beside each other, as a count and a price, are no sum. */
const isOneThing = (words: readonly Said[]): boolean => words.some(({ word }) => /\p{L}/u.test(word)) || words.every(({ cell }) => cell === words[0].cell);

/** So many words from one place on, as they are and in one piece. */
interface Group {
  name: string;
  all: string;
  pieces: string[];
  count: number;
  isOne: boolean;
}

interface Said {
  place: number;
  key: string;
  word: string;
  isHidden: boolean;
  /** Whether a hyphen at the end of the row parts it from the next. */
  isParted: boolean;
  /** Whether what comes after it stood somewhere else. */
  isLast: boolean;
  cell?: number;
}

/** What is said word by word, without the marks between the words. */
const saidIn = (words: readonly Spelled[], isHidden: (place: number) => boolean): Said[] =>
  words.flatMap((own, place) => {
    const key = spellingOf(own);
    if (!isWordy(key)) return [];
    const [mark, next] = [words[place + 1], words[place + 2]];
    const isParted = mark?.spaced === false && next?.spaced === true && spellingOf(mark) === '-';
    return [{ place, key, word: folded(key), isHidden: isHidden(place), isParted, isLast: false, cell: own.cell }];
  });

/** So many that follow each other in a hidden passage and in the other document say that it is the same passage. */
const ALIKE = 3;

/** So many words are gone through before whoever asked may rest. */
const STEPS = 2000;

/**
 * Finds the places in the other document that have a few words in a row in common with one of these hidden passages, though
 * the rest of it was changed. Words that the open document shows elsewhere in that order tell nothing.
 */
export function* saidAlike(own: readonly Spelled[], others: readonly Spelled[], passages: readonly (readonly number[])[]): Generator<void, [number, number][]> {
  const nameAt = (said: readonly Said[], i: number): string | null =>
    i + ALIKE > said.length
      ? null
      : said
          .slice(i, i + ALIKE)
          .map(({ word }) => word)
          .join(' ');
  const known = new Map<string, number>();
  for (const [n, places] of passages.entries()) {
    const said = saidIn(
      places.map(place => own[place]),
      () => true,
    );
    for (const i of said.keys()) {
      const name = nameAt(said, i);
      if (name) known.set(name, n);
    }
  }
  const found: [number, number][] = [];
  if (!known.size) return found;
  yield;
  const shown = saidIn(own, i => own[i].hidden !== undefined);
  for (const i of shown.keys()) {
    if (i % STEPS === STEPS - 1) yield;
    const name = shown.slice(i, i + ALIKE).some(({ isHidden }) => isHidden) ? null : nameAt(shown, i);
    if (name) known.delete(name);
  }
  yield;
  const said = saidIn(others, () => false);
  for (const [i, { place }] of said.entries()) {
    if (i % STEPS === STEPS - 1) yield;
    const passage = known.get(nameAt(said, i) ?? '');
    if (passage !== undefined) found.push([place, passage]);
  }
  return found;
}

/**
 * Finds where the other document says again what is hidden, whatever stands around it: in the foot of a page that the open
 * one does not have, or in another sentence. A word that the open document shows elsewhere tells nothing by itself, and
 * "the" and "of" are nearly always among those. `isHidden` says which words of the other are known to be hidden, and what
 * they say is hidden wherever they say it. The words of the open one come in as many pieces as there are that do not follow
 * each other.
 */
export function* saidAgain(
  own: readonly (readonly Spelled[])[],
  others: readonly Spelled[],
  isHidden: (place: number) => boolean,
): Generator<void, Set<number>> {
  const one = own.flatMap(words => saidIn(words, i => words[i].hidden !== undefined).map((said, i, { length }) => ({ ...said, isLast: i === length - 1 })));
  const other = saidIn(others, isHidden);
  yield;
  const telling = new Set<string>();
  const together = new Set<string>();
  const passages = new Set<string>();
  const groupsAt = (said: readonly Said[], i: number, isMeant: (word: Said) => boolean): Group[] => {
    const isInGroups = said.slice(i, i + 3).filter(({ word }) => /\p{N}/u.test(word)).length > 1;
    return (isInGroups ? IN_GROUPS : TOGETHER).flatMap(count => {
      const words = said.slice(i, i + count);
      if (words.length < count || !words.every((word, n) => isMeant(word) && !(word.isLast && n + 1 < count))) return [];
      return [{ name: words.map(({ word }) => word).join(' '), ...inOnePiece(words), count, isOne: isOneThing(words) }];
    });
  };
  for (const said of [one, other]) {
    let open: string[] = [];
    for (const [i, { key, word, isHidden: isOne, isParted, isLast }] of said.entries()) {
      if (i % STEPS === STEPS - 1) yield;
      const goesOn = !isLast && Boolean(said[i + 1]?.isHidden);
      if (isOne) {
        // A single figure in a word, as in "A4", says nothing of it.
        for (const name of tellingIn(key)) if (name === word || !/^\p{N}$/u.test(name)) telling.add(name);
        for (const { name, pieces } of groupsAt(said, i, own => own.isHidden && isNameLike(own.key))) {
          together.add(name);
          for (const piece of pieces) telling.add(piece);
        }
        if (isParted && goesOn) telling.add(word + said[i + 1].word);
        open.push(word);
      }
      if (isOne && goesOn) continue;
      if (open.length > 1) passages.add(open.join(' '));
      open = [];
    }
  }
  const shown = new Set<string>();
  for (const [i, { key, isHidden: isOne }] of one.entries()) {
    if (i % STEPS === STEPS - 1) yield;
    if (isOne) continue;
    for (const name of shownIn(key)) {
      shown.add(name);
      telling.delete(name);
    }
    if (telling.size || together.size)
      for (const { name, all, pieces, isOne: isWhole } of groupsAt(one, i, own => !own.isHidden)) {
        if (!isWhole) continue;
        together.delete(name);
        // With its pence, if it has any: "1 250,50" does not say that something is 1,250.
        if (pieces.includes(all) && telling.delete(all)) shown.add(all);
      }
  }
  // "Smith" tells something also where "Smiths" is what is hidden.
  const stems = new Set([...telling].flatMap(withoutEndings).filter(stem => !shown.has(stem)));
  const text = ` ${one.map(({ word, isHidden: isOne, isLast }) => (isOne ? '\n' : word) + (isLast ? ' \n' : '')).join(' ')} `;

  const again = new Set<number>();
  const found = (i: number, count: number): void => {
    for (const { place } of other.slice(i, i + count)) again.add(place);
  };
  const starts = new Map<string, string[]>();
  for (const passage of passages) {
    if (text.includes(` ${passage} `)) continue;
    const start = passage.slice(0, passage.indexOf(' '));
    starts.set(start, [...(starts.get(start) ?? []), passage]);
  }
  yield;
  for (const [i, { key, word }] of other.entries()) {
    if (i % STEPS === STEPS - 1) yield;
    // A word that the open document shows as a whole may be shown.
    if (
      !shown.has(word) &&
      tellingIn(key).some(name => telling.has(name) || stems.has(name) || (!shown.has(name) && withoutEndings(name).some(less => telling.has(less))))
    )
      found(i, 1);
    if (telling.size || together.size)
      for (const { name, all, pieces, count } of groupsAt(other, i, () => true))
        if (together.has(name) || (!shown.has(all) && pieces.some(piece => telling.has(piece)))) found(i, count);
    for (const passage of starts.get(word) ?? []) {
      const { length: count } = passage.split(' ');
      if (
        other
          .slice(i, i + count)
          .map(said => said.word)
          .join(' ') === passage
      )
        found(i, count);
    }
  }
  return again;
}
