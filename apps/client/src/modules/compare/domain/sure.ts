//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Work } from './found';
import type { Flow } from './quote';
import { isWordy, lettersIn } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** So many words in a row that are the same are the same words. */
const MANY = { words: 4, letters: 14 };
/** And fewer when they stand only once in each document: a word of so many letters, or two that have so many together. */
const ONE = 4;
const TWO = 7;

/** How often each number is among these, and each two that follow each other. */
const countsOf = (names: readonly number[]): { one: Map<number, number>; two: Map<string, number> } => {
  const [one, two] = [new Map<number, number>(), new Map<string, number>()];
  for (const [i, name] of names.entries()) {
    one.set(name, (one.get(name) ?? 0) + 1);
    if (!i) continue;
    const both = `${names[i - 1]} ${name}`;
    two.set(both, (two.get(both) ?? 0) + 1);
  }
  return { one, two };
};

/** Whether these words are all of one cell in a row that has more of them. */
const isCell = ({ words, pages }: Flow, from: number, to: number): boolean => {
  const isInRow = (i: number): boolean => words[i]?.row === words[from].row && pages[i] === pages[from];
  const isInCell = (i: number): boolean => isInRow(i) && words[i].cell === words[from].cell;
  return isInCell(to) && !isInCell(from - 1) && !isInCell(to + 1) && (isInRow(from - 1) || isInRow(to + 1));
};

/**
 * Tells the words that were given to their others for certain from those that happen to be there. Where a name is hidden
 * and another one stands in its place, an "or" beside it may be found in the midst of the other name: what is around such
 * a word belongs to neither side of it.
 */
export const sureIn = ({ a, b, names, ofA }: Work): Uint8Array => {
  const isSure = new Uint8Array(ofA.length);
  const [own, other] = [countsOf(names.a), countsOf(names.b)];
  const isOnce = (i: number): boolean => own.one.get(names.a[i]) === 1 && other.one.get(names.a[i]) === 1;
  const isPairOnce = (i: number): boolean => {
    const both = `${names.a[i]} ${names.a[i + 1]}`;
    return own.two.get(both) === 1 && other.two.get(both) === 1;
  };
  for (let from = 0; from < ofA.length;) {
    let to = from;
    while (to + 1 < ofA.length && to + 1 !== a.edge && ofA[to] >= 0 && ofA[to + 1] === ofA[to] + 1) to += 1;
    if (ofA[from] >= 0) {
      const run = Array.from({ length: to - from + 1 }, (_, n) => from + n);
      const wordy = run.filter(i => isWordy(a.words[i]) || a.words[i].hidden);
      const letters = (places: readonly number[]): number => lettersIn(places.map(i => a.words[i]));
      const isMeant =
        (wordy.length >= MANY.words && letters(wordy) >= MANY.letters) ||
        wordy.some(i => letters([i]) >= ONE && isOnce(i)) ||
        wordy.some((i, n) => wordy[n + 1] === i + 1 && letters([i, i + 1]) >= TWO && isPairOnce(i)) ||
        (wordy.length > 0 && isCell(a, from, to) && isCell(b, ofA[from], ofA[to]));
      if (isMeant) isSure.fill(1, from, to + 1);
    }
    from = to + 1;
  }
  return isSure;
};
