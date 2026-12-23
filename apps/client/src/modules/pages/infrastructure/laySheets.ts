////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  clip,
  concatTransformationMatrix,
  decodePDFRawStream,
  drawObject,
  endMarkedContent,
  endPath,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFObjectCopier,
  PDFOperator,
  PDFOperatorNames,
  PDFRawStream,
  PDFStream,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setGraphicsState,
  type PDFObject,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { multiply, viewTransform, visibleBox, type Matrix, type ViewBox } from '../../document';
import type { ExportOptions, ExportRun } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { sheetsOf } from '../domain/sheets';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { marksOn } from './marks';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the file says of itself. The rest leads to pages that are not in this one, or is not for paper. */
const KEPT = ['Lang', 'OCProperties', 'OutputIntents'].map(key => PDFName.of(key));

const FRAME = { borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 };

/** On a sheet there are no fields, so the answers are written into the pages while there still are. */
export const drawAnswers = async (run: ExportRun): Promise<void> => {
  if (run.options.sheets) run.options = { ...run.options, flattenForms: true };
};

const bytesOf = (stream: PDFObject | undefined): Uint8Array => {
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
  throw new Error('It is no stream.');
};

/** A page's own drawing, which may be in pieces that go on from one another. */
const contentOf = ({ node }: PDFPage): Uint8Array => {
  const contents = node.Contents();
  if (!contents) return new Uint8Array();
  const pieces = contents instanceof PDFArray ? contents.asArray().map((_, i) => bytesOf(contents.lookup(i))) : [bytesOf(contents)];
  const all = new Uint8Array(pieces.reduce((length, piece) => length + piece.length + 1, 0));
  let at = 0;
  for (const piece of pieces) {
    all.set(piece, at);
    // A piece may end in the middle of a line, and the next one begins a word.
    all[at + piece.length] = 10;
    at += piece.length + 1;
  }
  return all;
};

const AS_IT_IS: Matrix = [1, 0, 0, 1, 0, 0];

/** One drawing that goes on a sheet, and where in the coordinates of its page. */
interface Drawing {
  ref: PDFRef;
  at: Matrix;
  layer?: PDFObject;
}

interface Finished {
  box: ViewBox;
  /** From the page's own coordinates to those it is seen in, from the top left. */
  toDisplay: Matrix;
  w: number;
  h: number;
  drawings: Drawing[];
}

/** Takes a page over into the new file as drawings, in whatever way it is turned. */
const takeOver = (page: PDFPage, out: PDFDocument, copier: PDFObjectCopier): Finished => {
  const { node } = page;
  const box = visibleBox(page.getMediaBox(), page.getCropBox());
  const unit = node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
  const rotation = page.getRotation().angle;
  const [width, height] = [(box[2] - box[0]) * unit, (box[3] - box[1]) * unit];
  const [w, h] = rotation % 180 === 0 ? [width, height] : [height, width];

  const resources = node.Resources();
  const group = node.get(PDFName.of('Group'));
  const content = out.context.flateStream(contentOf(page), {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: box,
    Resources: resources ? copier.copy(resources) : {},
    // It says how the page's transparency is reckoned, and holds for the page as a whole.
    ...(group && { Group: copier.copy(group) }),
  });
  const marks = marksOn(page).marks.map((mark): Drawing => {
    const layer = mark.layer && copier.copy(mark.layer);
    if ('plain' in mark) {
      const { operators, opacity, blend } = mark.plain;
      const Look = { Type: 'ExtGState', CA: opacity, ca: opacity, BM: blend };
      const plain = out.context.formXObject([setGraphicsState('Look'), ...operators], { BBox: box, Resources: { ExtGState: { Look } } });
      return { ref: out.context.register(plain), at: AS_IT_IS, layer };
    }
    const { look, at } = mark;
    const ref = copier.copy(look);
    const { dict } = out.context.lookup(ref, PDFStream);
    dict.set(PDFName.of('Type'), PDFName.of('XObject'));
    dict.set(PDFName.of('Subtype'), PDFName.of('Form'));
    return { ref, at, layer };
  });
  return {
    box,
    toDisplay: viewTransform(box, rotation, unit),
    w,
    h,
    drawings: [{ ref: out.context.register(content), at: AS_IT_IS }, ...marks],
  };
};

const PROPERTIES = PDFName.of('Properties');

/**
 * Puts what these draw on a layer of the file, where a reader hides it as long as the layer is off. It is said on the
 * sheet and not in the drawing, which marks on other layers may share.
 */
const onLayer = (sheet: PDFPage, layer: PDFObject, operators: PDFOperator[]): PDFOperator[] => {
  const { Resources } = sheet.node.normalizedEntries();
  const named = Resources.lookupMaybe(PROPERTIES, PDFDict) ?? sheet.doc.context.obj({});
  Resources.set(PROPERTIES, named);
  const key = named.uniqueKey('Layer');
  named.set(key, layer);
  return [PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of('OC'), key]), ...operators, endMarkedContent()];
};

/**
 * Lays the pages of a finished file on sheets of paper, several to a side or as a booklet. It writes a new file and takes
 * over what is drawn on the pages and nothing else, so what was left out of the first is not in this one either.
 */
export const laySheets = async (bytes: Uint8Array, { sheets, onProgress }: ExportOptions): Promise<Uint8Array> => {
  if (!sheets) return bytes;
  onProgress?.('Laying out sheets…', 0.97);
  // pdf-lib would write its own name into a file that it opens.
  const finished = await PDFDocument.load(bytes, { updateMetadata: false });
  const out = await PDFDocument.create({ updateMetadata: false });
  const copier = PDFObjectCopier.for(finished.context, out.context);
  for (const key of KEPT) {
    const value = finished.catalog.get(key);
    if (value) out.catalog.set(key, copier.copy(value));
  }
  const about = finished.context.trailerInfo.Info;
  if (about) out.context.trailerInfo.Info = copier.copy(about);

  const pages = finished.getPages().map((page, i) => {
    try {
      return takeOver(page, out, copier);
    } catch (error) {
      console.warn(`Could not take over page ${i + 1}`, error);
      throw new Error(`Page ${i + 1} could not be put on sheets. Download the file with one page per sheet.`);
    }
  });

  for (const { width, height, pages: placed } of sheetsOf(pages, sheets)) {
    const sheet = out.addPage([width, height]);
    for (const { page: index, x, y, w, h } of placed) {
      const page = pages[index];
      const scale = w / page.w;
      // From the top left, as it is seen, to the bottom left, as a sheet is counted.
      const onSheet = multiply([scale, 0, 0, -scale, x, height - y], page.toDisplay);
      const [left, foot, right, top] = page.box;
      sheet.pushOperators(pushGraphicsState(), concatTransformationMatrix(...onSheet), rectangle(left, foot, right - left, top - foot), clip(), endPath());
      for (const { ref, at, layer } of page.drawings) {
        const key = sheet.node.newXObject('Page', ref);
        const drawn = [pushGraphicsState(), concatTransformationMatrix(...at), drawObject(key), popGraphicsState()];
        sheet.pushOperators(...(layer ? onLayer(sheet, layer, drawn) : drawn));
      }
      sheet.pushOperators(popGraphicsState());
      if (sheets.frames) sheet.drawRectangle({ x, y: height - y - h, width: w, height: h, ...FRAME });
    }
  }
  return out.save();
};
