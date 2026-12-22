////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** One place where the words were found. */
export interface Match {
  pageId: string;
  lineId: string;
  /** character offsets within the run's text */
  start: number;
  end: number;
  /** display-space box around the matched characters */
  rect: Rect;
  angle: number;
  text: string;
}
