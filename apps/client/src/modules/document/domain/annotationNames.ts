/** What lies on a page besides its content, as far as it takes to call it by a name. */
export interface Named {
  /** The object of the file that it is, as pdf.js writes it: `12R`. Null for one that is written into the list of its page. */
  ref: string | null;
  subtype: string;
  /** What it says. Two readers of a file may not make the same of every letter. */
  words: string;
}

/** Whether pdf.js calls something by the object that it is. What is no object of its own gets a number, which is another one each time. */
export const refIn = (id: string): string | null => (/^\d+R\d*$/.test(id) ? id : null);

/** pdf.js moves these to the end of the list, and nothing is remembered of them. */
const MOVED = new Set(['Widget', 'Popup']);

/** A number to know the same words by: of the letters and digits that every reader makes the same of. */
const signOf = (words: string): string => {
  let sign = 0x811c9dc5;
  for (const letter of words.replace(/[^0-9A-Za-z]/g, '')) sign = Math.imul(sign ^ letter.charCodeAt(0), 0x01000193);
  return (sign >>> 0).toString(36);
};

/**
 * A name for each thing in the list of a page, which is the same each time the file is read, and whoever reads it: what is
 * remembered of a comment with the document has to find that comment again. What is no object of its own is known by what
 * it says, because one reader leaves out what it cannot build and another counts it. Of several that say the same, it is
 * one of so many: with one more or one fewer, none of them is found, and none is taken for another.
 */
export const annotationNames = (all: readonly Named[]): string[] => {
  const names = all.map(({ ref, subtype, words }) => ref ?? (MOVED.has(subtype) ? '' : `direct:${subtype}:${signOf(words)}`));
  const isCounted = (i: number): boolean => all[i].ref === null && names[i] !== '';
  const totals = new Map<string, number>();
  for (const [i, name] of names.entries()) if (isCounted(i)) totals.set(name, (totals.get(name) ?? 0) + 1);
  const counts = new Map<string, number>();
  return names.map((name, i) => {
    if (!isCounted(i)) return name;
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    return `${name}:${count}/${totals.get(name)}`;
  });
};
