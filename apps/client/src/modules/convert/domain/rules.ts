/** Straight lines that are drawn on a page, in the frame that its words are told in: the borders of tables, for the most part. */
export interface Rules {
  across: readonly { y: number; from: number; to: number }[];
  down: readonly { x: number; from: number; to: number }[];
  /** The middle of every small dot. Some programs draw those of their lists and do not write them. */
  dots: readonly { x: number; y: number }[];
}

export const NO_RULES: Rules = { across: [], down: [], dots: [] };

/** The same lines, with those that were drawn cell by cell in one piece. */
export const wholeLines = ({ across }: Rules): { y: number; from: number; to: number }[] => {
  const whole: { y: number; from: number; to: number }[] = [];
  for (const line of across.toSorted((a, b) => a.from - b.from)) {
    const before = whole.find(({ y, to }) => Math.abs(y - line.y) < 2 && line.from - to < 3);
    if (before) before.to = Math.max(before.to, line.to);
    else whole.push({ ...line });
  }
  return whole;
};

/** How much of one stretch another covers, from 0 to 1. */
const share = (from: number, to: number, a: number, b: number): number => (to > from ? Math.max(0, Math.min(to, b) - Math.max(from, a)) / (to - from) : 0);

const MOST = 0.7;

/** Where lines run over most of this width, from the top. A line that is drawn cell by cell is one all the same. */
export const linesAcross = ({ across }: Rules, from: number, to: number, top: number, bottom: number): number[] => {
  const at: { y: number; covered: number }[] = [];
  for (const line of across.toSorted((a, b) => a.y - b.y)) {
    if (line.y < top || line.y > bottom) continue;
    const covered = share(from, to, line.from, line.to);
    const last = at.at(-1);
    if (last && line.y - last.y < 2) last.covered += covered;
    else at.push({ y: line.y, covered });
  }
  return at.filter(({ covered }) => covered >= MOST).map(({ y }) => y);
};

/** Whether a line runs down between these two places for most of this height. */
export const isLineDown = ({ down }: Rules, left: number, right: number, top: number, bottom: number): boolean => {
  const inside = down.filter(({ x }) => x >= left && x <= right);
  return inside.reduce((sum, { from, to }) => sum + share(top, bottom, from, to), 0) >= MOST;
};
