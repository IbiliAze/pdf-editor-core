/** The files a split makes: one for each range that is given, or one for all of them together. */
export const splitRanges = (ranges: string, separate: boolean): string[] =>
  separate
    ? ranges
        .split(/[,;]/)
        .map(range => range.trim())
        .filter(Boolean)
    : [ranges];
