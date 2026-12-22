//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FontSpec } from './fonts';
////////////////////////////////////////////////////////////////////////////////////////??

/** "all" or a 1-based page-number range expression such as "1-3, 7". */
export type PageRange = string;

export interface Watermark {
  text: string;
  font: FontSpec;
  size: number;
  color: string;
  opacity: number;
  angle: number;
  pages: PageRange;
}

export type NumberPosition = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';

export interface PageNumbers {
  template: string;
  position: NumberPosition;
  font: FontSpec;
  size: number;
  color: string;
  margin: number;
  startAt: number;
  pages: PageRange;
}

export interface TextBand {
  left: string;
  center: string;
  right: string;
  font: FontSpec;
  size: number;
  color: string;
  margin: number;
  pages: PageRange;
}

export interface DocDecorations {
  watermark?: Watermark;
  pageNumbers?: PageNumbers;
  header?: TextBand;
  footer?: TextBand;
}
