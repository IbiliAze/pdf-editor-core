////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFName, PDFNull, PDFRef, PDFStream, type PDFDocument, type PDFForm, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////////??

// pdf-lib writes every object it has, whether anything still names it or not. So whatever is taken out of a form, or gives
// way to something else in it, has to be taken out of the file as well, or an old answer could be read there.

/** What an object names or holds. A font may list more than a call takes as arguments, so none of it is spread into one. */
export const partsOf = (object: PDFObject | undefined): PDFObject[] => {
  if (object instanceof PDFArray) return object.asArray();
  if (object instanceof PDFDict) return object.values();
  return object instanceof PDFStream ? object.dict.values() : [];
};

/** Everything that can be reached from these, by reference or directly. */
const reachable = ({ context }: PDFDocument, from: readonly (PDFObject | undefined)[]): Set<PDFRef> => {
  const seen = new Set<PDFRef>();
  const left = [...from];
  while (left.length) {
    const next = left.pop();
    if (next instanceof PDFRef) {
      if (seen.has(next)) continue;
      seen.add(next);
    }
    for (const part of partsOf(next instanceof PDFRef ? context.lookup(next) : next)) left.push(part);
  }
  return seen;
};

const named = (out: PDFDocument): Set<PDFRef> => {
  const { Root, Info, Encrypt, ID } = out.context.trailerInfo;
  return reachable(out, [Root, Info, Encrypt, ID]);
};

/**
 * Two streams that pdf-lib makes once and puts around what is on each page it adds to. It goes by their numbers from then
 * on, whether a page names them yet or not. Asking pdf-lib for them would make them.
 */
const sharedStreams = ({ context }: PDFDocument): (PDFRef | undefined)[] => [
  context['pushGraphicsStateContentStreamRef'],
  context['popGraphicsStateContentStreamRef'],
];

/**
 * Takes those of these out that nothing in the file names, or all of them. Their numbers stay, with nothing behind them,
 * because strict readers refuse a table with gaps.
 */
export const dropUnnamed = (out: PDFDocument, refs: Iterable<PDFRef> = out.context.enumerateIndirectObjects().map(([ref]) => ref)): void => {
  const kept = named(out);
  for (const ref of sharedStreams(out)) if (ref) kept.add(ref);
  for (const ref of refs) if (!kept.has(ref) && out.context.lookup(ref)) out.context.assign(ref, PDFNull);
};

/** Changes the form, and leaves nothing in the file that only the form as it was had: the picture of an answer that was replaced, say. */
export const leavingNothing = async (out: PDFDocument, change: () => Promise<void> | void): Promise<void> => {
  const before = named(out);
  await change();
  dropUnnamed(out, before);
};

/**
 * The file's own form, or a new one. A form may be there a second time, with all of its answers, in XFA. pdf-lib cannot
 * keep that in step and unlinks it, but no more than that.
 */
export const formOf = (out: PDFDocument): PDFForm => {
  const xfa = out.catalog.getAcroForm()?.dict.get(PDFName.of('XFA'));
  const theirs = xfa ? reachable(out, [xfa]) : [];
  const form = out.getForm();
  if (xfa) dropUnnamed(out, theirs);
  return form;
};
