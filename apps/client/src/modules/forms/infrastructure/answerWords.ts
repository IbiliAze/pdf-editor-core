////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { measureText, removedFrom, wrapLines, type FontSpec, type FormField, type Page } from '../../document';
import { splitRedacted } from '../../export';
import type { ExportState, Words } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { asFormField, isField } from '../domain/fieldElement';
import { currentValue, isChosen, MULTILINE_SIZE, readable } from '../domain/fields';
////////////////////////////////////////////////////////////////////////////////////////??

const FONT: FontSpec = { family: 'Helvetica', bold: false, italic: false };
const PAD = 2;
const LINE = 1.2;

/** Answers where they stand on their page. A tick box is written as it is in a list of things to do. */
const wordsIn = (fields: readonly FormField[], formValues: ExportState['formValues']): Words[] =>
  fields.flatMap((field): Words[] => {
    if (field.type === 'signature') return [];
    const { x, y, w, h } = field.rect;
    if (field.type === 'checkbox' || field.type === 'radio') {
      const size = Math.min(h, MULTILINE_SIZE);
      return [
        { text: isChosen(field, currentValue(field, formValues)) ? '[x]' : '[ ]', x, width: w, baseline: y + (h + size * 0.7) / 2, size, within: field.rect },
      ];
    }
    const text = readable(field, currentValue(field, formValues));
    if (!text.trim()) return [];
    const size = Math.min(MULTILINE_SIZE, field.multiline ? h : h * 0.62);
    const widthOf = (row: string): number => measureText(row, size, FONT);
    const rows = field.multiline ? wrapLines(text, w - PAD * 2, widthOf) : [text];
    const first = field.multiline ? y + PAD + size * 0.8 : y + (h - size * LINE) / 2 + size * 0.8;
    // How a reader sets the answer is its own affair, so where in the field its words stand is not known.
    return rows.flatMap((row, i) =>
      row.trim() ? [{ text: row, x: x + PAD, width: widthOf(row), baseline: first + i * size * LINE, size, within: field.rect }] : [],
    );
  });

/** What the form of the file says, as far as it is still there and somebody sees it. */
export const answerWords = ({ formFields, formValues, parts }: ExportState, page: Page): Words[] => {
  const removed = removedFrom(page, parts);
  return wordsIn(
    (formFields[page.id] ?? []).filter(({ name, isOff }) => !isOff && !removed.includes(name)),
    formValues,
  );
};

/** What the fields say that were added here: those that are in the file, and so none that a redaction takes away. */
export const addedWords = (state: ExportState, { id }: Page): Words[] =>
  wordsIn(splitRedacted(state, id).onTop.filter(isField).map(asFormField), state.formValues);
