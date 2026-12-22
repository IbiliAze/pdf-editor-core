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
}

export const totalRotation = (p: Page): number => (((p.intrinsicRotation + p.rotation) % 360) + 360) % 360;
