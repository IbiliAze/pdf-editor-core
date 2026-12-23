////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { viewTransform, type FontSpec, type PageText } from '../modules/document';
import { groupIntoBlocks } from '../modules/text/domain/blocks';
import { projectLines } from '../modules/text/domain/lines';
////////////////////////////////////////////////////////////////////////////////////////??

const FONT: FontSpec = { family: 'Arimo', bold: false, italic: false };

type Written = [text: string, x: number, y: number, size?: number];

/** What is written on a page of 400 by 300, as the editor reads it from a file: each line at a place, counted from the bottom left. */
export const wordsOn = (pageId: string, written: Written[]): PageText => {
  const items = written.map(([str, x, y, size = 12]) => ({
    str,
    transform: [size, 0, 0, size, x, y],
    width: str.length * size * 0.5,
    fontHeight: size,
    ascent: 0.8,
    descent: 0.2,
    fontName: 'f1',
    realName: 'Arial',
    font: FONT,
    hasEOL: false,
  }));
  const lines = projectLines(items, { transform: viewTransform([0, 0, 400, 300], 0) }, pageId);
  return { lines, blocks: groupIntoBlocks(lines) };
};

/** A heading by itself, and a paragraph of three lines. */
export const LETTER: Written[] = [
  ['Quarterly report', 40, 250, 20],
  ['The first line of a paragraph that goes on', 40, 180],
  ['with a second line which is as long as that', 40, 166],
  ['and then it ends here.', 40, 152],
];
