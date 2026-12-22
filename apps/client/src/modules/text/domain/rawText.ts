////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { FontSpec } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * One pdf.js text item, kept in raw PDF text space so lines can be
 * re-projected whenever the page rotation changes.
 */
export interface RawItem {
  str: string;
  /** raw PDF text-space transform [a,b,c,d,e,f] */
  transform: number[];
  /** advance length of the run in PDF user units */
  width: number;
  /** font height in PDF user units */
  fontHeight: number;
  /** ascent / descent as a fraction of the font height */
  ascent: number;
  descent: number;
  /** pdf.js font id, e.g. "g_d0_f1" */
  fontName: string;
  /** the font's real name from the PDF, when resolvable */
  realName: string;
  font: FontSpec;
  hasEOL: boolean;
}
