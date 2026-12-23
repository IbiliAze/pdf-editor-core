const plain = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const digitsOf = (text: string): string => text.replace(/\D/gu, '');

/** How many letters have to be changed, put in or taken out to make one text of the other. */
const apart = (a: string, b: string): number => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const [i, letter] of [...a].entries()) {
    const next = [i + 1];
    for (let n = 1; n <= b.length; n += 1) next.push(Math.min(row[n] + 1, next[n - 1] + 1, row[n - 1] + (letter === b[n - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
};

/**
 * Whether what was read is this text, with up to a third of its letters misread. Not so with a digit: whoever looks for a
 * number looks for all of it.
 */
export const isMisreadingOf = (read: string, text: string): boolean => {
  const [a, b] = [plain(read), plain(text)];
  return digitsOf(a) === digitsOf(b) && apart(a, b) <= Math.floor(b.length / 3);
};
