////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import {
  beginText,
  concatTransformationMatrix,
  drawObject,
  endText,
  nextLine,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  popGraphicsState,
  pushGraphicsState,
  rotateAndSkewTextRadiansAndTranslate,
  setCharacterSpacing,
  setCharacterSqueeze,
  setFontAndSize,
  setLineHeight,
  setTextMatrix,
  setTextRise,
  setWordSpacing,
  showText,
  type PDFFont,
  type PDFHexString,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { fileOf, installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Line } from '../../document';
import { installContexts } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { text } from '..';
////////////////////////////////////////////////////////////////////////////////////////??

// The widths are pdf-lib's, from the font itself. The page's own stand-in fonts are nowhere near them here, so an edge
// that is right was read and not estimated.

const SIZE = 20;

beforeEach(() => {
  installEngine();
  installContexts([text]);
});
afterEach(() => openDocument.get().closeDocument());

/** Opens a page of these operators, and gives its lines as they were read. */
const linesOf = async (write: (font: PDFFont, doc: PDFDocument) => PDFOperator[], { angle = 0, unit = 1 } = {}): Promise<{ lines: Line[]; font: PDFFont }> => {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await readFile(resolve(__dirname, '../../../../public/fonts/arimo-regular.ttf')));
  const page = doc.addPage([400, 300]);
  page.node.setFontDictionary(PDFName.of('F1'), font.ref);
  if (angle) page.setRotation({ type: 'degrees' as never, angle });
  if (unit !== 1) page.node.set(PDFName.of('UserUnit'), PDFNumber.of(unit));
  page.pushOperators(...write(font, doc));
  await openDocument.get().openFile(fileOf(await doc.save()));
  await openDocument.get().ensureAllPageText();
  const [{ id }] = openDocument.get().pages;
  return { lines: openDocument.get().pageText[id].lines, font };
};

const at = (x: number, y: number) => setTextMatrix(1, 0, 0, 1, x, y);
const inFont = setFontAndSize('F1', SIZE);

/** The letters of a line with their edges, without the gaps. */
const letters = (line: Line): [string, number, number][] =>
  line.spans.flatMap(({ str, edges }) => [...str].map((letter, i): [string, number, number] => [letter, ...(edges?.[i] ?? ([NaN, NaN] as const))]));

const edgesOf = (line: Line, word: string): [number, number] => {
  const from = line.text.indexOf(word);
  const found = letters(line).slice(from, from + word.length);
  return [found[0][1], found.at(-1)?.[2] ?? NaN];
};

describe('where each letter is', () => {
  it('follows the widths of the font of the file', async () => {
    const { lines, font } = await linesOf(f => [beginText(), inFont, at(30, 200), showText(f.encodeText('illiWWWW')), endText()]);
    const [from, to] = edgesOf(lines[0], 'WWWW');
    expect(from).toBeCloseTo(30 + font.widthOfTextAtSize('illi', SIZE), 1);
    expect(to).toBeCloseTo(30 + font.widthOfTextAtSize('illiWWWW', SIZE), 1);
  });

  it('counts the space between letters and words, and the squeeze', async () => {
    const { lines, font } = await linesOf(f => [
      beginText(),
      inFont,
      setCharacterSpacing(2),
      setWordSpacing(0),
      setCharacterSqueeze(50),
      at(30, 200),
      showText(f.encodeText('illiWWWW')),
      endText(),
    ]);
    const [from, to] = edgesOf(lines[0], 'WWWW');
    expect(from).toBeCloseTo(30 + (font.widthOfTextAtSize('illi', SIZE) + 4 * 2) / 2, 1);
    // The space after the last letter is not part of it.
    expect(to).toBeCloseTo(30 + (font.widthOfTextAtSize('illiWWWW', SIZE) + 7 * 2) / 2, 1);
  });

  it('counts what a single piece of text is moved by inside', async () => {
    const { lines, font } = await linesOf((f, doc) => [
      beginText(),
      inFont,
      at(30, 200),
      PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [
        doc.context.obj([f.encodeText('il') as PDFHexString, PDFNumber.of(-100), f.encodeText('WW') as PDFHexString]) as never,
      ]),
      endText(),
    ]);
    expect(edgesOf(lines[0], 'WW')[0]).toBeCloseTo(30 + font.widthOfTextAtSize('il', SIZE) + 0.1 * SIZE, 1);
  });

  it('follows the text from line to line, raised or not', async () => {
    const { lines, font } = await linesOf(f => [
      beginText(),
      inFont,
      setLineHeight(30),
      at(30, 200),
      showText(f.encodeText('first')),
      nextLine(),
      setTextRise(3),
      showText(f.encodeText('illiWW')),
      endText(),
    ]);
    expect(lines.map(line => line.text)).toEqual(['first', 'illiWW']);
    expect(edgesOf(lines[1], 'WW')[0]).toBeCloseTo(30 + font.widthOfTextAtSize('illi', SIZE), 1);
  });

  it('follows what the page is drawn through: a scale, a turn, a form inside it', async () => {
    const { lines, font } = await linesOf((f, doc) => {
      const form = doc.context.formXObject([beginText(), inFont, at(10, 10), showText(f.encodeText('illiWW')), endText()], {
        BBox: [0, 0, 400, 300],
        Matrix: [1, 0, 0, 1, 20, 40],
        Resources: { Font: { F1: f.ref } },
      });
      doc.getPage(0).node.setXObject(PDFName.of('X1'), doc.context.register(form));
      return [pushGraphicsState(), concatTransformationMatrix(1.5, 0, 0, 1.5, 5, 5), drawObject('X1'), popGraphicsState()];
    });
    const [from, to] = edgesOf(lines[0], 'WW');
    expect(from).toBeCloseTo(5 + 1.5 * (30 + font.widthOfTextAtSize('illi', SIZE)), 1);
    expect(to).toBeCloseTo(5 + 1.5 * (30 + font.widthOfTextAtSize('illiWW', SIZE)), 1);
  });

  it('keeps to the run of a text at an angle, and of a page that is turned', async () => {
    const slanted = await linesOf(f => [
      beginText(),
      inFont,
      rotateAndSkewTextRadiansAndTranslate(Math.PI / 6, 0, 0, 60, 60),
      showText(f.encodeText('illiWW')),
      endText(),
    ]);
    const [line] = slanted.lines;
    expect(edgesOf(line, 'WW')[0] - line.x).toBeCloseTo(slanted.font.widthOfTextAtSize('illi', SIZE), 1);

    const turned = await linesOf(f => [beginText(), inFont, at(30, 200), showText(f.encodeText('illiWW')), endText()], { angle: 90 });
    expect(edgesOf(turned.lines[0], 'WW')[0] - turned.lines[0].x).toBeCloseTo(turned.font.widthOfTextAtSize('illi', SIZE), 1);
  });

  it('grows with a page whose unit is larger than a point', async () => {
    const { lines, font } = await linesOf(f => [beginText(), inFont, at(30, 200), showText(f.encodeText('illiWW')), endText()], { unit: 2 });
    const [from, to] = edgesOf(lines[0], 'WW');
    expect(from).toBeCloseTo(2 * (30 + font.widthOfTextAtSize('illi', SIZE)), 1);
    expect(to).toBeCloseTo(2 * (30 + font.widthOfTextAtSize('illiWW', SIZE)), 1);
    expect(lines[0].x + lines[0].width).toBeCloseTo(to, 1);
  });

  it('gives a text that is drawn twice, to look bold, one set of edges', async () => {
    const { lines, font } = await linesOf(f => {
      const word = f.encodeText('illiWW');
      return [beginText(), inFont, at(30, 200), showText(word), at(30.4, 200), showText(word), endText()];
    });
    expect(letters(lines[0]).every(([, from, to]) => to >= from)).toBe(true);
    expect(edgesOf(lines[0], 'WW')[0]).toBeCloseTo(30 + font.widthOfTextAtSize('illi', SIZE), 0);
  });

  it('puts a gap between the letters beside it', async () => {
    const { lines, font } = await linesOf(f => [beginText(), inFont, at(30, 200), showText(f.encodeText('ill WW')), endText()]);
    const [, from, to] = letters(lines[0])[3];
    expect(from).toBeCloseTo(30 + font.widthOfTextAtSize('ill', SIZE), 1);
    expect(to).toBeCloseTo(30 + font.widthOfTextAtSize('ill ', SIZE), 1);
  });
});
