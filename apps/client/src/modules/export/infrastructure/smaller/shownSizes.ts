////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef, decodePDFRawStream, type PDFDocument, type PDFObject, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { multiply, type Matrix } from '../../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { eachOperator } from '../../domain/operators';
import type { Size } from '../../domain/smaller';
////////////////////////////////////////////////////////////////////////////////////////??

/** A picture where something puts it: the square from 0 to 1, turned into place. */
interface Placed {
  ref: PDFRef;
  matrix: Matrix;
}

const UPRIGHT: Matrix = [1, 0, 0, 1, 0, 0];
/** A part in a part in a part: further down than this is a file that goes round in a circle. */
const DEEPEST = 12;
/** One pattern may be drawn a thousand times. The largest few say all there is to know. */
const MOST_PLACES = 8;

const matrixOf = (dict: PDFDict, name = 'Matrix'): Matrix => {
  const own = dict.lookup(PDFName.of(name));
  const numbers = own instanceof PDFArray ? own.asArray().map((_, i) => own.lookup(i)) : [];
  return numbers.length === 6 && numbers.every(each => each instanceof PDFNumber)
    ? (numbers.map(each => (each as PDFNumber).asNumber()) as unknown as Matrix)
    : UPRIGHT;
};
const sizeOf = ([a, b, c, d]: Matrix): Size => ({ width: Math.hypot(a, b), height: Math.hypot(c, d) });

/** Finds how large the pictures of a document are shown, by going through all that its pages draw. */
class Finder {
  private readonly known = new Map<PDFObject, Placed[]>();

  constructor(private readonly doc: PDFDocument) {}

  /** What `bytes` draw, with the names that `resources` give things. */
  private drawnBy(bytes: Uint8Array, resources: PDFDict | undefined, depth: number): Placed[] {
    const placed: Placed[] = [];
    const saved: Matrix[] = [];
    let matrix = UPRIGHT;
    const named = (kind: string, name: string): PDFObject | undefined => {
      const all = resources?.lookup(PDFName.of(kind));
      return all instanceof PDFDict ? all.get(PDFName.of(name)) : undefined;
    };
    const put = (object: PDFObject | undefined, at: Matrix): void => {
      for (const { ref, matrix: own } of this.in(object, resources, depth + 1)) placed.push({ ref, matrix: multiply(at, own) });
    };
    eachOperator(bytes, (operator, operands) => {
      const last = operands.at(-1);
      if (operator === 'q') saved.push(matrix);
      else if (operator === 'Q') matrix = saved.pop() ?? UPRIGHT;
      else if (operator === 'cm' && operands.length === 6) matrix = multiply(matrix, operands.map(Number) as unknown as Matrix);
      else if (typeof last !== 'string') return;
      else if (operator === 'Do') put(named('XObject', last), matrix);
      // A pattern lies on the page, whatever the page is turned by where it is used.
      else if (operator === 'scn' || operator === 'SCN') put(named('Pattern', last), UPRIGHT);
      else if (operator === 'gs') {
        const state = this.doc.context.lookup(named('ExtGState', last));
        const mask = state instanceof PDFDict ? state.lookup(PDFName.of('SMask')) : undefined;
        if (mask instanceof PDFDict) put(mask.get(PDFName.of('G')), matrix);
      }
    });
    return largest(placed);
  }

  /** The pictures in something that is drawn as one: itself, or what it draws. */
  private in(object: PDFObject | undefined, inherited: PDFDict | undefined, depth: number): Placed[] {
    const stream = this.doc.context.lookup(object);
    if (!(stream instanceof PDFRawStream) || depth > DEEPEST) return [];
    if (stream.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')) return object instanceof PDFRef ? [{ ref: object, matrix: UPRIGHT }] : [];
    const known = this.known.get(stream);
    if (known) return known;
    // Something that draws itself finds nothing the second time.
    this.known.set(stream, []);
    const resources = stream.dict.lookup(PDFName.of('Resources'));
    const own = matrixOf(stream.dict);
    const drawn = this.drawnBy(decoded(stream), resources instanceof PDFDict ? resources : inherited, depth).map(({ ref, matrix }) => ({
      ref,
      matrix: multiply(own, matrix),
    }));
    this.known.set(stream, drawn);
    return drawn;
  }

  /** The looks of what is stuck on a page. A look is fitted into the place it has there. */
  private onTopOf(page: PDFPage): Placed[] {
    const annotations = page.node.Annots();
    return (annotations?.asArray() ?? []).flatMap((_, i) => {
      const annotation = annotations?.lookup(i);
      const looks = annotation instanceof PDFDict ? annotation.lookup(PDFName.of('AP')) : undefined;
      if (!(annotation instanceof PDFDict) || !(looks instanceof PDFDict)) return [];
      return looks.values().flatMap(look => {
        const states = this.doc.context.lookup(look);
        return (states instanceof PDFDict ? states.values() : [look]).flatMap(each => {
          const stream = this.doc.context.lookup(each);
          if (!(stream instanceof PDFRawStream)) return [];
          const [place, box] = [boxOf(annotation, 'Rect'), boxOf(stream.dict, 'BBox')];
          const turned = sizeOf(matrixOf(stream.dict));
          const fit: Matrix =
            place && box ? [place.width / (box.width * turned.width || 1), 0, 0, place.height / (box.height * turned.height || 1), 0, 0] : UPRIGHT;
          return this.in(each, undefined, 0).map(({ ref, matrix }) => ({ ref, matrix: multiply(fit, matrix) }));
        });
      });
    });
  }

  of(page: PDFPage): Placed[] {
    const contents = page.node.Contents();
    const parts = contents instanceof PDFArray ? contents.asArray().map((_, i) => contents.lookup(i)) : [contents];
    const bytes = joined(parts.flatMap(part => (part instanceof PDFRawStream ? [decoded(part)] : [])));
    return [...this.drawnBy(bytes, page.node.Resources(), 0), ...this.onTopOf(page)];
  }
}

const boxOf = (dict: PDFDict, name: string): Size | null => {
  const box = dict.lookup(PDFName.of(name));
  const [left, bottom, right, top] =
    box instanceof PDFArray
      ? box
          .asArray()
          .map((_, i) => box.lookup(i))
          .map(each => (each instanceof PDFNumber ? each.asNumber() : NaN))
      : [];
  const size = { width: Math.abs(right - left), height: Math.abs(top - bottom) };
  return size.width > 0 && size.height > 0 ? size : null;
};

/** What a stream draws, or nothing when it is packed in a way nobody here can read. Its pictures are then let be. */
const decoded = (stream: PDFRawStream): Uint8Array => {
  try {
    return decodePDFRawStream(stream).decode();
  } catch {
    return new Uint8Array();
  }
};

/** With a space between, as a reader joins them. */
const joined = (parts: readonly Uint8Array[]): Uint8Array => {
  const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length + 1, 0)).fill(32);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length + 1;
  }
  return all;
};

const largest = (placed: readonly Placed[]): Placed[] => {
  const byPicture = new Map<PDFRef, Placed[]>();
  for (const one of placed) byPicture.set(one.ref, [...(byPicture.get(one.ref) ?? []), one]);
  const area = ({ matrix }: Placed): number => {
    const { width, height } = sizeOf(matrix);
    return width * height;
  };
  return [...byPicture.values()].flatMap(all => (all.length > MOST_PLACES ? all.sort((a, b) => area(b) - area(a)).slice(0, MOST_PLACES) : all));
};

/** How large each picture is shown at the most, in points. One that is found on no page is not among them. */
export const shownSizes = (doc: PDFDocument): Map<PDFRef, Size> => {
  const sizes = new Map<PDFRef, Size>();
  const finder = new Finder(doc);
  for (const page of doc.getPages()) {
    const unit = page.node.lookup(PDFName.of('UserUnit'));
    const points = unit instanceof PDFNumber ? unit.asNumber() : 1;
    for (const { ref, matrix } of finder.of(page)) {
      const { width, height } = sizeOf(matrix);
      const before = sizes.get(ref);
      sizes.set(ref, { width: Math.max(before?.width ?? 0, width * points), height: Math.max(before?.height ?? 0, height * points) });
    }
  }
  return sizes;
};
