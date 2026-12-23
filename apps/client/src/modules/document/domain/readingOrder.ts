//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Rect } from './geometry';
////////////////////////////////////////////////////////////////////////////////////////??

interface Placed {
  rect: Rect;
}

/** Two boxes stand in one row when they share more than half the height of the lower one. */
const inOneRow = (a: Rect, b: Rect): boolean => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > Math.min(a.h, b.h) / 2;

const comesBefore = (a: Rect, b: Rect): boolean => (inOneRow(a, b) ? a.x < b.x : a.y + a.h / 2 < b.y + b.h / 2);

/** As a page is read: row by row, and in a row from the left. */
export const inRows = <T extends Placed>(items: readonly T[]): T[] => {
  // Row by row and not by comparing each two, because of three boxes that slope the first may share a row with the second and
  // the second with the third, and a sort by that has no answer.
  const left = [...items].sort((a, b) => a.rect.y + a.rect.h / 2 - (b.rect.y + b.rect.h / 2));
  const read: T[] = [];
  while (left.length) {
    const [first] = left;
    const row = left.filter(({ rect }) => inOneRow(first.rect, rect));
    read.push(...row.sort((a, b) => a.rect.x - b.rect.x));
    for (const item of row) left.splice(left.indexOf(item), 1);
  }
  return read;
};

/**
 * Puts new things among ones that have an order of their own already, as the fields of a form do. That order stays, whatever
 * it is: it is somebody's, and the Tab key follows it. Each new one goes right behind the nearest of those that are read
 * before it, and to the very front when none is.
 */
export const readAmong = <T extends Placed>(there: readonly T[], added: readonly T[]): T[] => {
  const behind = new Map<T | null, T[]>();
  for (const item of inRows(added)) {
    let nearest: { item: T; far: number; aside: number } | null = null;
    for (const other of there) {
      if (!comesBefore(other.rect, item.rect)) continue;
      const far = inOneRow(other.rect, item.rect) ? 0 : item.rect.y - other.rect.y;
      const aside = Math.abs(item.rect.x - other.rect.x);
      if (!nearest || far < nearest.far || (far === nearest.far && aside <= nearest.aside)) nearest = { item: other, far, aside };
    }
    const at = nearest?.item ?? null;
    behind.set(at, [...(behind.get(at) ?? []), item]);
  }
  return [...(behind.get(null) ?? []), ...there.flatMap(item => [item, ...(behind.get(item) ?? [])])];
};
