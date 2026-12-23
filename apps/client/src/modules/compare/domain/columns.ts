//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { lettersIn, type PageRead, type Word } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is free between two columns, from its left to its right. */
interface Gutter {
  from: number;
  to: number;
  /** Whether the column on its left is read first. */
  isLeftFirst: boolean;
}

/** From so many rows on two columns are seen for what they are on the page itself. */
const SEEN = 3;
/** With the gutter known, fewer rows than this that go over both columns are text, and more of them are a table. */
const FEW = 6;
/** The least that is free between them, in points. */
const LEAST = 6;

const leftOf = (words: readonly Word[]): number => Math.min(...words.map(({ boxes: [box] }) => box.x));
const rightOf = (words: readonly Word[]): number => Math.max(...words.map(({ boxes: [box] }) => box.x + box.w));

const rowsIn = (words: readonly Word[]): Word[][] => {
  const rows: Word[][] = [];
  for (const word of words) {
    if (rows.at(-1)?.[0].row === word.row) rows[rows.length - 1].push(word);
    else rows.push([word]);
  }
  return rows;
};

/** Where a page has a column beside another: it is read down to its end, and goes on further up. */
const guttersOf = ({ words }: PageRead): Gutter[] => {
  const blocks: Word[][][] = [];
  let last = -Infinity;
  for (const row of rowsIn(words)) {
    const [{ y, h }] = row[0].boxes;
    if (y < last - h || !blocks.length) blocks.push([]);
    blocks[blocks.length - 1].push(row);
    last = y;
  }
  return blocks.slice(1).flatMap((next, i): Gutter[] => {
    const before = blocks[i];
    const [top, foot] = [next[0][0].boxes[0].y, next[next.length - 1][0].boxes[0].y];
    // What is over the two or under them goes over both.
    const beside = before.filter(
      ([
        {
          boxes: [box],
        },
      ]) => box.y > top - box.h && box.y < foot + box.h,
    );
    if (beside.length < SEEN || next.length < SEEN) return [];
    const [one, other] = [
      beside.flat(),
      next
        .filter(
          ([
            {
              boxes: [box],
            },
          ]) => box.y < beside[beside.length - 1][0].boxes[0].y + box.h,
        )
        .flat(),
    ];
    const [left, right] = leftOf(one) < leftOf(other) ? [one, other] : [other, one];
    const gutter = { from: rightOf(left), to: leftOf(right), isLeftFirst: left === one };
    return gutter.to - gutter.from >= LEAST ? [gutter] : [];
  });
};

/** So many rows of text, with so many letters in each, are a column by themselves. */
const TEXT_ROWS = 6;
const TEXT_LETTERS = 20;

/** A row or two of text that stand beside a column of it, and at the same height, are the beginning of the next column. */
const shortGutterOf = ({ words }: PageRead): Gutter[] => {
  const rows = rowsIn(words);
  const isWide = (row: readonly Word[]): boolean => new Set(row.map(({ cell }) => cell)).size === 2;
  const first = rows.findIndex(isWide);
  if (first < 0) return [];
  const cells = (row: readonly Word[]): [Word[], Word[]] => [row.filter(({ cell }) => cell === row[0].cell), row.filter(({ cell }) => cell !== row[0].cell)];
  const wide = rows.slice(first).filter(isWide);
  const second = wide.map(row => cells(row)[1]);
  const isLeftFirst = leftOf(wide[0]) === leftOf(cells(wide[0])[0]);
  const edge = isLeftFirst ? Math.min(...second.map(leftOf)) : Math.max(...second.map(rightOf));
  const beside: Word[][] = [];
  for (const row of rows.slice(first)) {
    const own = isWide(row) ? cells(row)[0] : row;
    if (isLeftFirst ? rightOf(own) > edge - LEAST : leftOf(own) < edge + LEAST) break;
    beside.push(own);
  }
  const isText = (own: readonly Word[][]): boolean => own.length > 0 && own.reduce((sum, row) => sum + lettersIn(row), 0) >= TEXT_LETTERS * own.length;
  if (wide.length >= SEEN || beside.length < TEXT_ROWS || !isText(second) || !isText(beside)) return [];
  return [isLeftFirst ? { from: rightOf(beside.flat()), to: edge, isLeftFirst } : { from: edge, to: leftOf(beside.flat()), isLeftFirst }];
};

/** Reads what is on one side of a gutter to its end, and then what is on the other, where the page itself did not show that. */
const parted = (page: PageRead, { from, to, isLeftFirst }: Gutter): PageRead => {
  const isLeft = ({ boxes: [box] }: Word): boolean => (isLeftFirst ? box.x < to - LEAST : box.x + box.w <= from + LEAST);
  // The column that is read second begins at one place in all of its rows. The other ends where its words do.
  const isFree = (row: readonly Word[]): boolean => {
    if (!row.every(({ boxes: [box] }) => (isLeftFirst ? box.x + box.w < to || box.x >= to - LEAST : box.x > from || box.x + box.w <= from + LEAST)))
      return false;
    // And in a row that has words of both there is a wide gap, which begins another cell, and not only a space.
    const cells = [true, false].map(side => new Set(row.filter(word => isLeft(word) === side).map(({ cell }) => cell)));
    return [...cells[0]].every(cell => !cells[1].has(cell));
  };

  const inOrder = (rows: Word[][]): Word[][] => {
    const [first, second] = [isLeftFirst, !isLeftFirst].map(side => rows.map(row => row.filter(word => isLeft(word) === side)));
    const has = (row: readonly Word[]): boolean => row.length > 0;
    const reaching = second.flatMap((row, i) => (has(row) ? [i] : []));
    if (!reaching.length) return rows;
    const over = reaching.filter(i => has(first[i]));
    // Rows that go over both are a table, unless they are few and together.
    if (over.length >= FEW || (over.length > 0 && over[over.length - 1] - over[0] >= FEW)) return rows;
    // Where both begin again after both have ended, one text in two columns stands under another.
    const parts: { isFirst: boolean; top: number; foot: number }[] = [];
    for (const [i, row] of rows.entries()) {
      const isFirst = has(first[i]);
      const [{ y, h }] = row[0].boxes;
      const part = parts.at(-1);
      if (part?.isFirst === isFirst && y > part.top) part.foot = Math.max(part.foot, y + h);
      else parts.push({ isFirst, top: y, foot: y + h });
    }
    const texts = parts.filter(
      ({ isFirst, top, foot }, i) => isFirst && parts[i + 1] && !parts[i + 1].isFirst && parts[i + 1].top < foot && parts[i + 1].foot > top,
    );
    if (texts.length > 1) return rows;
    return [...first, ...second].filter(has);
  };

  const ordered: Word[][] = [];
  let open: Word[][] = [];
  const end = (): void => {
    if (open.length) ordered.push(...inOrder(open));
    open = [];
  };
  for (const row of rowsIn(page.words)) {
    if (isFree(row)) open.push(row);
    else {
      end();
      ordered.push(row);
    }
  }
  end();
  return { ...page, words: ordered.flatMap((row, n) => row.map(word => ({ ...word, row: n }))) };
};

/**
 * Reads the columns of a last page as those of the pages before it. Where the second has a row or two, nothing on that page
 * tells them from one wide row, and where the first is longer, what is under the second looks like a text of its own. The
 * other pages tell, those of the other document as well.
 */
export function* inColumns(pages: readonly PageRead[], others: readonly PageRead[]): Generator<void, PageRead[]> {
  const gutters: Gutter[] = [];
  for (const page of [...pages, ...others]) {
    for (const gutter of guttersOf(page)) if (!gutters.some(({ from, to }) => Math.abs(from + to - gutter.from - gutter.to) < 2 * LEAST)) gutters.push(gutter);
    yield;
  }
  const read: PageRead[] = [];
  for (const page of pages) {
    read.push((gutters.length ? gutters : shortGutterOf(page)).reduce(parted, page));
    yield;
  }
  return read;
}
