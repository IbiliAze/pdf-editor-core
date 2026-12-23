////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  adjustDimsForRotation,
  degrees,
  drawCheckMark,
  drawEllipse,
  drawRectangle,
  drawTextField,
  popGraphicsState,
  pushGraphicsState,
  rotateInPlace,
  type PDFDocument,
  type PDFFont,
  type PDFOperator,
  type PDFRef,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { wrapLines, type Rotation } from '../../document';
import { colorOf, sanitizeForFont, widthOf } from '../../export';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { FRAME_COLOR } from '../domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

/** A field as it is drawn in the file: everything in the units of its page, which are not always points. */
export interface Look {
  width: number;
  height: number;
  /** What the drawing is turned by in its box, against the clock, so that it stands upright on the page as it is shown. */
  rotation: Rotation;
  /** How thick the line around it is. 0 for none. */
  frame: number;
  color: string;
  /** How many points one unit is. */
  unit: number;
}

/** Between the frame and the words. */
const PAD = 2;
export const LINE_HEIGHT = 1.2;
const ASCENT = 0.8;

const STRAIGHT = { rotate: degrees(0), xSkew: degrees(0), ySkew: degrees(0) } as const;

/** Its width and its height to whoever reads it. */
const upright = ({ width, height, rotation }: Look): { width: number; height: number } => adjustDimsForRotation({ width, height }, rotation);

/** Every picture stands in a box of its own that begins at 0, and is turned inside it: some readers, and whoever flattens it, look no further. */
const pictureOf = (out: PDFDocument, look: Look, drawn: PDFOperator[], font?: PDFFont): PDFRef => {
  const { width, height, rotation } = look;
  return out.context.register(
    out.context.formXObject([pushGraphicsState(), ...rotateInPlace({ width, height, rotation }), ...drawn, popGraphicsState()], {
      BBox: out.context.obj([0, 0, width, height]),
      Matrix: out.context.obj([1, 0, 0, 1, 0, 0]),
      Resources: font ? { Font: { [font.name]: font.ref } } : {},
    }),
  );
};

const frameAround = (look: Look): PDFOperator[] => {
  const { width, height } = upright(look);
  const { frame } = look;
  if (!frame) return [];
  return drawRectangle({
    x: frame / 2,
    y: frame / 2,
    width: width - frame,
    height: height - frame,
    borderWidth: frame,
    color: undefined,
    borderColor: colorOf(FRAME_COLOR),
    ...STRAIGHT,
  });
};

/** A box with nothing in it. */
export const emptyPicture = (out: PDFDocument, look: Look): PDFRef => pictureOf(out, look, frameAround(look));

/** Words in a field: in the middle of a low one, and from the top of one with several lines. */
export const textPicture = (
  out: PDFDocument,
  look: Look,
  text: string,
  { font, size, multiline }: { font: PDFFont; size: number; multiline: boolean },
): PDFRef => {
  const { width, height } = upright(look);
  const pad = look.frame + PAD / look.unit;
  // What the font has no sign for is left out of the picture. The answer itself keeps it.
  const clean = sanitizeForFont(multiline ? text : text.replace(/\s+/g, ' '), font);
  const lines = multiline ? wrapLines(clean, width - pad * 2, line => widthOf(font, line, size)) : [clean];
  const first = multiline ? height - pad - size * ASCENT : (height - font.heightAtSize(size, { descender: false })) / 2;
  return pictureOf(
    out,
    look,
    drawTextField({
      x: look.frame / 2,
      y: look.frame / 2,
      width: width - look.frame,
      height: height - look.frame,
      borderWidth: look.frame,
      color: undefined,
      borderColor: look.frame ? colorOf(FRAME_COLOR) : undefined,
      textColor: colorOf(look.color),
      font: font.name,
      fontSize: size,
      padding: 0,
      textLines: lines.flatMap((line, i) => (line ? [{ encoded: font.encodeText(line), x: pad, y: first - i * size * LINE_HEIGHT }] : [])),
    }),
    font,
  );
};

export const tickPicture = (out: PDFDocument, look: Look, isOn: boolean): PDFRef => {
  const { width, height } = upright(look);
  const least = Math.min(width, height);
  const tick = drawCheckMark({ x: width / 2, y: height / 2, size: least / 2, thickness: least * 0.11, color: colorOf(look.color) });
  return pictureOf(out, look, [...frameAround(look), ...(isOn ? tick : [])]);
};

/** A round button, with a dot in it when it is on. */
export const dotPicture = (out: PDFDocument, look: Look, isOn: boolean): PDFRef => {
  const { width, height } = upright(look);
  const { frame } = look;
  const radius = (Math.min(width, height) - frame) / 2;
  const middle = { x: width / 2, y: height / 2 };
  const ring = drawEllipse({ ...middle, xScale: radius, yScale: radius, color: undefined, borderColor: colorOf(FRAME_COLOR), borderWidth: frame });
  const dot = drawEllipse({ ...middle, xScale: radius * 0.5, yScale: radius * 0.5, color: colorOf(look.color), borderColor: undefined, borderWidth: 0 });
  return pictureOf(out, look, [...(frame ? ring : []), ...(isOn ? dot : [])]);
};
