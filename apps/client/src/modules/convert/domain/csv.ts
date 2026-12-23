//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Block, TableBlock } from './blocks';
import { saidBy } from './layout';
import { isFigure } from './tables';
////////////////////////////////////////////////////////////////////////////////////////??

/** One table, and the pages it is on, by their place in the file. */
export interface Found {
  cells: string[][];
  pages: number[];
}

/** `+44 20 7946 0000`, which a spreadsheet would add up. It is let be all the same: it is a number, and no sum. */
const PHONE = /^\+[\d\s()-]+$/;

/** A spreadsheet takes a cell that begins so for a sum and works it out, whoever wrote it. An apostrophe says that it is text. */
const harmless = (cell: string): string => (/^[=@\t\r]/.test(cell) || (/^[+-]./.test(cell) && !isFigure(cell) && !PHONE.test(cell)) ? `'${cell}` : cell);

const field = (cell: string): string => {
  const text = harmless(cell);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** As RFC 4180 has it. The mark at the beginning tells a spreadsheet that it is UTF-8. */
export const csv = (cells: readonly (readonly string[])[]): string => `\uFEFF${cells.map(row => `${row.map(field).join(',')}\r\n`).join('')}`;

const isSame = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((cell, i) => cell === b[i]);

const OF = String.raw`\s*(?:\/|of|de|von|van|di|z)\s*`;
const PAGE = String.raw`\b(?:page|pg|p|seite|pagina|página|side|sida|strona)\b\.?\s*`;

/** The number of a page and nothing else. One of four figures is more often a year, which is a title. */
const A_PAGE = new RegExp(String.raw`^[^\p{L}\p{N}]*(?:${PAGE}\p{N}{1,5}(?:${OF}\p{N}{1,5})?|\p{N}{1,3}(?:${OF}\p{N}{1,3})?)[^\p{L}\p{N}]*$`, 'iu');

/** The same among other words, where it has to say that it is one: `01/2024` is a month. */
const PAGE_IN_WORDS = new RegExp(String.raw`${PAGE}\p{N}{1,5}(?:${OF}\p{N}{1,5})?`, 'giu');

/** `Continued on next page`, `Payments (continued from page 3)`, `Payments, cont.` */
const GOES_ON =
  /\b(?:continued|cont\.?|cont[’']d)(?:\s+(?:overleaf|over|(?:on|from)\s+(?:the\s+)?(?:next|previous|last|following|preceding|other|reverse|page|p\.|sheet)\b.*))?\W*$/i;

const wordsOf = (block: Block | undefined): string => (block?.kind === 'paragraph' ? block.text.replace(PAGE_IN_WORDS, '#') : '');

const CAPTION = /^(?:table|tab|figure|fig|schedule)\b/i;

/** The last words of two pages, the same but for a number that goes up by one: `Harbour report, 1`. */
const isFootOfBoth = (foot: Block | undefined, next: Block | undefined): boolean => {
  const said = saidBy(foot);
  if (foot?.kind !== 'paragraph' || next?.kind !== 'paragraph' || said !== saidBy(next) || CAPTION.test(said)) return false;
  const numbers = (text: string): number[] => (text.match(/\d+/g) ?? []).map(Number);
  const [before, after] = [numbers(foot.text), numbers(next.text)];
  const others = after.flatMap((number, i) => (number === before[i] ? [] : [number - before[i]]));
  return others.length === 1 && others[0] === 1;
};

const lastOf = (page: readonly Block[]): Block | undefined => page.findLast(block => block.kind !== 'paragraph' || !block.aside);

/**
 * Whether nothing was said between the last table of a page and the first of the next, but for what stands at the head and
 * the foot of pages. Often a title cannot be told from the head of a page that is not on the one before. Then they are two
 * tables: whoever wanted one puts them together, and nobody notices two that were mixed.
 */
const isUnbroken = (page: readonly Block[], next: readonly Block[]): boolean => {
  const isMarginal = (block: Block, other: readonly Block[]): boolean =>
    block.kind === 'paragraph' &&
    (block.aside === true || A_PAGE.test(block.text) || GOES_ON.test(block.text) || other.some(one => wordsOf(one) === wordsOf(block)));
  const after = page.slice(page.findLastIndex(({ kind }) => kind === 'table') + 1);
  const before = next.slice(
    0,
    next.findIndex(({ kind }) => kind === 'table'),
  );
  const foot = lastOf(page);
  return (
    after.every(block => isMarginal(block, next) || (block === foot && isFootOfBoth(foot, lastOf(next)))) && before.every(block => isMarginal(block, page))
  );
};

/**
 * The tables of the pages. One that goes on over the next page is one table: its heading comes again there with nothing said
 * in between, or nothing at all stands between the two parts. `beginsAnew` tells of a page that cannot go on with what the
 * one before it says.
 */
export const tablesOf = (pages: readonly Block[][], beginsAnew: (page: number) => boolean = () => false): Found[] => {
  const found: Found[] = [];
  for (const [page, blocks] of pages.entries()) {
    const own = blocks.filter((block): block is TableBlock => block.kind === 'table');
    for (const [i, { cells }] of own.entries()) {
      const last = found.at(-1);
      const isNext = i === 0 && last?.pages.at(-1) === page - 1 && last.cells[0].length === cells[0].length && !beginsAnew(page);
      const isRepeated = isNext && isSame(last.cells[0], cells[0]) && isUnbroken(pages[page - 1], blocks);
      if (isNext && (isRepeated || (blocks[0].kind === 'table' && pages[page - 1].at(-1)?.kind === 'table'))) {
        last.cells.push(...(isRepeated ? cells.slice(1) : cells));
        last.pages.push(page);
      } else found.push({ cells: [...cells], pages: [page] });
    }
  }
  return found;
};
