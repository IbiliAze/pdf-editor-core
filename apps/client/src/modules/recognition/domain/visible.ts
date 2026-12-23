////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { cornersOf, framePoint, isCovered, type Line, type Rect, type Span } from '../../document/domain';
import type { HiddenArea } from '../../workspace/application/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** What was made to cover the word beside it may come this near, as a part of the size of the type. */
const TOUCHED = 0.1;

/** Whether something lies over a word, or over part of it. */
const isUnder = ({ x, extent }: Span, { angle, baseline, fontHeight }: Line, areas: readonly HiddenArea[]): boolean => {
  const height = fontHeight * 0.7;
  const spare = TOUCHED * fontHeight;
  return isCovered(cornersOf({ x, y: baseline - height, w: extent.right - x, h: height }, angle), areas, () => ({ across: spare, down: spare }));
};

/** The words of a line that somebody sees: none that something was put over, and none outside the part of the page that is shown. */
export const visibleWords = (line: Line, areas: readonly HiddenArea[], { x, y, w, h }: Rect): Span[] =>
  line.spans.filter(span => {
    if (!span.str.trim()) return false;
    const middle = framePoint(line, (span.x + span.extent.right) / 2, line.baseline - line.fontHeight * 0.35);
    return middle.x >= x && middle.x <= x + w && middle.y >= y && middle.y <= y + h && !isUnder(span, line, areas);
  });
