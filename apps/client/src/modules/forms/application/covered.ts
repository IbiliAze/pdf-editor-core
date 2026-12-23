////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rectsOverlap, type EditorElement, type FormField, type Rect } from '../../document';
import { boundsOf, kindOf } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

const overlapOf = (a: Rect, b: Rect): Rect => {
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y };
};

/**
 * The parts of a field that lie under a redaction. One that was added here lies under those that were drawn after it, as
 * everything else does; what the file brings lies under all of them.
 */
export const redactedParts = ({ elementId, rect }: Pick<FormField, 'elementId' | 'rect'>, onPage: readonly EditorElement[]): Rect[] =>
  onPage
    .slice(elementId === undefined ? 0 : onPage.findIndex(({ id }) => id === elementId) + 1)
    .flatMap(el => (kindOf(el)?.redacts ? (boundsOf(el) ?? []) : []))
    .filter(box => rectsOverlap(box, rect))
    .map(box => overlapOf(box, rect));

/** Whether nothing of it is on the page any more. A field that was added goes as a whole, because half of one cannot be filled in. */
export const isRemoved = (field: Pick<FormField, 'elementId' | 'rect'>, parts: readonly Rect[]): boolean =>
  parts.some(part => field.elementId !== undefined || (part.w >= field.rect.w && part.h >= field.rect.h));
