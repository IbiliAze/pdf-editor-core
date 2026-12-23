////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFHexString, PDFName, PDFRef, PDFString, type PDFObject, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { annotationNames } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

/** As pdf.js writes the number of an object. */
const written = ({ objectNumber, generationNumber }: PDFRef): string => `${objectNumber}R${generationNumber || ''}`;

const textOf = (object: PDFObject | undefined): string => (object instanceof PDFString || object instanceof PDFHexString ? object.decodeText() : '');

/** What each comment that was made for a page of its own was before (`ownComments`). It is still called by that. */
const madeFrom = new WeakMap<PDFDict, PDFRef>();

const [IRT, PARENT, POPUP] = ['IRT', 'Parent', 'Popup'].map(PDFName.of);

/**
 * Gives a page comments of its own for those that an earlier page has as well: `taken` holds these, and learns of the
 * page's. A file may name one comment on several pages, and what is done to it on one would be done on all of them. What
 * else the page has of answers and windows is tied to its own. A box of a form stays the one it is, because it belongs to
 * its field.
 */
export const ownComments = ({ node, ref: page, doc: { context } }: PDFPage, taken: Set<PDFObject>): void => {
  const list = node.Annots();
  const own = new Map<PDFObject | undefined, PDFObject>();
  const copies: PDFDict[] = [];
  /** What it was in the original: an answer that an earlier page has as well leads to the comment of that page by now. */
  const original = (object: PDFObject | undefined): PDFObject | undefined => {
    const dict = context.lookup(object);
    return (dict instanceof PDFDict && madeFrom.get(dict)) || object;
  };
  const isBox = (dict: PDFDict): boolean => dict.lookup(PDFName.of('Subtype')) === PDFName.of('Widget');
  const share = (named: PDFObject | undefined): void => {
    const object = original(named);
    const dict = context.lookup(object);
    if (!object || !(dict instanceof PDFDict) || own.has(object) || !taken.has(object) || isBox(dict)) return;
    const copy = dict.clone(context);
    copies.push(copy);
    // One that is no object of its own is in two lists when one of them was made from the other.
    own.set(object, object instanceof PDFRef ? context.register(copy) : copy);
    if (object instanceof PDFRef) madeFrom.set(copy, object);
    // A window may be named by its comment alone.
    share(dict.get(POPUP));
  };
  const all = list?.asArray().slice() ?? [];
  for (const object of all) share(object);
  for (const [i, object] of all.entries()) if (own.has(object)) list?.set(i, own.get(object)!);
  for (const copy of copies) if (copy.has(PDFName.of('P'))) copy.set(PDFName.of('P'), page);
  // An answer or a window that no other page has is no copy, and leads to the comment on that other page until now.
  for (const object of own.size ? [...copies, ...(list?.asArray() ?? [])] : []) {
    const dict = context.lookup(object);
    if (!(dict instanceof PDFDict) || isBox(dict)) continue;
    for (const key of [IRT, PARENT, POPUP]) {
      const other = own.get(original(dict.get(key)));
      if (other) dict.set(key, other);
    }
  }
  for (const object of all) {
    const dict = context.lookup(object);
    taken.add(object);
    if (dict instanceof PDFDict && dict.has(POPUP)) taken.add(dict.get(POPUP)!);
  }
};

/** What lies on a page besides its content, one after another, each with the name that it keeps. What is no annotation has none. */
export const annotationsOn = (page: PDFPage): { name: string; object: PDFObject; dict: PDFDict | undefined }[] => {
  const list = page.node.Annots();
  const all = (list?.asArray() ?? []).map(object => {
    const dict = page.doc.context.lookup(object);
    return { object, dict: dict instanceof PDFDict ? dict : undefined };
  });
  const names = annotationNames(
    all.flatMap(({ object, dict }) => {
      const subtype = dict?.lookup(PDFName.of('Subtype'));
      if (!dict) return [];
      const ref = object instanceof PDFRef ? written(madeFrom.get(dict) ?? object) : null;
      return [{ ref, subtype: subtype instanceof PDFName ? subtype.decodeText() : '', words: ref ? '' : textOf(dict.lookup(PDFName.of('Contents'))) }];
    }),
  );
  return all.map(one => ({ ...one, name: one.dict ? (names.shift() ?? '') : '' }));
};
