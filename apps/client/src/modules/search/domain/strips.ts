////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Line } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

// A PDF has no words, let alone numbers. It has pieces of text at places, and a number is often cut into several of them.
// A strip is what somebody who looks at the page would read in one go: the runs beside each other on one baseline, or the
// end of one row and the beginning of the next.

/** Between two runs that stand apart: wider than a space, and not as wide as between the columns of a page. */
export const GAP = '\t';
/** Between two pieces that touch and are not of one size, such as a number and the mark of a footnote. */
export const SEAM = '\uE000';
/** Between two rows. */
export const BREAK = '\n';

/** The widest gap over which runs are read together, and how far one may reach into the next, both in heights of their type. */
const WIDEST = 3;
const OVERLAP = 0.5;
/** From here on a gap is one that is seen. */
const SPACE = 0.19;
/** Two sizes that differ by more than this are two sizes. */
const SAME_SIZE = 1.15;

/** Text as it is searched, and where each of its characters comes from. */
export interface Strip {
  text: string;
  /** The runs it was made of, in the order they are read. */
  runs: readonly Line[];
  /** For each character of `text` its run, or -1 for one that was put between two, and its place in that run. */
  run: readonly number[];
  at: readonly number[];
}

/** Part of a run, as places in its text. */
export interface RunPart {
  line: Line;
  start: number;
  end: number;
}

const DASHES = /[\u2010-\u2015\u2212\uFE58\uFE63]/;
const SPACES = /\s/;
/** Joiners, soft hyphens and marks for the direction: nobody sees them, and they may stand in the middle of a number. */
const UNSEEN = /\p{Cf}/u;
/** Forms of letters that only a typesetter tells apart: ligatures, and those of double width. A raised 1 is not among them, as it is no part of the number before it. */
const FORMS = /[\uFB00-\uFB06\uFF01-\uFF5E]/;
const ARABIC_DIGITS = [0x0660, 0x06f0] as const;

/** One character as it is searched: without its accents, and with one kind of dash, space and digit. */
const plain = (character: string): string => {
  const code = character.codePointAt(0) ?? 0;
  if (code < 0x80) return SPACES.test(character) ? ' ' : character;
  if (DASHES.test(character)) return '-';
  if (SPACES.test(character)) return ' ';
  if (UNSEEN.test(character)) return '';
  const zero = ARABIC_DIGITS.find(first => code >= first && code < first + 10);
  if (zero) return String(code - zero);
  return character.normalize(FORMS.test(character) ? 'NFKD' : 'NFD').replace(/\p{M}/gu, '');
};

/** The same for words that somebody typed, so that both sides are compared alike. */
export const plainText = (text: string): string => [...text].map(plain).join('');

const heightOf = ({ extent }: Line['spans'][number]): number => extent.bottom - extent.top;
const isSameSize = (a: number, b: number, most: number): boolean => Math.max(a, b) <= Math.min(a, b) * most;

class Reading {
  readonly text: string[] = [];
  readonly runs: Line[] = [];
  readonly run: number[] = [];
  readonly at: number[] = [];

  between(mark: string): void {
    this.add(mark, -1, -1);
  }

  read(line: Line): void {
    const run = this.runs.push(line) - 1;
    let at = 0;
    for (const [i, span] of line.spans.entries()) {
      if (i && !isSameSize(heightOf(span), heightOf(line.spans[i - 1]), SAME_SIZE)) this.between(SEAM);
      for (const character of span.str) {
        this.add(plain(character), run, at);
        at += character.length;
      }
    }
  }

  private add(text: string, run: number, at: number): void {
    // Unit by unit, as the places that a search gives are.
    for (let i = 0; i < text.length; i += 1) {
      this.text.push(text[i]);
      this.run.push(run);
      this.at.push(at);
    }
  }

  done(): Strip {
    return { text: this.text.join(''), runs: this.runs, run: this.run, at: this.at };
  }
}

const endOf = (line: Line): number => line.x + line.width;
const gapOf = (left: Line, right: Line): number => (right.x - endOf(left)) / Math.max(left.fontHeight, right.fontHeight);

/** The runs of one row, each behind the one it goes on from. Text that is drawn twice, or over other text, makes a second chain. */
const chainsOf = (row: readonly Line[]): Line[][] => {
  const chains: Line[][] = [];
  for (const line of row.toSorted((a, b) => a.x - b.x)) {
    let nearest: { chain: Line[]; gap: number } | undefined;
    for (const chain of chains) {
      const gap = gapOf(chain[chain.length - 1], line);
      if (gap >= -OVERLAP && gap <= WIDEST && (!nearest || gap < nearest.gap)) nearest = { chain, gap };
    }
    if (nearest) nearest.chain.push(line);
    else chains.push([line]);
  }
  return chains;
};

const angleOf = ({ angle }: Line): number => ((Math.round(angle) % 360) + 360) % 360;

/** The runs of a page by angle and by baseline, from the top. */
const rowsOf = (lines: readonly Line[]): Line[][] => {
  const rows: Line[][] = [];
  for (const line of lines.toSorted((a, b) => angleOf(a) - angleOf(b) || a.baseline - b.baseline)) {
    const [first] = rows.at(-1) ?? [];
    const isBeside = first && angleOf(first) === angleOf(line) && Math.abs(first.baseline - line.baseline) <= Math.max(2, 0.4 * line.fontHeight);
    if (isBeside) rows.at(-1)?.push(line);
    else rows.push([line]);
  }
  return rows;
};

const readRow = (reading: Reading, chain: readonly Line[]): void => {
  for (const [i, line] of chain.entries()) {
    if (i) {
      const gap = gapOf(chain[i - 1], line);
      if (gap > 1) reading.between(GAP);
      else if (gap > SPACE) reading.between(' ');
      else if (!isSameSize(line.fontHeight, chain[i - 1].fontHeight, SAME_SIZE)) reading.between(SEAM);
    }
    reading.read(line);
  }
};

/** Whether a row could be the one a sentence goes on in: right under the other, of its size, and beginning before the other ends. */
const goesOn = (above: readonly Line[], below: readonly Line[]): boolean => {
  const [last, first] = [above[above.length - 1], below[0]];
  const height = Math.max(last.fontHeight, first.fontHeight);
  const pitch = first.baseline - last.baseline;
  return (
    angleOf(last) === angleOf(first) &&
    pitch > 0.6 * height &&
    pitch < 2.4 * height &&
    isSameSize(last.fontHeight, first.fontHeight, 1.3) &&
    first.x < endOf(last)
  );
};

/** How many rows below one the next of its own column may be, when those of other columns lie between. */
const ROWS_BELOW = 5;

/**
 * The parts of rows that one may go on in. The nearest that lies under it, and the nearest there is: the number at the end
 * of a row with a wide gap in it goes on at the edge of the text, where it is not under itself.
 */
const continuationsOf = (chain: readonly Line[], below: readonly Line[][][]): Set<Line[]> => {
  const isUnder = (next: readonly Line[]): boolean => chain[0].x < endOf(next[next.length - 1]);
  const nearest = (fits: (next: readonly Line[]) => boolean): Line[][] => below.map(row => row.filter(fits)).find(({ length }) => length) ?? [];
  return new Set([...nearest(next => goesOn(chain, next) && isUnder(next)), ...nearest(next => goesOn(chain, next))]);
};

export interface Strips {
  /** Each row, or each part of one where a wide gap parts it. */
  rows: Strip[];
  /** Two rows of which the second may go on with the first, with a `BREAK` between them. */
  pairs: Strip[];
}

/** Everything on a page as somebody would read it, row by row. */
export const stripsOf = (lines: readonly Line[]): Strips => {
  const rows = rowsOf(lines).map(chainsOf);
  const strips: Strips = { rows: [], pairs: [] };
  for (const [i, row] of rows.entries()) {
    for (const chain of row) {
      const alone = new Reading();
      readRow(alone, chain);
      strips.rows.push(alone.done());
      for (const below of continuationsOf(chain, rows.slice(i + 1, i + 1 + ROWS_BELOW))) {
        const both = new Reading();
        readRow(both, chain);
        both.between(BREAK);
        readRow(both, below);
        strips.pairs.push(both.done());
      }
    }
  }
  return strips;
};

const MARK = /\p{M}/u;

/** What lies between two places of a strip, as parts of its runs. */
export const partsBetween = ({ runs, run, at }: Strip, from: number, to: number): RunPart[] => {
  const parts: RunPart[] = [];
  for (let i = from; i < to; i += 1) {
    if (run[i] < 0) continue;
    const line = runs[run[i]];
    let end = at[i] + String.fromCodePoint(line.text.codePointAt(at[i]) ?? 0).length;
    // The accents that follow a letter belong to it.
    while (MARK.test(line.text[end] ?? '')) end += 1;
    const last = parts.at(-1);
    if (last?.line === line) last.end = Math.max(last.end, end);
    else parts.push({ line, start: at[i], end });
  }
  return parts;
};
