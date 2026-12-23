/** The files a split makes: one for each range that is given, or one for all of them together. */
export const splitRanges = (ranges: string, separate: boolean): string[] =>
  separate
    ? ranges
        .split(/[,;]/)
        .map(range => range.trim())
        .filter(Boolean)
    : [ranges];

/** Pages as somebody would write them, `1-3, 7`. They are given counted from 0, and in their order. */
export const rangeOf = (indexes: readonly number[]): string => {
  const runs: [from: number, to: number][] = [];
  for (const index of indexes) {
    const last = runs.at(-1);
    if (last && last[1] === index - 1) last[1] = index;
    else runs.push([index, index]);
  }
  return runs.map(([from, to]) => (from === to ? `${from + 1}` : `${from + 1}-${to + 1}`)).join(', ');
};
