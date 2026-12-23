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
  /** the box that has to go when they are removed: never less than the letters, and more when it is not known where they are */
  cover: Rect;
  angle: number;
  text: string;
  /** Nobody sees it on its page: it is on a layer that is off, or in a field that is hidden. */
  isHidden?: boolean;
  /** Somebody chose to leave it as it is. */
  leftOut?: boolean;
}
