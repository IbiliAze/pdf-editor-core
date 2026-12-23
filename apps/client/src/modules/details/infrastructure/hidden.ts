////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFRawStream,
  PDFStream,
  PDFString,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
  type PDFRef,
} from 'pdf-lib';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { bareJpeg, bareJpeg2000 } from '../domain/pictureBytes';
import type { Hidden } from '../domain/details';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;
const PAGE = name('Page');
/** What is stuck on a page and is no comment: a box of a form, a link, and what plays something. */
const NO_COMMENT = new Set(
  ['Widget', 'Link', 'Popup', 'FileAttachment', 'Screen', 'RichMedia', 'Movie', 'Sound', '3D', 'PrinterMark', 'TrapNet', 'Watermark', 'Redact'].map(name),
);
/** Ways of packing that can be undone here, which may be around one that cannot. */
const PLAIN = new Set(['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'].map(name));

const textOf = (object: PDFObject | undefined): string => (object instanceof PDFString || object instanceof PDFHexString ? object.decodeText().trim() : '');

const filtersOf = (dict: PDFDict): PDFObject[] => {
  const filter = dict.lookup(name('Filter'));
  if (filter instanceof PDFArray) return filter.asArray().map(each => dict.context.lookup(each) ?? PDFNull);
  return filter ? [filter] : [];
};

/** A JPEG or a JPEG 2000 as a program that shows pictures would find it, or nothing for a picture of another kind. */
const fileIn = (stream: PDFRawStream): { bytes: Uint8Array; kind: PDFName } | null => {
  const filters = filtersOf(stream.dict);
  const kind = [name('DCTDecode'), name('JPXDecode')].find(known => known === filters.at(-1));
  const around = filters.slice(0, -1);
  if (!kind || !around.every(filter => PLAIN.has(filter as PDFName))) return null;
  if (!around.length) return { bytes: stream.contents, kind };
  const { context } = stream.dict;
  try {
    return { bytes: decodePDFRawStream(PDFRawStream.of(context.obj({ Filter: around }), stream.contents)).decode(), kind };
  } catch {
    return null;
  }
};

/**
 * Goes through everything that is in a file, and tells what of it is not seen on its pages. With `isTakenOut` it takes all of
 * that out as it goes, but for the layers, which the pages are drawn with. What was taken out is still among the file's
 * objects after that, with nothing that names it.
 */
class Search {
  private hasXmp = false;
  private hasThumbnails = false;
  private hasPrivateNotes = false;
  private scripts = 0;
  private readonly attachments: string[] = [];
  private readonly commenters = new Set<string>();
  /** A picture may say it twice: in a stream beside it, and in its own bytes. */
  private readonly pictures = new Set<PDFObject>();

  constructor(
    private readonly context: PDFContext,
    private readonly isTakenOut: boolean,
  ) {}

  run(catalog: PDFDict): Hidden {
    for (const [ref, object] of this.context.enumerateIndirectObjects()) this.visit(object, ref);
    const { hasXmp, hasThumbnails, hasPrivateNotes, scripts, attachments } = this;
    return {
      hasXmp,
      hasThumbnails,
      hasPrivateNotes,
      scripts,
      attachments,
      commenters: [...this.commenters],
      pictures: this.pictures.size,
      layers: this.layersOf(catalog),
    };
  }

  /** What stands in something else is gone through with it. What has a number of its own comes by itself. */
  private visit(object: PDFObject, ref?: PDFRef): void {
    if (object instanceof PDFArray) this.inList(object);
    else if (object instanceof PDFDict) this.inDict(object, object);
    else if (object instanceof PDFStream) {
      this.inDict(object.dict, object);
      if (ref && object instanceof PDFRawStream) this.inPicture(object, ref);
    }
  }

  private inList(list: PDFArray): void {
    for (let i = list.size() - 1; i >= 0; i -= 1) {
      const item = list.lookup(i);
      if (this.isScript(item)) this.scripts += 1;
      else if (!isAttached(item)) {
        if (list.get(i) === item) this.visit(item);
        continue;
      }
      if (this.isTakenOut) list.remove(i);
    }
  }

  private inDict(dict: PDFDict, holder: PDFObject): void {
    if (dict.has(name('EF'))) this.attachments.push(textOf(dict.lookup(name('UF'))) || textOf(dict.lookup(name('F'))) || 'without a name');
    this.inComment(dict);
    for (const [key, value] of dict.entries()) {
      const object = this.context.lookup(value);
      if (this.isHidden(key.decodeText(), object, dict, holder) && this.isTakenOut) dict.delete(key);
      else if (object && object === value) this.visit(object);
    }
  }

  /** Whether this is one of the things that are not seen. It is noted if so. */
  private isHidden(key: string, object: PDFObject | undefined, dict: PDFDict, holder: PDFObject): boolean {
    if (this.isScript(object)) {
      this.scripts += 1;
      return true;
    }
    switch (key) {
      // A name on a page may be any word, also one of these. What it stands for is another kind of thing then.
      case 'Metadata':
        if (!(object instanceof PDFStream) || object.dict.lookup(name('Type')) === name('XObject')) return false;
        if (dict.lookup(name('Subtype')) === name('Image')) this.pictures.add(holder);
        else this.hasXmp = true;
        return true;
      case 'PieceInfo':
        if (!(object instanceof PDFDict)) return false;
        this.hasPrivateNotes = true;
        return true;
      case 'OPI':
        return object instanceof PDFDict && holder instanceof PDFStream;
      case 'LastModified':
        return textOf(object) !== '';
      case 'Thumb':
        if (dict.lookup(name('Type')) !== PAGE) return false;
        this.hasThumbnails = true;
        return true;
      case 'AF':
        return object instanceof PDFArray || (object instanceof PDFDict && object.has(name('EF')));
      // Both are lists of names, whose items come by themselves.
      case 'EmbeddedFiles':
      case 'JavaScript':
      case 'Collection':
        return object instanceof PDFDict && !object.has(name('Type'));
      default:
        return false;
    }
  }

  private inComment(dict: PDFDict): void {
    const kind = dict.lookup(name('Subtype'));
    if (!dict.has(name('Rect')) || !(kind instanceof PDFName)) return;
    const own = NO_COMMENT.has(kind) ? [] : ['T', 'CreationDate'];
    const commenter = own.length ? textOf(dict.lookup(name('T'))) : '';
    if (commenter) this.commenters.add(commenter);
    if (this.isTakenOut) for (const key of [...own, 'M']) dict.delete(name(key));
  }

  private inPicture(stream: PDFRawStream, ref: PDFRef): void {
    const file = stream.dict.lookup(name('Subtype')) === name('Image') && fileIn(stream);
    if (!file) return;
    const { bytes, hadDetails } = (file.kind === name('DCTDecode') ? bareJpeg : bareJpeg2000)(file.bytes);
    if (hadDetails) this.pictures.add(stream);
    if (!this.isTakenOut || bytes === file.bytes) return;
    const dict = stream.dict.clone(this.context);
    const parms = dict.lookup(name('DecodeParms'));
    dict.set(name('Filter'), file.kind);
    // One for each way it was packed, of which the last is left.
    if (parms instanceof PDFArray) dict.set(name('DecodeParms'), parms.get(parms.size() - 1));
    this.context.assign(ref, PDFRawStream.of(dict, bytes));
  }

  private isScript(object: PDFObject | undefined): boolean {
    return object instanceof PDFDict && object.lookup(name('S')) === name('JavaScript');
  }

  private layersOf(catalog: PDFDict): string[] {
    const all = catalog.lookup(name('OCProperties'));
    const groups = all instanceof PDFDict ? all.lookup(name('OCGs')) : undefined;
    if (!(groups instanceof PDFArray)) return [];
    return groups.asArray().flatMap((_, i) => {
      const group = groups.lookup(i);
      return group instanceof PDFDict ? [textOf(group.lookup(name('Name'))) || 'without a name'] : [];
    });
  }
}

/** A pin on the page that a file hangs on. */
const isAttached = (object: PDFObject | undefined): boolean => object instanceof PDFDict && object.lookup(name('Subtype')) === name('FileAttachment');

export const findHidden = (doc: PDFDocument): Hidden => new Search(doc.context, false).run(doc.catalog);

export const takeOutHidden = (doc: PDFDocument): void => {
  new Search(doc.context, true).run(doc.catalog);
};
