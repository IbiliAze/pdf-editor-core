////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { FontSpec } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Edges } from './letterEdges';
import type { UnseenWord } from './unseen';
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
  /** where each letter of `str` is, from the start of the run, when it is known for certain */
  edges?: Edges;
  /** which letters of `str` are on a layer of the file that is off, when any is */
  off?: readonly boolean[];
  /** its words, when it is not drawn and lies over a picture of them: each is as high there as the paper had it */
  words?: readonly UnseenWord[];
  /** how far from its start it may reach at the most, when that is not known */
  reach?: number;
}
