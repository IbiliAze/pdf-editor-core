////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Match } from '../domain/match';
////////////////////////////////////////////////////////////////////////////////////////??

interface Search {
  matches: Match[];
  /** Which of them is being looked at. */
  index: number;
  /** What they were found with: the words, and how they had to match. */
  asked: string;
}

/** Every place where the words were found. */
export const useSearch = create<Search>()(() => ({ matches: [], index: 0, asked: '' }));

const isSame = (a: Match, b: Match): boolean => a.lineId === b.lineId && a.start === b.start;

/** Shows what is found now. While it is the same that is looked for, more pages were read, and the place is kept. */
export const showMatches = (matches: Match[], asked: string): void =>
  useSearch.setState(({ matches: before, index, asked: askedBefore }) => {
    if (asked !== askedBefore) return { matches, asked, index: 0 };
    const lookedAt = before.at(index);
    const again = lookedAt ? matches.findIndex(match => isSame(match, lookedAt)) : 0;
    return { matches, index: again >= 0 ? again : Math.max(0, Math.min(index, matches.length - 1)) };
  });
