////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../modules/document/domain';
import { describe, pageSaid, type Later } from '../modules/compare/domain/describe';
import { pairPages } from '../modules/compare/domain/pairing';
import { readWords } from '../modules/compare/domain/readWords';
import { findText } from '../modules/compare/domain/textChanges';
import type { Letter, PageRead } from '../modules/compare/domain/word';
import { gathered, tellWords } from '../modules/compare/domain/wordChanges';
////////////////////////////////////////////////////////////////////////////////////////??

export type Line = readonly [text: string, x: number, y: number, size?: number];

/** Every letter is half as wide as the type is high. A row that is written from the right begins at its left end all the same, as in a file. */
export const lettersOf = (lines: readonly Line[]): Letter[] =>
  lines.flatMap(([text, x, y, size = 10]) =>
    [...text].map((letter, i): Letter => ({ text: letter, from: { x: x + i * 0.5 * size, y }, to: { x: x + (i + 1) * 0.5 * size, y }, size, angle: 0 })),
  );

/** A page with these lines on it, counted from the top left, and `hidden` ones under its redactions. */
export const sheet = (lines: readonly Line[], { hidden = [], ...extra }: { redactions?: Rect[]; hidden?: Line[]; width?: number; height?: number } = {}): PageRead => ({
  width: 600,
  height: 800,
  redactions: [],
  ...readWords([...lettersOf(lines), ...lettersOf(hidden).map((letter): Letter => ({ ...letter, isHidden: true }))], hidden.length ? [] : extra.redactions),
  ...extra,
});

/** The same page with a redaction over everything on it that matches, and what is under them known for the matching alone. */
export const redactedSheet = (lines: readonly Line[], secret: RegExp): PageRead => {
  const [seen, hidden, redactions]: [Line[], Line[], Rect[]] = [[], [], []];
  for (const [text, x, y, size = 10] of lines) {
    let from = 0;
    const put = (to: number): void => {
      if (text.slice(from, to).trim()) seen.push([text.slice(from, to), x + from * 0.5 * size, y, size]);
    };
    for (const { 0: found, index } of text.matchAll(secret)) {
      put(index);
      hidden.push([found, x + index * 0.5 * size, y, size]);
      from = index + found.length;
      redactions.push({ x: x + index * 0.5 * size - 3, y: y - 0.9 * size, w: found.length * 0.5 * size + 6, h: 1.2 * size });
    }
    put(text.length);
  }
  return sheet(seen, { redactions, hidden });
};

/** A page with a paragraph on it, so many letters wide at the most. */
export const paragraph = (text: string, { x = 50, y = 100, letters = 60, size = 10 } = {}): Line[] => {
  const rows: string[] = [''];
  for (const word of text.split(' ')) {
    const row = rows[rows.length - 1];
    if (!row) rows[rows.length - 1] = word;
    else if (row.length + word.length < letters) rows[rows.length - 1] = `${row} ${word}`;
    else rows.push(word);
  }
  return rows.map((row, i): Line => [row, x, y + i * 1.4 * size, size]);
};

export const finish = <T>(work: Generator<void, T>): T => {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
};

/** What the words of two documents are said to differ in, sentence by sentence. `a` is the open document, and the later one. */
export const toldOf = (a: readonly PageRead[], b: readonly PageRead[], later: Later = 'a'): string[] => {
  const pairs = finish(pairPages(a, b));
  const { changes } = finish(tellWords(finish(findText(a, b, pairs)), pairs, a, b));
  return gathered(changes)
    .sort((x, y) => x.row - y.row)
    .map((change, i) => ({ ...change, id: `${i}` }))
    .map(change => `${pageSaid(pairs[change.row], later)}: ${describe(change, later)}`);
};
