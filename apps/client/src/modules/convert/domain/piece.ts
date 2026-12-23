/** A word that is seen on a page, or several that stand together. Where it is is told in a frame that `angle` turns into place, as with a `Line`. */
export interface Piece {
  text: string;
  x: number;
  width: number;
  baseline: number;
  size: number;
  bold: boolean;
  /** 0 to 359. */
  angle: number;
  /** A space stood before it, so that it is a word of its own however near the last one is. */
  spaced: boolean;
}

export const endOf = ({ x, width }: Pick<Piece, 'x' | 'width'>): number => x + width;
export const upright = (angle: number): number => ((Math.round(angle) % 360) + 360) % 360;
