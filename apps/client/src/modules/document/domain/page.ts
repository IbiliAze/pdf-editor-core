//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Rect } from './geometry';
////////////////////////////////////////////////////////////////////////////////////////??

/** A PDF file that was opened. Several can be open at once, when pages of one are added to another. */
export interface SourceFile {
  id: string;
  name: string;
  /** the bytes as they came. Whatever takes ownership of a buffer is given a copy */
  bytes: ArrayBuffer;
  pageCount: number;
  encrypted: boolean;
  /** an XFA-only form: its fields live in XML, not in AcroForm widgets */
  xfaOnly?: boolean;
}

export type PageSource = { kind: 'pdf'; docId: string; pageIndex: number } | { kind: 'blank' };

export type Rotation = 0 | 90 | 180 | 270;

/**
 * One page of the document being assembled. `width`/`height` are the display
 * size at scale 1 with the total rotation applied, so they swap on 90/270.
 */
export interface Page {
  id: string;
  source: PageSource;
  /** the source page's own /Rotate value */
  intrinsicRotation: number;
  /** rotation the user added on top of the intrinsic one */
  rotation: Rotation;
  width: number;
  height: number;
  /**
   * The part of it that is shown, in its display units as it is turned now. It is a window and nothing more: whatever is on
   * the page keeps the coordinates of the whole page, and what lies outside is hidden, not gone.
   */
  crop?: Rect;
}

export const wholeOf = ({ width, height }: Page): Rect => ({ x: 0, y: 0, w: width, h: height });

/** The part of a page that is seen: what it was cropped to, or all of it. What is placed by a page's edges goes by these. */
export const windowOf = (page: Page): Rect => page.crop ?? wholeOf(page);

export const totalRotation = (p: Page): number => (((p.intrinsicRotation + p.rotation) % 360) + 360) % 360;
