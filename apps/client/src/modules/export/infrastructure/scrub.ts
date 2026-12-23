/**
 * Cut the pages of a source document loose from everything that is being left
 * out of a download, before they are copied into the new file.
 *
 * pdf-lib copies a page with everything it can reach, and a page can reach
 * others: through a link, a comment thread, a form field shared between pages,
 * or a resource dictionary the whole file shares. So each page that is kept is
 * cut down to what it needs to look the same, on an allow list: anything not
 * named here is not carried over.
 */

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  PDFArray,
  PDFBool,
  PDFContentStream,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  PDFHexString,
  componentsToColor,
  concatTransformationMatrix,
  decodePDFRawStream,
  degrees,
  drawLine,
  drawObject,
  drawRectangle,
  popGraphicsState,
  pushGraphicsState,
} from 'pdf-lib';
import type { PDFDocument, PDFObject, PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { fitAppearance, type FormValue, type Matrix } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { annotationsOn } from './annotations';
import { isOff, onLayerOf } from './layers';
////////////////////////////////////////////////////////////////////////////////////////??

export interface ScrubOptions {
  /** what the visitor typed or ticked, by field name */
  formValues: Record<string, FormValue>;
  /** field names the editor read on each source page, so it can redraw them */
  knownFields: (pageIndex: number) => Set<string>;
  /** the boxes that nobody sees, by what they are called (`annotationsOn`): it offers none of them */
  unseenBoxes?: ReadonlySet<string>;
  /** fields that were taken away, by name: nothing of them comes along */
  removedFields?: readonly string[];
}

export interface Scrubbed {
  /** the form fields whose value is now part of the page */
  filled: Set<string>;
  /** what each of the annotations that are left was called before (`annotationsOn`) */
  names: string[];
  /** and each of those that are not */
  dropped: string[];
}

const name = (n: string) => PDFName.of(n);

const PAGE_KEYS = ['Type', 'Parent', 'Resources', 'Contents', 'Annots', 'MediaBox', 'CropBox', 'BleedBox', 'TrimBox', 'ArtBox', 'Rotate', 'UserUnit', 'Group'];

/** Comments that are part of how a page looks or reads. */
const MARKUP = new Set([
  'Text',
  'FreeText',
  'Line',
  'Square',
  'Circle',
  'Polygon',
  'PolyLine',
  'Highlight',
  'Underline',
  'Squiggly',
  'StrikeOut',
  'Stamp',
  'Caret',
  'Ink',
]);

/** Nothing in this list can point at a page, a parent or an attached file. */
const MARKUP_KEYS = [
  'Type',
  'Subtype',
  'Rect',
  'Contents',
  'RC',
  'NM',
  'M',
  'CreationDate',
  'F',
  'AP',
  'AS',
  'Border',
  'BS',
  'BE',
  'C',
  'IC',
  'T',
  'Subj',
  'CA',
  'ca',
  'Name',
  'DA',
  'DS',
  'Q',
  'RD',
  'IT',
  'QuadPoints',
  'Vertices',
  'InkList',
  'L',
  'LE',
  'LL',
  'LLE',
  'LLO',
  'Cap',
  'CP',
  'CO',
  'Sy',
  'Open',
  'State',
  'StateModel',
  'OC',
];

/** A comment's window. Its words are the comment's, and those it has of its own no reader shows. */
const POPUP_KEYS = ['Type', 'Subtype', 'Rect', 'F', 'Open'];

const LINK_KEYS = ['Type', 'Subtype', 'Rect', 'Border', 'BS', 'C', 'F', 'H', 'QuadPoints', 'OC'];

/** What a form or image may carry that is not part of what it shows. */
const PRIVATE_KEYS = ['PieceInfo', 'Metadata', 'OPI', 'Ref', 'Alternates', 'StructParent', 'StructParents'];

const HIDDEN_OR_NO_VIEW = 2 | 32;
const PUSH_BUTTON = 1 << 16;

const unreadable = () => new Error('Part of this PDF could not be read, so it cannot be cleaned safely. Nothing was downloaded.');

function decode(stream: PDFObject | undefined): string {
  try {
    if (stream instanceof PDFRawStream) {
      return latin1(decodePDFRawStream(stream).decode());
    }
    if (stream instanceof PDFContentStream) return latin1(stream.getUnencodedContents());
  } catch {
    throw unreadable();
  }
  throw unreadable();
}

function latin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return out;
}

/**
 * Every name a content stream mentions. Deliberately generous: a name inside a
 * string keeps a resource that could have gone, never the other way round.
 */
function namesIn(content: string, into: Set<string>): void {
  for (const match of content.matchAll(/\/([^\x00\t\n\f\r ()<>[\]{}/%]*)/g)) {
    into.add(match[1].replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
  }
}

const dictOf = (value: PDFObject | undefined, doc: PDFDocument): PDFDict | undefined => {
  const found = doc.context.lookup(value);
  if (found instanceof PDFDict) return found;
  if (found instanceof PDFStream) return found.dict;
  return undefined;
};

const nameOf = (dict: PDFDict, key: string): string | undefined => {
  const value = dict.lookup(name(key));
  return value instanceof PDFName ? value.decodeText() : undefined;
};

const textOf = (dict: PDFDict, key: string): string | undefined => {
  const value = dict.lookup(name(key));
  return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : undefined;
};

const numberOf = (value: PDFObject | undefined): number => (value instanceof PDFNumber ? value.asNumber() : 0);

const numbersOf = (value: PDFObject | undefined): number[] =>
  value instanceof PDFArray ? Array.from({ length: value.size() }, (_, i) => numberOf(value.lookup(i))) : [];

const entry = (dict: PDFDict, key: string): PDFObject | undefined => dict.entries().find(([k]) => k.decodeText() === key)?.[1];

/** A field's attribute, looked for up the field tree. */
function inherited(widget: PDFDict, key: string): PDFObject | undefined {
  let node: PDFDict | undefined = widget;
  for (let depth = 0; node && depth < 32; depth++) {
    const value = node.lookup(name(key));
    if (value) return value;
    node = node.lookupMaybe(name('Parent'), PDFDict);
  }
  return undefined;
}

function fieldName(widget: PDFDict): string {
  const parts: string[] = [];
  let node: PDFDict | undefined = widget;
  for (let depth = 0; node && depth < 32; depth++) {
    const part = textOf(node, 'T');
    if (part != null) parts.unshift(part);
    node = node.lookupMaybe(name('Parent'), PDFDict);
  }
  return parts.join('.');
}

class Pruner {
  private seen = new Set<PDFObject>();

  constructor(private doc: PDFDocument) {}

  /** A copy of a resource dictionary holding only what `contents` mention. */
  resources(source: PDFDict | undefined, contents: string[]): PDFDict {
    const { context } = this.doc;
    const used = new Set<string>();
    for (const content of contents) namesIn(content, used);

    // Forms and Type 3 fonts without resources of their own borrow these.
    const xobjects = source?.lookupMaybe(name('XObject'), PDFDict);
    const fonts = source?.lookupMaybe(name('Font'), PDFDict);
    const borrowed = new Set<PDFObject>();
    for (let size = -1; size !== used.size;) {
      size = used.size;
      for (const mentioned of [...used]) {
        const form = xobjects && context.lookup(entry(xobjects, mentioned));
        if (form instanceof PDFStream && !borrowed.has(form)) {
          if (nameOf(form.dict, 'Subtype') === 'Form' && !form.dict.get(name('Resources'))) {
            borrowed.add(form);
            namesIn(decode(form), used);
          }
        }
        const font = fonts && dictOf(entry(fonts, mentioned), this.doc);
        if (font && !borrowed.has(font) && !font.get(name('Resources'))) {
          borrowed.add(font);
          for (const proc of this.charProcs(font)) namesIn(proc, used);
        }
      }
    }

    const out = context.obj({});
    for (const [key, value] of source?.entries() ?? []) {
      const category = key.decodeText();
      if (category === 'ProcSet' || category === 'ColorSpace') out.set(key, value);
    }
    for (const category of ['Font', 'XObject', 'ExtGState', 'Pattern', 'Shading', 'Properties']) {
      const from = source?.lookupMaybe(name(category), PDFDict);
      const kept = context.obj({});
      for (const [key, value] of from?.entries() ?? []) {
        if (!used.has(key.decodeText())) continue;
        kept.set(key, value);
        this.within(category, value);
      }
      out.set(name(category), kept);
    }
    return out;
  }

  private charProcs(font: PDFDict): string[] {
    const procs = font.lookupMaybe(name('CharProcs'), PDFDict);
    return (procs?.values() ?? []).map(v => decode(this.doc.context.lookup(v)));
  }

  /** A form, pattern or appearance carries resources of its own. */
  form(value: PDFObject | undefined): void {
    const stream = this.doc.context.lookup(value);
    if (!(stream instanceof PDFStream) || this.seen.has(stream)) return;
    this.seen.add(stream);
    for (const key of PRIVATE_KEYS) stream.dict.delete(name(key));
    const own = stream.dict.lookupMaybe(name('Resources'), PDFDict);
    if (own) stream.dict.set(name('Resources'), this.resources(own, [decode(stream)]));
  }

  private within(category: string, value: PDFObject): void {
    if (category === 'XObject' || category === 'Pattern') {
      this.form(value);
      return;
    }
    const dict = dictOf(value, this.doc);
    if (!dict) return;
    if (category === 'ExtGState') {
      const mask = dict.lookup(name('SMask'));
      if (mask instanceof PDFDict) this.form(mask.get(name('G')));
    } else if (category === 'Font' && nameOf(dict, 'Subtype') === 'Type3' && !this.seen.has(dict)) {
      this.seen.add(dict);
      const own = dict.lookupMaybe(name('Resources'), PDFDict);
      if (own) dict.set(name('Resources'), this.resources(own, this.charProcs(dict)));
    }
  }

  appearances(annotation: PDFDict): void {
    const ap = annotation.lookupMaybe(name('AP'), PDFDict);
    for (const value of ap?.values() ?? []) {
      const found = this.doc.context.lookup(value);
      if (found instanceof PDFStream) this.form(value);
      else if (found instanceof PDFDict) for (const state of found.values()) this.form(state);
    }
  }
}

const only = (doc: PDFDocument, from: PDFDict, keys: string[]): PDFDict => {
  const out = doc.context.obj({});
  for (const key of keys) {
    const value = from.get(name(key));
    if (value) out.set(name(key), value);
  }
  return out;
};

/** Paint a widget's appearance into the page where the widget sat. */
export function stamp(doc: PDFDocument, page: PDFPage, widget: PDFDict, ref: PDFObject): boolean {
  const stream = doc.context.lookup(ref);
  if (!(ref instanceof PDFRef) || !(stream instanceof PDFStream)) return false;
  const rect = widget.lookupMaybe(name('Rect'), PDFArray);
  const box = stream.dict.lookupMaybe(name('BBox'), PDFArray);
  if (!rect || !box) return false;
  const matrix = stream.dict.lookupMaybe(name('Matrix'), PDFArray);
  const at = fitAppearance(numbersOf(box), (matrix ? numbersOf(matrix) : [1, 0, 0, 1, 0, 0]) as Matrix, numbersOf(rect));
  if (!at) return false;

  stream.dict.set(name('Type'), name('XObject'));
  stream.dict.set(name('Subtype'), name('Form'));
  const key = page.node.newXObject('Filled', onLayerOf(widget, ref));
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...at), drawObject(key), popGraphicsState());
  return true;
}

/**
 * Draws a field's background and border from what the form says of them. They are part of the drawing that is left out
 * when the answer has changed, because that shows the answer it had before.
 */
function drawBox(page: PDFPage, widget: PDFDict): void {
  const colours = widget.lookupMaybe(name('MK'), PDFDict);
  const color = componentsToColor(numbersOf(colours?.lookup(name('BG'))));
  const borderColor = componentsToColor(numbersOf(colours?.lookup(name('BC'))));
  const [x1, y1, x2, y2] = numbersOf(widget.lookup(name('Rect')));
  if ((!color && !borderColor) || y2 === undefined) return;

  const style = widget.lookupMaybe(name('BS'), PDFDict);
  const stated = style?.lookup(name('W')) ?? widget.lookupMaybe(name('Border'), PDFArray)?.lookup(2);
  const line = borderColor ? (stated ? numberOf(stated) : 1) : 0;
  const kind = style && nameOf(style, 'S');
  const [x, y, width, height] = [Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)];
  const straight = { rotate: degrees(0), xSkew: degrees(0), ySkew: degrees(0) };

  if (color) page.pushOperators(...drawRectangle({ x, y, width, height, borderWidth: 0, color, borderColor: undefined, ...straight }));
  if (!borderColor || line <= 0) return;
  if (kind === 'U') {
    page.pushOperators(...drawLine({ start: { x, y: y + line / 2 }, end: { x: x + width, y: y + line / 2 }, thickness: line, color: borderColor }));
    return;
  }
  // The line runs inside the box, so half of it is taken off each side.
  const dashes = numbersOf(style?.lookup(name('D')));
  page.pushOperators(
    ...drawRectangle({
      x: x + line / 2,
      y: y + line / 2,
      width: width - line,
      height: height - line,
      borderWidth: line,
      color: undefined,
      borderColor,
      ...straight,
      ...(kind === 'D' && { borderDashArray: dashes.length ? dashes : [3] }),
    }),
  );
}

/**
 * Turn a form widget into ink. Returns the field's name when the page now
 * shows its value, so it must not be drawn a second time. `isOffered` when
 * the editor shows it to be filled in.
 */
function bake(
  doc: PDFDocument,
  page: PDFPage,
  widget: PDFDict,
  pruner: Pruner,
  needsAppearances: boolean,
  isOffered: boolean,
  values: Record<string, FormValue>,
): string | null {
  if (numberOf(widget.lookup(name('F'))) & HIDDEN_OR_NO_VIEW) return null;
  const field = fieldName(widget);
  const type = inherited(widget, 'FT');
  const kind = type instanceof PDFName ? type.decodeText() : '';
  const flags = numberOf(inherited(widget, 'Ff'));
  const normal = widget.lookupMaybe(name('AP'), PDFDict)?.get(name('N'));
  const resolved = doc.context.lookup(normal);
  pruner.appearances(widget);

  if (resolved instanceof PDFDict) {
    // Check boxes and radio buttons keep one drawing per state.
    const on = resolved.keys().find(k => k.decodeText() !== 'Off');
    let state = nameOf(widget, 'AS') ?? 'Off';
    if (kind === 'Btn' && !(flags & PUSH_BUTTON) && field in values) {
      const value = values[field];
      state = on && (value === true || value === on.decodeText()) ? on.decodeText() : 'Off';
    }
    const drawing = entry(resolved, state);
    if (drawing) stamp(doc, page, widget, drawing);
    return field;
  }

  const editable = kind === 'Tx' || kind === 'Ch';
  // Where the layer of a field is off nobody sees its answer, and written on the page it would be seen. One that was typed into it here is.
  const isAnswered = field in values;
  const isHidden = !(isAnswered && isOffered) && isOff(doc, widget.get(name('OC')));
  if (editable && (isAnswered || (needsAppearances && isOffered && !isHidden))) {
    // The answer it had before is not kept on such a layer either.
    if (!isHidden) drawBox(page, widget);
    return null;
  }
  return (normal && stamp(doc, page, widget, normal)) || isHidden ? field : null;
}

/**
 * Ties the comments that are kept to one another again, by the objects that they are now: an answer to what it answers,
 * and each to its window. What they pointed at on another page, or at nothing any more, they point at no longer. The state
 * of a comment that is not there would be a comment of its own, so it goes as well.
 */
function tie(doc: PDFDocument, marks: ReadonlyMap<PDFDict, PDFRef>, called: ReadonlyMap<PDFDict, string>, keep: (dict: PDFDict, name: string) => PDFRef): void {
  const { context } = doc;
  for (const [annotation, ref] of marks) {
    const copy = context.lookup(ref, PDFDict);
    const answered = annotation.lookup(name('IRT'));
    const parent = answered instanceof PDFDict ? marks.get(answered) : undefined;
    if (parent) {
      copy.set(name('IRT'), parent);
      const kind = annotation.get(name('RT'));
      if (kind) copy.set(name('RT'), kind);
    }
    const popup = annotation.lookup(name('Popup'));
    if (!(popup instanceof PDFDict)) continue;
    const own = only(doc, popup, POPUP_KEYS);
    own.set(name('Parent'), ref);
    copy.set(name('Popup'), keep(own, called.get(popup) ?? ''));
  }
}

/** Whether something says what became of a comment, and that comment does not come along. */
const isLostState = (annotation: PDFDict, marks: ReadonlySet<PDFDict>): boolean => {
  if (!annotation.has(name('State'))) return false;
  let node: PDFObject | undefined = annotation;
  const seen = new Set<PDFObject>();
  while (node instanceof PDFDict && node.has(name('State')) && !seen.has(node)) {
    seen.add(node);
    node = node.lookup(name('IRT'));
  }
  return !(node instanceof PDFDict && marks.has(node));
};

/** Clean one page of a source document. */
export function scrubPage(doc: PDFDocument, pageIndex: number, opts: ScrubOptions): Scrubbed {
  const page = doc.getPage(pageIndex);
  const { node } = page;
  const { context } = doc;
  const pruner = new Pruner(doc);

  const contents = node.Contents();
  const streams = contents instanceof PDFArray ? Array.from({ length: contents.size() }, (_, i) => contents.lookup(i)) : contents ? [contents] : [];
  // The streams run on from one another, so they are read as one.
  const text = streams.map(s => decode(s)).join('\n');
  const resources = pruner.resources(node.Resources(), [text]);

  // One that the list names twice is still one.
  const found = [...new Map(annotationsOn(page).flatMap(({ dict, name: called }) => (dict ? [[dict, called] as const] : [])))].map(([annotation, called]) => ({
    annotation,
    called,
  }));
  const comments = new Set(found.flatMap(({ annotation }) => (MARKUP.has(nameOf(annotation, 'Subtype') ?? '') ? [annotation] : [])));

  for (const [key] of node.entries()) {
    if (!PAGE_KEYS.includes(key.decodeText())) node.delete(key);
  }
  node.set(name('Resources'), resources);

  const kept = context.obj([]) as PDFArray;
  const names: string[] = [];
  const keep = (annotation: PDFDict, called: string): PDFRef => {
    const ref = context.register(annotation);
    kept.push(ref);
    names.push(called);
    return ref;
  };
  const marks = new Map<PDFDict, PDFRef>();

  const acroForm = doc.catalog.lookupMaybe(name('AcroForm'), PDFDict);
  const needsAppearances = acroForm?.lookup(name('NeedAppearances')) === PDFBool.True;
  const known = opts.knownFields(pageIndex);
  const filled = new Set<string>();

  for (const { annotation, called } of found) {
    const subtype = nameOf(annotation, 'Subtype') ?? '';
    if (subtype === 'Widget') {
      const field = fieldName(annotation);
      if (opts.removedFields?.includes(field)) continue;
      const isSeen = !opts.unseenBoxes?.has(called);
      const done = bake(doc, page, annotation, pruner, needsAppearances, isSeen && known.has(field), opts.formValues);
      // Another box of the same field may be seen, and has its answer still to come.
      if (done != null && isSeen) filled.add(done);
    } else if (subtype === 'Link') {
      // Only web links survive: a link into the document would drag a copy of
      // its target page into the file, and would not work in the new one.
      const action = annotation.lookupMaybe(name('A'), PDFDict);
      const uri = action && nameOf(action, 'S') === 'URI' ? action.get(name('URI')) : undefined;
      if (!uri) continue;
      const link = only(doc, annotation, LINK_KEYS);
      link.set(name('A'), context.obj({ Type: 'Action', S: 'URI', URI: uri }));
      keep(link, called);
    } else if (comments.has(annotation) && !isLostState(annotation, comments)) {
      pruner.appearances(annotation);
      marks.set(annotation, keep(only(doc, annotation, MARKUP_KEYS), called));
    }
  }
  tie(doc, marks, new Map(found.map(({ annotation, called }) => [annotation, called])), keep);
  node.set(name('Annots'), kept);
  const came = new Set(names);
  return { filled, names, dropped: found.flatMap(({ called }) => (came.has(called) ? [] : [called])) };
}
