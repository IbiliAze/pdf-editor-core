////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { measureText, wrapLines, type FontSpec } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

/** How many rows a paragraph takes at a width, broken where the exporter breaks it. */
export const rowsOf = (text: string, width: number, size: number, font: FontSpec): number =>
  wrapLines(text, width, words => measureText(words, size, font)).length;
