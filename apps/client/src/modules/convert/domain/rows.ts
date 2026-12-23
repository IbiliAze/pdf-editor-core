//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { endOf, type Piece } from './piece';
import { runsLeft } from './seen';
////////////////////////////////////////////////////////////////////////////////////////??

/** Everything on one baseline, from the left. */
export interface Row {
  baseline: number;
  /** Of its largest type. */
  size: number;
  pieces: Piece[];
}

/** Baselines this near, as a part of the smaller type, are one. */
const SAME_ROW = 0.4;
/** From here on a gap is a space, and from there on it is one that parts two things. Both in heights of the type. */
const SPACE = 0.19;
export const APART = 1.4;

/** Type so much larger is not read in one go with what stands apart from it, though it may be as high. */
const LARGER = 1.35;

/** A raised figure stands right beside the word it belongs to, and so in its row. What is further away has a row of its own. */
const isBeside = (piece: Piece, others: readonly Piece[], gap: number): boolean =>
  others.some(other => Math.max(piece.x - endOf(other), other.x - endOf(piece)) < gap * other.size);

export const rowsOf = (pieces: readonly Piece[]): Row[] => {
  const rows: Row[] = [];
  // The largest first, so that a small figure joins the row of the words and not the other way round.
  for (const piece of pieces.toSorted((a, b) => b.size - a.size)) {
    const farFrom = ({ baseline }: Row): number => Math.abs(baseline - piece.baseline);
    const row = rows
      .filter(one => {
        const isNear = farFrom(one) <= Math.max(2, SAME_ROW * piece.size) && (one.size < LARGER * piece.size || isBeside(piece, one.pieces, 1));
        return isNear || (farFrom(one) <= SAME_ROW * one.size && isBeside(piece, one.pieces, SPACE));
      })
      .sort((a, b) => farFrom(a) - farFrom(b))
      .at(0);
    if (row) row.pieces.push(piece);
    else rows.push({ baseline: piece.baseline, size: piece.size, pieces: [piece] });
  }
  for (const { pieces: own } of rows) own.sort((a, b) => a.x - b.x);
  return rows.sort((a, b) => a.baseline - b.baseline);
};

export const gapBetween = (left: Piece, right: Piece): number => right.x - endOf(left);

/** What they say, in the order it is read. */
export const textOf = (pieces: readonly Piece[]): string => {
  const isLeftwards = pieces.some(({ text }) => runsLeft(text));
  const ordered = isLeftwards ? pieces.toReversed() : pieces;
  return ordered
    .map((piece, i) => {
      if (!i) return piece.text;
      const [left, right] = isLeftwards ? [piece, ordered[i - 1]] : [ordered[i - 1], piece];
      return (piece.spaced || gapBetween(left, right) > SPACE * Math.min(left.size, right.size) ? ' ' : '') + piece.text;
    })
    .join('');
};

/** The same for things that stand apart in one row, with a wide gap between them. */
export const textOfParts = (parts: readonly (readonly Piece[])[]): string => {
  const texts = parts.map(textOf);
  return (texts.some(runsLeft) ? texts.reverse() : texts).join('   ');
};

/** Cuts a row wherever there is a gap this wide, in heights of its type. */
export const cutRow = ({ pieces }: Pick<Row, 'pieces'>, gap: number): Piece[][] => {
  const parts: Piece[][] = [];
  let right = -Infinity;
  for (const piece of pieces) {
    if (parts.length && piece.x - right <= gap * Math.max(piece.size, parts.at(-1)?.at(-1)?.size ?? 0)) parts.at(-1)?.push(piece);
    else parts.push([piece]);
    right = Math.max(right, endOf(piece));
  }
  return parts;
};
