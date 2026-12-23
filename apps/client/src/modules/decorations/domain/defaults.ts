////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { BatesNumbers, PageNumbers, TextBand, Watermark } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { defaultFont } from './layout';
////////////////////////////////////////////////////////////////////////////////////////??

// What each starts as. Their greys are put into the document, so they follow no theme.

export const newWatermark = (): Watermark => ({
  text: 'DRAFT',
  font: { ...defaultFont, bold: true },
  size: 72,
  color: '#9ca3af',
  opacity: 0.25,
  angle: 45,
  pages: 'all',
});

export const newPageNumbers = (): PageNumbers => ({
  template: 'Page {n} of {N}',
  position: 'bc',
  font: defaultFont,
  size: 9,
  color: '#6b7280',
  margin: 28,
  startAt: 1,
  pages: 'all',
});

/** In black, and at the bottom right, where somebody who leafs through a bundle looks for it. */
export const newBates = (): BatesNumbers => ({
  prefix: '',
  digits: 6,
  first: 1,
  suffix: '',
  position: 'br',
  font: defaultFont,
  size: 9,
  color: '#111827',
  margin: 28,
  pages: 'all',
});

/** A header starts with the file's name, and a footer with nothing. */
export const newBand = (center = ''): TextBand => ({ left: '', center, right: '', font: defaultFont, size: 9, color: '#6b7280', margin: 28, pages: 'all' });
