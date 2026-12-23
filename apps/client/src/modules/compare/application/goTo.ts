////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { comparison } from './comparison';
////////////////////////////////////////////////////////////////////////////////////////??

/** Shows a change on its pages. */
export const goTo = (id: string): void => comparison.set(({ went }) => ({ current: id, went: went + 1 }));

/** The next change, or the one before. It stops at both ends. */
export const stepBy = (by: 1 | -1): void => {
  const { changes, current } = comparison.get();
  const at = changes.findIndex(({ id }) => id === current);
  const next = changes.at(Math.min(changes.length - 1, Math.max(0, at < 0 ? 0 : at + by)));
  if (next) goTo(next.id);
};
