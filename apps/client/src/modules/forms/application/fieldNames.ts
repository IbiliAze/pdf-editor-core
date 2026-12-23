////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, removedFrom, type PDFDocumentProxy } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isField } from '../domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

/** The names of all fields of a file, also on pages that nobody has looked at. They go with the file. */
const inFile = new WeakMap<PDFDocumentProxy, readonly string[]>();
const beingRead = new WeakMap<PDFDocumentProxy, Promise<readonly string[]>>();

/** pdf.js lists the groups that fields are in as well. A field can be added to one, so its name is not taken as that of a field is. */
const withoutGroups = (names: readonly string[]): string[] => {
  const groups = new Set(names.flatMap(name => [...name.matchAll(/\./g)].map(({ index }) => name.slice(0, index))));
  return names.filter(name => !groups.has(name));
};

/** Reads them once. A form that cannot be read has none, and the export looks again. */
export const namesIn = (pdfjs: PDFDocumentProxy): Promise<readonly string[]> => {
  const read = async (): Promise<readonly string[]> => {
    const names = await pdfjs.getFieldObjects().then(
      found => withoutGroups(Object.keys(found ?? {})),
      () => [],
    );
    inFile.set(pdfjs, names);
    return names;
  };
  const reading = beingRead.get(pdfjs) ?? read();
  beingRead.set(pdfjs, reading);
  return reading;
};

/** Sees to it that they are known when a field is named. */
export const learnNames = async (): Promise<void> => {
  await Promise.all(Object.values(openDocument.get().sources).map(({ pdfjs }) => namesIn(pdfjs)));
};

/** The same with those of boxes that stand on a page and in no list of the form. It takes a look at every page. */
export const allNamesIn = async (pdfjs: PDFDocumentProxy): Promise<readonly string[]> => {
  const names = new Set(await namesIn(pdfjs));
  for (let n = 1; n <= pdfjs.numPages; n += 1) {
    try {
      for (const { fieldName } of (await (await pdfjs.getPage(n)).getAnnotations()) as { fieldName?: string }[]) if (fieldName) names.add(fieldName);
    } catch {
      // A page that cannot be read shows no fields either.
    }
  }
  inFile.set(pdfjs, [...names]);
  return [...names];
};

/** Every name that a field cannot have. `but` is left out: the one that is being changed. */
export const takenNames = (but?: string): Set<string> => {
  const { sources, pages, parts, formFields, elements } = openDocument.get();
  const taken = new Set<string>();
  for (const [docId, { pdfjs }] of Object.entries(sources)) {
    const removed = parts.removedFields?.[docId] ?? [];
    for (const name of inFile.get(pdfjs) ?? []) if (!removed.includes(name)) taken.add(name);
  }
  for (const page of pages) {
    const removed = removedFrom(page, parts);
    for (const { name } of formFields[page.id] ?? []) if (!removed.includes(name)) taken.add(name);
  }
  for (const el of elements) if (isField(el)) taken.add(el.name);
  if (but !== undefined) taken.delete(but);
  return taken;
};

/** The same with every name that something was typed under, so that a new field never begins with what another held. */
export const usedNames = (): Set<string> => new Set([...takenNames(), ...Object.keys(openDocument.get().formValues)]);

/**
 * Whether a page of another file than this has a field of this name, which has the same answer then. One that nobody has
 * looked at, of a file whose names are not known yet, may have one.
 */
export const isElsewhere = (name: string, docId: string): boolean => {
  const { sources, pages, parts, formFields } = openDocument.get();
  return pages.some(page => {
    if (page.source.kind !== 'pdf' || page.source.docId === docId || removedFrom(page, parts).includes(name)) return false;
    const read = formFields[page.id];
    // Nobody sees the answer of one that is off, so nothing is kept for it.
    return read ? read.some(field => !field.isOff && field.name === name) : (inFile.get(sources[page.source.docId].pdfjs)?.includes(name) ?? true);
  });
};
