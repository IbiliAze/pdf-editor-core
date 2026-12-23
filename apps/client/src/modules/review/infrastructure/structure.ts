////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFName, PDFRef, PDFStream, type PDFContext, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;
/** What the outline of a file for a screen reader may say of something instead of showing it (ISO 32000-1, table 323). */
const SAID = ['Alt', 'ActualText', 'E', 'T'].map(name);

/** The dictionaries and lists that are in this object, itself included. What is behind a reference is another object. */
const inside = (object: PDFObject): (PDFDict | PDFArray)[] => {
  const found: (PDFDict | PDFArray)[] = [];
  const waiting: PDFObject[] = [object];
  while (waiting.length) {
    const next = waiting.pop();
    const holder = next instanceof PDFStream ? next.dict : next;
    if (!(holder instanceof PDFDict) && !(holder instanceof PDFArray)) continue;
    found.push(holder);
    for (const value of holder instanceof PDFDict ? holder.values() : holder.asArray()) waiting.push(value);
  }
  return found;
};

/** Which annotation a part of that outline is about, if it is about one. */
const aboutOf = (context: PDFContext, part: PDFObject): PDFObject | undefined => {
  const kid = context.lookup(part);
  return kid instanceof PDFDict && kid.lookup(name('Type')) === name('OBJR') ? kid.get(name('Obj')) : undefined;
};

/** Takes out of the outline for a screen reader what stands there for a comment that is gone, and what it says of one that has other words. */
const quieten = (context: PDFContext, part: PDFDict, gone: ReadonlySet<PDFObject>, changed: ReadonlySet<PDFObject>): void => {
  const kids = part.get(name('K'));
  if (!kids) return;
  const list = context.lookup(kids);
  const each = list instanceof PDFArray ? list.asArray() : [kids];
  const about = each.map(kid => aboutOf(context, kid));
  const isIn = (some: ReadonlySet<PDFObject>, object: PDFObject | undefined): boolean => object !== undefined && some.has(object);
  const isTouched = (object: PDFObject | undefined): boolean => isIn(gone, object) || isIn(changed, object);
  if (!about.some(isTouched)) return;
  // One that is about something else as well speaks of that.
  if (about.every(isTouched)) for (const key of SAID) part.delete(key);
  const left = each.filter((_, i) => !isIn(gone, about[i]));
  if (left.length === each.length) return;
  if (left.length) part.set(name('K'), context.obj(left));
  else part.delete(name('K'));
};

/** Takes the names of comments that are gone out of the whole file, or it would still hold them, and what is said of them elsewhere. */
export const forgetAll = (context: PDFContext, gone: ReadonlySet<PDFRef>, changed: ReadonlySet<PDFRef>): void => {
  if (!gone.size && !changed.size) return;
  const holders = context.enumerateIndirectObjects().flatMap(([, object]) => inside(object));
  // First whatever speaks of them, while it can still be told.
  for (const holder of holders) if (holder instanceof PDFDict) quieten(context, holder, gone, changed);
  for (const holder of holders) {
    if (holder instanceof PDFDict) {
      for (const [key, value] of holder.entries()) if (value instanceof PDFRef && gone.has(value)) holder.delete(key);
    } else {
      for (let i = holder.size() - 1; i >= 0; i -= 1) {
        const value = holder.get(i);
        if (value instanceof PDFRef && gone.has(value)) holder.remove(i);
      }
    }
  }
};
