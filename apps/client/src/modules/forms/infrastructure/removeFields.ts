////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFName, PDFNull, type PDFArray, type PDFDocument, type PDFObject, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { removedFrom } from '../../document';
import type { ExportRun } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { fieldNameOf, KIDS, listIn } from './fieldTree';
import { dropUnnamed, formOf } from './leftovers';
////////////////////////////////////////////////////////////////////////////////////////??

/** Where a field or its box is listed: on its page, in its group, in the form, and among those that are calculated. */
const LISTS = [PDFName.of('Annots'), KIDS, PDFName.of('Fields'), PDFName.of('CO')];

/** Whether there was anything in it to take out. */
const takeOut = ({ context }: PDFDocument, list: PDFArray, gone: ReadonlySet<PDFObject | undefined>): boolean => {
  const before = list.size();
  for (let i = before - 1; i >= 0; i -= 1) if (gone.has(context.lookup(list.get(i)))) list.remove(i);
  return list.size() < before;
};

/**
 * Takes the fields out of the file's own form that somebody removed: the field, its boxes on every page, its place among
 * those that are calculated, and what only it had, such as the picture of its answer. All other fields stay as they are.
 *
 * It is looked for by its name among everything there is, and not in the form alone: a page may have boxes, with an answer
 * in them, which the form knows nothing of.
 */
export const removeFields = ({ out, state, pages }: ExportRun): void => {
  const names = new Set(pages.flatMap(({ modelPage }) => removedFrom(modelPage, state.parts)));
  if (!names.size) return;
  const refs = new Map<PDFDict, PDFRef>();
  for (const [ref, object] of out.context.enumerateIndirectObjects()) if (object instanceof PDFDict) refs.set(object, ref);
  const form = out.catalog.getAcroForm() && formOf(out).acroForm.dict;
  const holders = new Set([...refs.keys(), ...(form ? [form] : [])]);
  // A box may also stand in the list of its page itself.
  const inLists = [...holders].flatMap(dict => listIn(dict, PDFName.of('Annots'))?.asArray() ?? []).filter(one => one instanceof PDFDict);

  const gone = new Set(
    [...holders, ...inLists].filter(dict => {
      const name = fieldNameOf(dict);
      return name !== null && names.has(name);
    }),
  );
  // A group that has nothing left in it goes as well.
  for (let taken = new Set(gone); taken.size;) {
    const emptied = new Set<PDFDict>();
    for (const dict of holders)
      for (const key of LISTS) {
        const list = listIn(dict, key);
        if (list && takeOut(out, list, taken) && key === KIDS && !list.size()) emptied.add(dict);
      }
    for (const dict of emptied) gone.add(dict);
    taken = emptied;
  }

  // What else in the file points at them, such as its outline for a screen reader, finds nothing there.
  for (const dict of gone) {
    const ref = refs.get(dict);
    if (ref) out.context.assign(ref, PDFNull);
  }
  // Also what nothing named when the file came: an earlier answer may be in it. Nothing is drawn yet, so nothing waits to be named.
  dropUnnamed(out);
};
