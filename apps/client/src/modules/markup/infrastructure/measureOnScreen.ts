////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { measureText, windowOf, type Page } from '../../document';
import type { ExportState, HiddenArea, Words } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { AS_DRAWN, layMeasure, MEASURE_FONT, measureInWords, type MeasureElement, type MeasureLayout, type Scale } from '../domain/measure';
////////////////////////////////////////////////////////////////////////////////////////??

/** A measurement as the screen lays it out. */
export const layMeasureOnScreen = (el: Pick<MeasureElement, 'points' | 'size' | 'open'>, scale: Scale | undefined, page: Page): MeasureLayout =>
  layMeasure(el, measureInWords(el, scale ?? AS_DRAWN), (text, size) => measureText(text, size, MEASURE_FONT), windowOf(page));

type Seen = Pick<ExportState, 'pages' | 'parts'>;

const labelOf = (el: MeasureElement, { pages, parts }: Seen): MeasureLayout['label'] => {
  const page = pages.find(({ id }) => id === el.pageId);
  return page ? layMeasureOnScreen(el, parts.measure, page).label : null;
};

/** What a measurement says, for a file of words. */
export const measureWords = (el: MeasureElement, state: Seen): Words[] => {
  const label = labelOf(el, state);
  if (!label) return [];
  const { text, x, baseline, ground } = label;
  return [{ text, x, width: ground.w - 2 * (x - ground.x), baseline, size: el.size, bold: MEASURE_FONT.bold }];
};

/** Its number stands on a ground of its own, or a drawing under it would make it hard to read. */
export const measureHides = (el: MeasureElement, state: Seen): HiddenArea[] => {
  const label = labelOf(el, state);
  return label ? [label.ground] : [];
};
