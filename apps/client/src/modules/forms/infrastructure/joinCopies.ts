////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { AcroButtonFlags, AnnotationFlags, PDFArray, PDFDict, PDFName, PDFNumber, PDFRef, PDFStream, type PDFDocument, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pagesSaid } from '../../document';
import { stamp } from '../../export';
import type { ExportCtx, ExportRun } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { isBox, KIDS, listIn, saidFor, upFrom } from './fieldTree';
import { dropUnnamed, formOf, partsOf } from './leftovers';
////////////////////////////////////////////////////////////////////////////////////////??

const key = (name: string): PDFName => PDFName.of(name);

const PARENT = key('Parent');
/** What a screen reader says for a field. Some readers look for it at the box alone. */
const TOLD = key('TU');
/** What is said of a field and not of its box, where the two are one object. */
const OF_FIELD = ['FT', 'Parent', 'T', 'TU', 'TM', 'Ff', 'V', 'DV', 'DA', 'Q', 'DS', 'RV', 'Opt', 'MaxLen', 'TI', 'I', 'Lock', 'SV'].map(key);
/** What is done when a field is typed in, shown, checked and calculated. All else that is done is done by its box. */
const DONE_BY_FIELD = ['K', 'F', 'V', 'C'].map(key);
const DONE = key('AA');
/** Where a field is listed: in its group, in the form, among those that are calculated, and with a button that empties or sends them. */
const LISTS = [KIDS, key('Fields'), key('CO')];

/** A box on the copy of a page, and the one on the page itself that it was. */
interface Copied {
  page: ExportCtx;
  ref: PDFRef;
  box: PDFDict;
  original: { ref: PDFRef; box: PDFDict };
}

/** The boxes of the pages that are in the file a second time. A copy has its boxes in the order that the page has them in. */
const copiedBoxes = ({ out, pages }: ExportRun): Copied[] => {
  const { context } = out;
  const first = new Map<number, ExportCtx>();
  return pages.flatMap(page => {
    const { source } = page.modelPage;
    if (source.kind !== 'pdf') return [];
    const own = first.get(source.pageIndex);
    if (!own) {
      first.set(source.pageIndex, page);
      return [];
    }
    const theirs = own.page.node.Annots()?.asArray() ?? [];
    return (page.page.node.Annots()?.asArray() ?? []).flatMap((ref, i): Copied[] => {
      const [box, original] = [context.lookup(ref), context.lookup(theirs[i])];
      return ref instanceof PDFRef && theirs[i] instanceof PDFRef && isBox(box) && isBox(original)
        ? [{ page, ref, box, original: { ref: theirs[i], box: original } }]
        : [];
    });
  });
};

/** Whether a field and its only box are one object, and not two. */
const isOneWithField = (box: PDFDict): boolean => (box.has(key('T')) || !box.has(PARENT)) && !listIn(box, KIDS)?.size();

/** Takes out of a box what is said of its field. Answers that. */
const takeField = (box: PDFDict): [PDFName, PDFObject][] => {
  const field = OF_FIELD.flatMap((name): [PDFName, PDFObject][] => {
    const value = box.get(name);
    return value ? [[name, value]] : [];
  });
  for (const [name] of field) if (name !== TOLD) box.delete(name);
  box.delete(KIDS);
  const done = box.lookup(DONE);
  if (!(done instanceof PDFDict)) return field;
  // Lists of their own: boxes may share the one they have.
  const [ofField, ofBox] = [true, false].map(wanted => done.entries().filter(([name]) => DONE_BY_FIELD.includes(name) === wanted));
  const listed = (entries: [PDFName, PDFObject][]): PDFDict => {
    const all = box.context.obj({}) as PDFDict;
    for (const [name, value] of entries) all.set(name, value);
    return all;
  };
  if (ofBox.length) box.set(DONE, listed(ofBox));
  else box.delete(DONE);
  return ofField.length ? [...field, [DONE, listed(ofField)]] : field;
};

/** Everything there is, and what stands inside it and not in an object of its own. */
const everyDict = ({ context }: PDFDocument): PDFDict[] => {
  const all: PDFDict[] = [];
  const left: PDFObject[] = context.enumerateIndirectObjects().map(([, object]) => object);
  while (left.length) {
    const next = left.pop();
    const dict = next instanceof PDFStream ? next.dict : next;
    if (dict instanceof PDFDict) all.push(dict);
    for (const part of partsOf(dict)) left.push(part);
  }
  return all;
};

/** Parts a box from its field, which a field with more than one box has to be. The box stays the object it was, for its page and for a screen reader. */
const partField = ({ context }: PDFDocument, box: PDFDict): PDFRef => {
  const field = context.obj({}) as PDFDict;
  for (const [name, value] of takeField(box)) field.set(name, value);
  return context.register(field);
};

/** Lets whatever lists one of these list the field that it is now. */
const relist = (out: PDFDocument, fields: ReadonlyMap<PDFObject, PDFRef>): void => {
  for (const dict of everyDict(out))
    for (const name of LISTS) {
      const list = listIn(dict, name);
      for (const [i, listed] of list?.asArray().entries() ?? []) {
        const field = fields.get(listed);
        if (field) list?.set(i, field);
      }
    }
};

/** The groups that two boxes are in, side by side: the copy of each, and the one that the form has. */
const groupsOf = (copy: PDFDict, original: PDFDict): [PDFRef, PDFRef][] => {
  const groups: [PDFRef, PDFRef][] = [];
  const [theirs, own] = [upFrom(copy), upFrom(original)];
  for (const [i, dict] of theirs.entries()) {
    const [from, to] = [dict.get(PARENT), own.at(i)?.get(PARENT)];
    if (from instanceof PDFRef && to instanceof PDFRef) groups.push([from, to]);
  }
  return groups;
};

const kidsOf = ({ context }: PDFDocument, field: PDFRef): PDFArray | undefined => {
  const dict = context.lookup(field);
  return dict instanceof PDFDict ? listIn(dict, KIDS) : undefined;
};

const flagsOf = (field: PDFDict): number => {
  const flags = saidFor(field, key('Ff'));
  return flags instanceof PDFNumber ? flags.asNumber() : 0;
};

/** Makes the box one more of a field that has the box it was copied from. */
const addTo = (field: PDFDict, { ref, original }: Copied): void => {
  const kids = field.lookup(KIDS, PDFArray);
  if (saidFor(field, key('FT')) === key('Btn')) {
    // The words for its buttons are listed in the order of the buttons.
    const options = listIn(field, key('Opt'));
    const option = options?.size() === kids.size() && options.get(kids.indexOf(original.ref) ?? 0);
    if (options && option) field.set(key('Opt'), field.context.obj([...options.asArray(), option]));
    // Two buttons that stand for the same are on together only where the group says so.
    if (flagsOf(field) & AcroButtonFlags.Radio) field.set(key('Ff'), PDFNumber.of(flagsOf(field) | AcroButtonFlags.RadiosInUnison));
  }
  kids.push(ref);
};

const isSeen = (box: PDFDict): boolean => {
  const flags = box.lookup(key('F'));
  return !(flags instanceof PDFNumber && flags.asNumber() & (AnnotationFlags.Hidden | AnnotationFlags.NoView));
};

/** Paints what is seen of a box onto its page, and takes the box away. */
const paint = (out: PDFDocument, { page: { page }, ref, box }: Copied): void => {
  const looks = box.lookup(key('AP'));
  const look = looks instanceof PDFDict && looks.get(key('N'));
  if (look && isSeen(box)) stamp(out, page, box, look);
  page.node.removeAnnot(ref);
};

/** Says where somebody may look for a field to sign in and finds none. When no page keeps its fields there is nothing to say. */
const tellUnsigned = ({ state, options }: ExportRun, signed: readonly Copied[]): void => {
  const on = new Set(signed.filter(({ box }) => isSeen(box)).map(({ page }) => page.modelPage.id));
  if (!on.size || options.flattenForms) return;
  const numbers = state.pages.flatMap(({ id }, i) => (on.has(id) ? [i + 1] : []));
  const where = numbers.length > 1 ? `pages ${pagesSaid(numbers)}, which are copies, have` : `page ${numbers[0]}, which is a copy, has`;
  options.tell?.(`A signature belongs to one place, so ${where} no field for one.`);
};

/**
 * Makes the boxes on the copy of a page boxes of the fields that the form has. A copy comes with fields of its own, which
 * the form knows nothing of: they would keep the answer they had, whatever is filled in here or later in a reader. On the
 * screen the two share one answer.
 *
 * A signature belongs to one place, so the copy only shows what is seen of it. Answers whether any page is there twice.
 */
export const joinCopies = (run: ExportRun): boolean => {
  const { out } = run;
  const copied = copiedBoxes(run);
  if (!copied.length || !out.catalog.getAcroForm()) return false;
  // What stands for the form in XFA has the boxes that it had.
  formOf(out);
  const signed = new Set(copied.filter(({ box }) => saidFor(box, key('FT')) === key('Sig')));
  for (const one of signed) paint(out, one);
  tellUnsigned(run, [...signed]);

  const parted = new Map<PDFRef, PDFRef>();
  const listed = new Map<PDFObject, PDFRef>();
  const joined: { one: Copied; field: PDFRef }[] = [];
  for (const one of copied) {
    const { ref, box, original } = one;
    if (signed.has(one)) continue;
    if (parted.has(original.ref) || isOneWithField(original.box)) {
      const field = parted.get(original.ref) ?? partField(out, original.box);
      parted.set(original.ref, field);
      listed.set(original.ref, field).set(ref, field);
      for (const [from, to] of groupsOf(box, out.context.lookup(field, PDFDict))) listed.set(from, to);
      takeField(box);
      joined.push({ one, field });
      continue;
    }
    const field = original.box.get(PARENT);
    // A field that does not count the box as its own is not filled in there either.
    if (!(field instanceof PDFRef) || kidsOf(out, field)?.indexOf(original.ref) === undefined) continue;
    for (const [from, to] of groupsOf(box, original.box)) listed.set(from, to);
    joined.push({ one, field });
  }
  relist(out, listed);

  for (const [ref, field] of parted) {
    out.context.lookup(field, PDFDict).set(KIDS, out.context.obj([ref]));
    out.context.lookup(ref, PDFDict).set(PARENT, field);
  }
  for (const { one, field } of joined) {
    one.box.set(PARENT, field);
    addTo(out.context.lookup(field, PDFDict), one);
  }
  // The fields that the copies came with, and what the file had left over: an earlier answer may be in it. Nothing is drawn
  // yet that waits to be named.
  dropUnnamed(out);
  return true;
};
