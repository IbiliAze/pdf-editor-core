//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Block, Item, Paragraph, TableBlock, Usual } from './blocks';
import { isOfFigures } from './tables';
////////////////////////////////////////////////////////////////////////////////////////??

/** So much larger than the rest is a heading. */
const LARGER = 1.15;
const LONGEST = 160;
const MOST_LEVELS = 5;

/** The heading a paragraph is: 1 for the largest, 0 for none. What is as large as the text is one only when it stands by itself in bold. */
export const headingsIn = (pages: readonly Block[][], usual: Usual): ((block: Paragraph) => number) => {
  const isShort = ({ rows, text, aside }: Paragraph): boolean => !aside && rows < 4 && text.length <= LONGEST && /\p{L}/u.test(text);
  const isLarge = (block: Paragraph): boolean => isShort(block) && block.size >= usual.size * LARGER;
  const sizes: number[] = [];
  const large = pages.flat().flatMap(block => (block.kind === 'paragraph' && isLarge(block) ? [block.size] : []));
  for (const size of large.sort((a, b) => b - a)) if (!sizes.length || size < sizes[sizes.length - 1] * 0.94) sizes.push(size);

  // In a document that is bold throughout, bold says nothing.
  const paragraphs = pages.flat().filter(block => block.kind === 'paragraph');
  const isBoldRare = paragraphs.filter(({ bold }) => bold).length <= paragraphs.length / 2;
  return block => {
    if (isLarge(block)) return Math.min(MOST_LEVELS, sizes.findIndex(size => block.size >= size * 0.94) + 1);
    // A row of a sentence may be in bold too. It ends as sentences do, unless that is the dot of `1. General.`
    const isSentence = /^\p{Ll}|[,;:]$/u.test(block.text) || (block.text.endsWith('.') && !/^\S{1,5}[.)] /.test(block.text));
    const isHeading = isShort(block) && block.bold && isBoldRare && block.rows === 1 && block.size >= usual.size * 0.95 && !isSentence;
    return isHeading ? Math.min(MOST_LEVELS, sizes.length) + 1 : 0;
  };
};

/** Items one under the other, everything else with an empty row between: also a list with numbers right after one with dots. */
const joined = (blocks: readonly Block[], write: (block: Block) => string): string => {
  /** Whether the list that is open at each depth has numbers. */
  let open: boolean[] = [];
  return blocks.reduce((all, block, i) => {
    const before = open;
    open = block.kind === 'item' ? [...open.slice(0, block.depth), Boolean(block.marker.number)] : [];
    const goesOn = block.kind === 'item' && before.length > 0 && (before[block.depth] ?? open[block.depth]) === open[block.depth];
    return all + (i ? (goesOn ? '\n' : '\n\n') : '') + write(block);
  }, '');
};

/** Letters that take the room of two. */
const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/gu;
const widthOf = (text: string): number => [...text].length + (text.match(WIDE)?.length ?? 0);
/** A cell with a whole paragraph in it does not push the others away. */
const WIDEST = 60;

const plainTable = ({ cells }: TableBlock): string => {
  const widths = cells[0].map((_, column) => Math.min(WIDEST, Math.max(...cells.map(row => widthOf(row[column])))));
  return cells
    .map(row =>
      row
        .map((cell, column) => cell + ' '.repeat(Math.max(0, widths[column] - widthOf(cell))))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
};

const plainItem = ({ marker, depth, text }: Item): string => {
  const start = '  '.repeat(depth) + (marker.number || marker.ticked !== undefined ? marker.text : '-');
  return `${start} ${text.replaceAll('\n', `\n${' '.repeat(start.length + 1)}`)}`;
};

export const plainText = (pages: readonly Block[][]): string =>
  joined(pages.flat(), block => (block.kind === 'table' ? plainTable(block) : block.kind === 'item' ? plainItem(block) : block.text)) + '\n';

/** Whatever Markdown would take for one of its signs, so that it stays what it is. */
const inline = (text: string): string =>
  text
    .replace(/[\\`*_[\]<]/g, '\\$&')
    .replace(/&(?=#?\w+;)/g, '\\&')
    .replace(/~(?=~)/g, '\\~');

/** And what it would take for one at the beginning of a row. */
export const escaped = (text: string): string =>
  inline(text)
    .replace(/^(\s*)([#>+-]|=+\s*$)/gm, '$1\\$2')
    .replace(/^(\s*\d{1,9})([.)])(?=\s|$)/gm, '$1\\$2');

/** A row that was begun on purpose stays one: two spaces at the end of the one before say so. */
const rowsKept = (text: string, indent = ''): string => escaped(text).replaceAll('\n', `  \n${indent}`);

const markdownTable = ({ cells }: TableBlock): string => {
  const [head, ...body] = cells.map(row => row.map(cell => inline(cell).replaceAll('|', '\\|')));
  const line = (row: readonly string[]): string => `| ${row.join(' | ')} |`;
  return [line(head), line(head.map((_, column) => (isOfFigures(cells.slice(1), column) ? '---:' : '---'))), ...body.map(line)].join('\n');
};

/** Set in so far, an item belongs to the one above it, whether that has a dot or a number of two digits. */
const DEEPER = '    ';
const markdownItem = ({ marker, depth, text }: Item): string => {
  const indent = DEEPER.repeat(depth);
  const [digits, close = '.'] = /^(\d+)([.)])?$/.exec(marker.text)?.slice(1) ?? [];
  // Markdown counts in digits alone. An `A.` or a `(iii)` stays as it is written, because other places name it.
  const sign = digits ? digits + close : marker.number ? `- ${inline(marker.text)}` : marker.ticked === undefined ? '-' : `- [${marker.ticked ? 'x' : ' '}]`;
  return `${indent}${sign} ${rowsKept(text, indent + DEEPER)}`;
};

export const markdown = (pages: readonly Block[][], usual: Usual): string => {
  const levelOf = headingsIn(pages, usual);
  const written = joined(pages.flat(), block => {
    if (block.kind === 'table') return markdownTable(block);
    if (block.kind === 'item') return markdownItem(block);
    const level = levelOf(block);
    return level ? `${'#'.repeat(level)} ${inline(block.text.replaceAll('\n', ' '))}` : rowsKept(block.text);
  });
  return `${written}\n`;
};
