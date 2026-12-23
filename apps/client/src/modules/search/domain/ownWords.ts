//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Place } from './digitGroups';
import { BREAK, GAP, plainText, SEAM } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

/** One letter alone would be found everywhere. */
const SHORTEST = 2;
const LONGEST = 200;

/** What somebody typed as a list: one on each line. */
export const wordsOf = (typed: string): string[] => [
  ...new Set(
    typed
      .split('\n')
      .map(line => line.trim().replace(/\s+/g, ' ').slice(0, LONGEST))
      .filter(line => line.length >= SHORTEST),
  ),
];

/** Without capitals. A sigma at the end of a word is the one inside it. */
const folded = (text: string): string => text.toLowerCase().replaceAll('ς', 'σ');

const isWordCharacter = (character: string | undefined): boolean => !!character && /[\p{L}\p{N}_]/u.test(character);
const isSpace = (character: string): boolean => character === ' ' || character === GAP || character === BREAK;

/** Where the word ends that begins here, or nothing when it does not. A row may end in the middle of it, with a hyphen or without. */
const endOf = (text: string, word: string, from: number): number | undefined => {
  let at = from;
  for (let i = 0; i < word.length; i += 1) {
    if (word[i] === ' ') {
      const start = at;
      while (at < text.length && (isSpace(text[at]) || text[at] === SEAM)) at += 1;
      if (at === start) return undefined;
      continue;
    }
    if (i && text[at] === '-' && text[at + 1] === BREAK && word[i] !== '-') at += 2;
    while (i && text[at] !== word[i] && (text[at] === BREAK || text[at] === GAP || text[at] === SEAM)) at += 1;
    if (text[at] !== word[i]) return undefined;
    at += 1;
  }
  return at;
};

/** Every place where one of these words stands, in capitals or not, with its accents or without. */
export const ownWords = (text: string, words: readonly string[], { wholeWord = false } = {}): Place[] => {
  const searched = folded(text);
  return words.flatMap(typed => {
    const word = folded(plainText(typed));
    const found: Place[] = [];
    if (!word.trim()) return found;
    for (let from = searched.indexOf(word[0]); from >= 0; from = searched.indexOf(word[0], from + 1)) {
      const to = endOf(searched, word, from);
      if (to === undefined || (wholeWord && (isWordCharacter(searched[from - 1]) || isWordCharacter(searched[to])))) continue;
      found.push({ from, to });
      from = to - 1;
    }
    return found;
  });
};
