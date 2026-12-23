////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { endOf, type Piece } from '../../convert/domain/piece';
import { regionsOf } from '../../convert/domain/regions';
import { APART, rowsOf, type Row } from '../../convert/domain/rows';
import { NO_RULES } from '../../convert/domain/rules';
import { runsLeft } from '../../convert/domain/seen';
import { framePoint, intoFrame, unionRect, type Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { COVERED, COVERED_TEXT, Hidden } from './hidden';
import { ABOVE, BELOW, isGarbled, isWordy, keyOf, NOTHING, textOf, type Letter, type PageRead, type Word } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** A letter in the frame of its row. */
interface Placed {
  text: string;
  left: number;
  right: number;
  baseline: number;
  size: number;
}

/** Letters with nothing between them. */
interface Run extends Piece {
  letters: Placed[];
  /** Whether it lies under a redaction. */
  isHidden: boolean;
}

/** From here on a gap between two letters is a space, in heights of the type. */
const SPACE = 0.19;
/** Wider than this is no space, in heights of the type. */
const WIDEST = 0.45;
/** Baselines this near are one row. What is raised further is a piece of its own, and is put into its row later. */
const SAME_ROW = 0.3;
/** Type that is made bold by being drawn twice: the same letter again, this near. */
const TWICE = 0.12;

/** Scripts that are written without spaces, where every letter is compared by itself. */
const WITHOUT_SPACES = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}々〆ー]+$/u;
/** A letter that its font does not know is a part of its word, whether it calls it something of its own or nothing. */
const MARK = new RegExp(`^[^\\p{L}\\p{N}\\p{M}\\p{Co}${NOTHING}]+$`, 'u');

const isGap = (text: string): boolean => /^[\s\u00A0]*$/.test(text);

/** The letters of each angle, that of the most letters first. */
const byAngle = (letters: readonly Letter[]): [angle: number, letters: Letter[]][] => {
  const angles = new Map<number, Letter[]>();
  for (const letter of letters) {
    const near = [letter.angle, (letter.angle + 1) % 360, (letter.angle + 359) % 360].find(angle => angles.has(angle)) ?? letter.angle;
    const own = angles.get(near);
    if (own) own.push(letter);
    else angles.set(near, [letter]);
  }
  return [...angles].sort((a, b) => b[1].length - a[1].length);
};

/** The letters that share a baseline, from the left. */
const inBaselines = (letters: readonly Letter[], angle: number): Placed[][] => {
  const placed = letters
    .map(({ text, from, to, size }): Placed => {
      const [a, b] = [intoFrame(angle, from), intoFrame(angle, to)];
      return { text, left: Math.min(a.u, b.u), right: Math.max(a.u, b.u), baseline: a.v, size };
    })
    .sort((a, b) => a.baseline - b.baseline);
  const rows: Placed[][] = [];
  let baseline = -Infinity;
  for (const letter of placed) {
    if (letter.baseline - baseline > SAME_ROW * letter.size || !rows.length) {
      rows.push([]);
      ({ baseline } = letter);
    }
    rows[rows.length - 1].push(letter);
  }
  for (const row of rows) row.sort((a, b) => a.left - b.left);
  return rows;
};

/** Whether what a font calls nothing are the spaces of this row: they are few, narrow, and all of one width. Else they are letters that it does not know. */
const areSpaces = (row: readonly Placed[]): boolean => {
  const wide = row.filter(({ text }) => text === NOTHING).map(({ left, right, size }) => (right - left) / size);
  return wide.length < row.length / 2 && wide.every(own => own < WIDEST && Math.abs(own - wide[0]) < 0.02);
};

/** Cuts a row at its spaces. */
const runsIn = (row: readonly Placed[], angle: number, isHidden: boolean): Run[] => {
  const runs: Run[] = [];
  let letters: Placed[] = [];
  let spaced = false;
  const end = (): void => {
    // The hyphen at the end of a row is a soft one in some files, though it is seen there.
    const last = letters.at(-1);
    if (last?.text === '\u00AD' && letters.length > 1) letters[letters.length - 1] = { ...last, text: '-' };
    if (letters.length) {
      const right = Math.max(...letters.map(letter => letter.right));
      const [{ left, baseline }] = letters;
      const size = Math.max(...letters.map(letter => letter.size));
      const text = letters.map(letter => letter.text).join('');
      runs.push({ text, x: left, width: right - left, baseline, size, bold: false, angle, spaced, letters, isHidden });
      spaced = false;
    }
    letters = [];
  };
  const isSpace = areSpaces(row);
  for (const letter of row) {
    if (isGap(letter.text) || (isSpace && letter.text === NOTHING)) {
      end();
      spaced = true;
      continue;
    }
    if (letter.text === COVERED) {
      end();
      letters.push(letter);
      end();
      continue;
    }
    if (letters.slice(-2).some(({ text, left, size }) => text === letter.text && letter.left - left < TWICE * size)) continue;
    const last = letters.at(-1);
    if (last && letter.left - last.right > SPACE * Math.min(last.size, letter.size)) {
      end();
      spaced = true;
    }
    letters.push(letter);
  }
  end();
  return runs;
};

/** What was put in order from the left, as it is said. In each direction the parts that run the other way keep their own. */
const asSaid = <T>(items: readonly T[], leftwards: boolean, runsOwnWay: (item: T) => boolean): T[] => {
  const said: T[] = [];
  let other: T[] = [];
  const end = (): void => {
    said.push(...other.reverse());
    other = [];
  };
  for (const item of leftwards ? items.toReversed() : items) {
    if (runsOwnWay(item)) {
      end();
      said.push(item);
    } else other.push(item);
  }
  end();
  return said;
};

const isLeftwards = (text: string): boolean => {
  const letters = [...text];
  return letters.filter(runsLeft).length > letters.filter(letter => /\p{L}/u.test(letter) && !runsLeft(letter)).length;
};

/**
 * The letters of a run in the order they are said: a file has those of Hebrew and Arabic from the left, as they are drawn. A
 * number between them is read as everywhere, but the full stop after it stands to the left of it.
 */
const lettersSaid = ({ text, letters }: Run, leftwards: boolean): Placed[] => {
  if (runsLeft(text)) return asSaid(letters, true, letter => !/[\p{L}\p{N}]/u.test(letter.text) || runsLeft(letter.text));
  const from = leftwards && !/\p{L}/u.test(text) ? letters.findIndex(letter => !/[.,:;!?…]/u.test(letter.text)) : 0;
  return from > 0 ? [...letters.slice(from), ...letters.slice(0, from).reverse()] : letters;
};

/** Parts a run into what is compared: the word, and the marks before and after it. */
const partsOf = (letters: readonly Placed[]): Placed[][] => {
  const parts: Placed[][] = [];
  const isMark = letters.map(({ text }) => MARK.test(text));
  const first = isMark.indexOf(false);
  const last = isMark.lastIndexOf(false);
  let before = '';
  for (const [i, letter] of letters.entries()) {
    const isInside = i >= first && i <= last;
    const kind = !isInside ? 'mark' : WITHOUT_SPACES.test(letter.text) ? 'letter' : 'word';
    if (kind === 'word' && before === 'word') parts[parts.length - 1].push(letter);
    // The same mark again, as in three dots, is one.
    else if (kind === 'mark' && before === 'mark' && letters[i - 1].text === letter.text) parts[parts.length - 1].push(letter);
    else parts.push([letter]);
    before = kind;
  }
  return parts;
};

const boxOf = (letters: readonly Placed[], angle: number): Rect => {
  const [left, right] = [Math.min(...letters.map(letter => letter.left)), Math.max(...letters.map(letter => letter.right))];
  const [top, foot] = [
    Math.min(...letters.map(({ baseline, size }) => baseline - ABOVE * size)),
    Math.max(...letters.map(({ baseline, size }) => baseline + BELOW * size)),
  ];
  const corners = [left, right].flatMap(u => [top, foot].map(v => ({ ...framePoint({ angle }, u, v), w: 0, h: 0 })));
  return unionRect(corners) as Rect;
};

/**
 * Which runs go along with their row, and which are read the other way. Numbers in a row of Hebrew or Arabic are each read
 * the other way, but one after the other they go along with it, and only beside a word of another script they belong to that.
 */
const alongIn = (runs: readonly Run[], leftwards: boolean): Set<Run> => {
  const along = new Set<Run>();
  let other: Run[] = [];
  const end = (): void => {
    if (!other.some(({ text }) => /\p{L}/u.test(text))) for (const run of other) along.add(run);
    other = [];
  };
  for (const run of runs) {
    if (/[\p{L}\p{N}]/u.test(run.text) && runsLeft(run.text) !== leftwards) other.push(run);
    else {
      end();
      along.add(run);
    }
  }
  end();
  return along;
};

/** One row as words. `count` goes on through the page. */
const wordsOfRow = ({ pieces }: Row, angle: number, isPageLeftwards: boolean, count: { row: number; cell: number }): Word[] => {
  const runs = pieces as Run[];
  const all = runs.map(({ text }) => text).join('');
  // A row of nothing but numbers goes the way of the others.
  const leftwards = /\p{L}/u.test(all) ? isLeftwards(all) : isPageLeftwards;
  count.row += 1;
  // The cells are counted as they stand, before what runs the other way is put in the order it is said.
  const cells = new Map<Run, number>();
  for (const [i, run] of runs.entries()) {
    const beside = runs[i - 1];
    if (!beside || run.x - endOf(beside) > APART * Math.min(run.size, beside.size)) count.cell += 1;
    cells.set(run, count.cell);
  }
  const along = alongIn(runs, leftwards);
  let last: Run | null = null;
  return asSaid(runs, leftwards, run => along.has(run)).flatMap(run => {
    const [left, right] = last && last.x > run.x ? [run, last] : [last, run];
    const gap = left ? right.x - endOf(left) : Infinity;
    const size = Math.min(run.size, last?.size ?? run.size);
    const spaced = gap > SPACE * size || run.spaced || Boolean(last?.spaced && leftwards);
    last = run;
    return partsOf(lettersSaid(run, leftwards)).map((letters, i): Word => {
      const text = letters.map(letter => letter.text).join('');
      const key = keyOf(text);
      return {
        ...(run.isHidden && key ? { text: COVERED_TEXT, key: COVERED, hidden: new Hidden(key) } : { text: textOf(text), key }),
        spaced: i === 0 && spaced,
        boxes: [boxOf(letters, angle)],
        row: count.row,
        cell: cells.get(run) as number,
        size: run.size,
        ...(Math.abs((angle % 180) - 90) < 45 && { isTurned: true as const }),
      };
    });
  });
};

/** The rows of a page column by column. Where text runs to the left, the column on the right is the first, as in a mirror. */
const inColumns = (runs: readonly Run[], leftwards: boolean): Row[] => {
  if (!leftwards) return regionsOf(runs, NO_RULES).flatMap(region => region.rows);
  const seen = new Map<Piece, Run>(runs.map(run => [{ ...run, x: 0 - endOf(run) }, run]));
  return regionsOf([...seen.keys()], NO_RULES)
    .flatMap(region => region.rows)
    .map(row => ({ ...row, pieces: row.pieces.map(piece => seen.get(piece) as Run).reverse() }));
};

/** From so many words on a page that cannot be made out is one whose words say nothing. */
const GARBLED = 0.2;

/** A redaction as something to read: one for each row that it is as high as. */
const coversIn = (rect: Rect, angle: number, size: number): Letter[] => {
  const corners = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
  ].map(corner => intoFrame(angle, corner));
  const [left, right] = [Math.min(...corners.map(({ u }) => u)), Math.max(...corners.map(({ u }) => u))];
  const [top, foot] = [Math.min(...corners.map(({ v }) => v)), Math.max(...corners.map(({ v }) => v))];
  const rows = Math.max(1, Math.floor((foot - top) / (1.5 * size)));
  return Array.from({ length: rows }, (_, row) => {
    const baseline = top + ((row + 0.5) * (foot - top)) / rows + 0.3 * size;
    const [from, to] = [left, right].map(u => framePoint({ angle }, u, baseline));
    return { text: COVERED, from, to, size, angle };
  });
};

/**
 * What a page says, word by word, in the order it is read: columns one after the other, and what is set at another angle
 * at the end. What is hidden is read by itself, because something else may be written over it, and stands in its place
 * among the words. `redactions` are those with no words under them, of which nothing is known.
 */
export const readWords = (letters: readonly Letter[], redactions: readonly Rect[] = []): Pick<PageRead, 'words' | 'angle' | 'isGarbled'> => {
  const count = { row: 0, cell: 0 };
  const sizes = letters.map(({ size }) => size).sort((a, b) => a - b);
  const main = byAngle(letters)[0]?.[0] ?? 0;
  const groups = byAngle([...letters, ...redactions.flatMap(rect => coversIn(rect, main, sizes[sizes.length >> 1] ?? 12))]);
  const words = groups.flatMap(([angle, own], i) => {
    const runs = [false, true].flatMap(isHidden =>
      inBaselines(
        own.filter(letter => Boolean(letter.isHidden) === isHidden),
        angle,
      ).flatMap(row => runsIn(row, angle, isHidden)),
    );
    const leftwards = isLeftwards(runs.map(({ text }) => text).join(''));
    const rows = i ? rowsOf(runs) : inColumns(runs, leftwards);
    return rows.flatMap(row => wordsOfRow(row, angle, leftwards, count));
  });
  const known = words.filter(({ key }) => key);
  const garbled = known.filter(({ key }) => key.length > 1 && isGarbled(key)).length;
  return { words: known, angle: groups[0]?.[0] ?? 0, isGarbled: garbled > GARBLED * known.filter(isWordy).length + 2 };
};
