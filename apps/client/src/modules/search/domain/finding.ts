////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { KindId } from './kinds';
import type { Match } from './match';
////////////////////////////////////////////////////////////////////////////////////////??

/** Something on a page that looks like one of the kinds, or is one of somebody's own words. */
export interface Finding {
  /** The same for as long as the page says the same, also when it is turned and read again. */
  id: string;
  kind: KindId | 'own';
  pageId: string;
  words: string;
  /** Where it is: one box for each row that it stands in. */
  parts: Match[];
}

/** Boxes that touch at an edge may differ in the last digits of their numbers. */
const NEARLY = 0.5;

const isInside = (inner: Rect, outer: Rect, nearly = 0): boolean =>
  inner.x >= outer.x - nearly &&
  inner.y >= outer.y - nearly &&
  inner.x + inner.w <= outer.x + outer.w + nearly &&
  inner.y + inner.h <= outer.y + outer.h + nearly;

/** Whether everything of it lies under boxes that are there already. */
export const isUnder = ({ parts }: Finding, boxes: readonly Rect[]): boolean => parts.every(({ cover }) => boxes.some(box => isInside(cover, box, NEARLY)));

/** What has to be covered for all of these to be gone, without a box that lies in another. */
export const coversOf = (findings: readonly Finding[]): { pageId: string; rect: Rect }[] => {
  const all = findings.flatMap(({ pageId, parts }) => parts.map(({ cover }) => ({ pageId, rect: cover })));
  return all.filter(
    ({ pageId, rect }, i) =>
      // Of two that are the same, the first stays.
      !all.some((other, j) => i !== j && other.pageId === pageId && isInside(rect, other.rect) && (j < i || !isInside(other.rect, rect))),
  );
};

export { pagesSaid } from '../../document/domain';
