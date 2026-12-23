////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { shownChoice, type FormField, type FormValue } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Match } from '../domain/match';
////////////////////////////////////////////////////////////////////////////////////////??

/** How far the line around a field may reach past it. */
const FIELD_EDGE = 1;

/**
 * What a field shows now, in words. A tick is none. Of one that nobody sees it is what its file says: something typed under
 * its name was typed for another, and may not reach it.
 */
export const answerIn = (field: FormField, answers: Readonly<Record<string, FormValue>>): string => {
  const value = (field.isOff ? undefined : answers[field.name]) ?? field.defaultValue;
  if (typeof value === 'boolean') return '';
  // A list shows the words of a choice, and the file may keep others for it.
  return [value]
    .flat()
    .map(chosen => shownChoice(field.options, chosen))
    .join(' ');
};

/** Words in an answer are covered with their whole field: where in it a letter is drawn is for the reader of the file to say. */
export const matchInField = ({ id, pageId, rect, isHidden }: FormField, text: string, start: number, end: number): Match => ({
  pageId,
  lineId: id,
  start,
  end,
  rect,
  cover: { x: rect.x - FIELD_EDGE, y: rect.y - FIELD_EDGE, w: rect.w + 2 * FIELD_EDGE, h: rect.h + 2 * FIELD_EDGE },
  angle: 0,
  text: text.slice(start, end),
  ...(isHidden && { isHidden }),
});
