/** Something that is looked for by typing: by its label, or by what else is said of it. */
export interface Findable {
  label: string;
  /** Things of one group stay together. */
  group: string;
  words?: string;
}

/** Without capitals, accents and signs, each word after one space. */
const plain = (text: string): string =>
  ` ${text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()}`;

/** How well it is meant by these words, 0 the best. Nothing when one of them is nowhere in it. */
const rankOf = ({ label, group, words = '' }: Findable, typed: string): number | null => {
  const name = plain(label);
  const all = name + plain(words) + plain(group);
  const wanted = typed.split(' ').filter(Boolean);
  if (name.startsWith(typed)) return 0;
  if (wanted.every(word => name.includes(` ${word}`))) return 1;
  if (wanted.every(word => all.includes(` ${word}`))) return 2;
  // In the middle of a word only in its own name.
  return wanted.every(word => name.includes(word) || all.includes(` ${word}`)) ? 3 : null;
};

/**
 * What every typed word is found in, the best first: "pen" means Pen before it means Open. The group with the best of them
 * comes first, whole.
 */
export const findIn = <T extends Findable>(items: readonly T[], typed: string): T[] => {
  const wanted = plain(typed);
  if (wanted === ' ') return [...items];
  const ranked = items.flatMap(item => {
    const rank = rankOf(item, wanted);
    return rank === null ? [] : [{ item, rank }];
  });
  // `sort` keeps the order of equals.
  ranked.sort((a, b) => a.rank - b.rank);
  const groups = [...new Set(ranked.map(({ item }) => item.group))];
  return groups.flatMap(group => ranked.flatMap(({ item }) => (item.group === group ? [item] : [])));
};
