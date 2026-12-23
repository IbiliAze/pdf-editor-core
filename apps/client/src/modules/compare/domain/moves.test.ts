////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { describe, expect, it } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { finish, sheet } from '../../../test/comparing';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { APART, IN_ORDER, NONE, ON_MOVED_PAGE, range, type Stretch, type Work } from './found';
import { Names } from './hidden';
import { findMoves } from './moves';
////////////////////////////////////////////////////////////////////////////////////////??

const ROW = 'Bicycles stand in the yard';
const COUNT = ROW.split(' ').length;

/** Two texts of these rows, each on a page of its own, with nothing found in common yet. */
const workOf = (a: string[], b: string[], stretches: Stretch[]): Work => {
  const flowOf = (rows: string[]) => {
    const pages = rows.map(row => sheet([[row, 50, 100]]).words);
    return { words: pages.flat(), pages: pages.flatMap((words, n) => words.map(() => n)), edge: pages.flat().length };
  };
  const [own, other] = [flowOf(a), flowOf(b)];
  const names = new Names();
  return {
    a: own,
    b: other,
    names: { a: own.words.map(word => names.of(word)), b: other.words.map(word => names.of(word)) },
    ofA: new Int32Array(own.words.length).fill(NONE),
    ofB: new Int32Array(other.words.length).fill(NONE),
    how: new Uint8Array(own.words.length),
    stretches,
    hunks: [],
    moves: [],
    spaced: [],
  };
};

describe('what was not matched at first, and has nothing between it and its place', () => {
  const all = range(0, COUNT);

  it('was not moved, on a page that stayed and on one that was moved itself', () => {
    for (const [stretch, how] of [
      [{ a: all, b: all }, IN_ORDER],
      [{ a: all, b: all, isMoved: true }, ON_MOVED_PAGE],
    ] as const) {
      const work = workOf([ROW], [ROW], [stretch]);
      expect(finish(findMoves(work)).moves).toEqual([]);
      expect([...work.how]).toEqual(all.map(() => how));
    }
  });

  it('was moved when it went from a page that was moved to another one', () => {
    const work = workOf(
      [ROW],
      [ROW],
      [
        { a: all, b: [], isMoved: true },
        { a: [], b: all },
      ],
    );
    expect(finish(findMoves(work)).moves).toEqual([{ a: all, b: all }]);
    // It is told as moved, so it is in the order of neither.
    expect([...work.how]).toEqual(all.map(() => APART));
  });
});
