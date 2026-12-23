//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { flowOf, usualOf, type Block, type Usual } from './blocks';
import { drawnDot } from './markers';
import type { Piece } from './piece';
import { regionsOf, type Region } from './regions';
import { rowsOf, type Row } from './rows';
import type { Rules } from './rules';
import { tablesIn } from './tables';
////////////////////////////////////////////////////////////////////////////////////////??

/** What stands on one page, and the lines that are drawn on it. */
export interface PageWritten {
  pieces: readonly Piece[];
  rules: Rules;
}

/** What is set at one angle, that with the most letters first: a page on its side is read as one that is not, and a watermark after it. */
export const byAngle = (pieces: readonly Piece[]): Piece[][] => {
  const buckets = new Map<number, Piece[]>();
  for (const piece of pieces) buckets.set(piece.angle, [...(buckets.get(piece.angle) ?? []), piece]);
  const lettersIn = (bucket: readonly Piece[]): number => bucket.reduce((sum, { text }) => sum + text.length, 0);
  return [...buckets.values()].sort((a, b) => lettersIn(b) - lettersIn(a));
};

/** A page put in order: its parts one after the other, and after them what stands at another angle. */
interface Ordered {
  regions: Region[];
  beside: Row[][];
  rules: Rules;
}

/**
 * A large word beside a few rows, such as the title of an invoice beside the sender's address, comes before them. By its
 * height alone it would be between two of them.
 */
const lifted = (rows: readonly Row[]): Row[] => {
  const ordered = [...rows];
  for (const [i, row] of rows.entries()) {
    const [above, below] = [rows[i - 1], rows[i + 1]];
    if (!above || !below || row.size < 1.3 * Math.max(above.size, below.size)) continue;
    const isTogether = (a: Row, b: Row): boolean => Math.abs(a.pieces[0].x - b.pieces[0].x) < 2 && b.baseline - a.baseline < 1.8 * b.size;
    if (!isTogether(above, below) || row.baseline - above.baseline > row.size) continue;
    let first = i - 1;
    while (first > 0 && isTogether(rows[first - 1], rows[first])) first -= 1;
    ordered.splice(ordered.indexOf(row), 1);
    ordered.splice(ordered.indexOf(rows[first]), 0, row);
  }
  return ordered;
};

const inOrder = ({ pieces, rules }: PageWritten): Ordered => {
  const [main = [], ...others] = byAngle(pieces);
  const regions = regionsOf(main, rules).map(({ rows, right }) => ({
    right,
    rows: lifted(rows.map(row => ({ ...row, pieces: [...drawnDot(rules, row), ...row.pieces] }))),
  }));
  return { regions, beside: others.map(rowsOf), rules };
};

const blocksOf = ({ rows, right }: Region, rules: Rules, usual: Usual): Block[] => {
  const blocks: Block[] = [];
  let from = 0;
  for (const table of tablesIn(rows, rules)) {
    if (table.from > from) blocks.push(...flowOf(rows.slice(from, table.from), usual, right));
    blocks.push({ kind: 'table', cells: table.cells });
    from = table.to;
  }
  return from < rows.length ? [...blocks, ...flowOf(rows.slice(from), usual, right)] : blocks;
};

/** A number by itself, or with the few words that stand around the number of a page. */
const NUMBER_OF_A_PAGE = /^\P{N}{0,12}\p{N}{1,5}(?:\s*(?:\/|of|de|von|van|di|z)\s*\p{N}{1,5})?\P{N}{0,3}$/iu;

/** The words of a paragraph, whatever its numbers are: a head or a foot says the same on every page. */
export const saidBy = (block: Block | undefined): string => (block?.kind === 'paragraph' ? block.text.replace(/\p{N}+/gu, '#') : '');

/** What stands at the foot of a page and is no part of what it says: a number, or the same words as at another foot. */
const footsOf = (pages: readonly Block[][]): ((block: Block) => boolean) => {
  const seen = new Map<string, number>();
  for (const page of pages) {
    const said = saidBy(page.findLast(block => block.kind !== 'paragraph' || !block.aside));
    seen.set(said, (seen.get(said) ?? 0) + 1);
  }
  return block => block.kind === 'paragraph' && (block.aside === true || NUMBER_OF_A_PAGE.test(block.text) || (seen.get(saidBy(block)) ?? 0) > 1);
};

/** Puts a sentence that goes on at the top of the next page back together. */
const unparted = (pages: readonly Block[][]): Block[][] => {
  const isFoot = footsOf(pages);
  const whole: Block[][] = [];
  for (const page of pages) {
    const [first, ...rest] = page;
    const before = whole.at(-1);
    const at = before?.findLastIndex(block => !isFoot(block)) ?? -1;
    const last = before?.[at];
    const goesOn =
      first?.kind === 'paragraph' && !first.aside && /^\p{Ll}/u.test(first.text) && last && last.kind !== 'table' && /[\p{L}\p{N},]$/u.test(last.text);
    if (goesOn) {
      before?.splice(at, 1, { ...last, text: `${last.text} ${first.text}` });
      whole.push(rest);
    } else whole.push([...page]);
  }
  return whole;
};

/** What the pages say, in the order it is read, and what is usual in all of them together. */
export const layOut = (pages: readonly PageWritten[]): { pages: Block[][]; usual: Usual } => {
  const ordered = pages.map(inOrder);
  const usual = usualOf(ordered.flatMap(({ regions }) => regions.map(({ rows }) => rows)));
  return {
    usual,
    pages: unparted(
      ordered.map(({ regions, beside, rules }) => [
        ...regions.flatMap(region => blocksOf(region, rules, usual)),
        ...beside.flatMap(rows => flowOf(rows, usual)).map((block): Block => (block.kind === 'paragraph' ? { ...block, aside: true } : block)),
      ]),
    ),
  };
};
